const { AppError } = require('../middleware/errorHandler');
const { getTodayDateString } = require('./dates');

const FIXED_ROOM_CAPACITY = 4;

/**
 * Computes room status strictly from current occupancy vs room capacity.
 * @param {number} memberCount
 * @param {number} capacity
 * @returns {'AVAILABLE' | 'FULL'}
 */
function computeRoomStatus(memberCount, capacity = FIXED_ROOM_CAPACITY) {
  return Number(memberCount) >= Number(capacity) ? 'FULL' : 'AVAILABLE';
}

/**
 * Natural ordering for room numbers (e.g. 101, 102, ..., 104, 1001).
 */
function naturalRoomCompare(a, b) {
  const numA = String(a.room_number || '');
  const numB = String(b.room_number || '');
  return numA.localeCompare(numB, undefined, { numeric: true, sensitivity: 'base' });
}

/**
 * Finds the first room in sequential order that has fewer than its capacity.
 * @param {Array} rooms
 * @returns {object|null}
 */
function findNextAvailableRoom(rooms) {
  const sorted = [...rooms].sort(naturalRoomCompare);
  return (
    sorted.find((room) => Number(room.current_members) < Number(room.room_capacity || FIXED_ROOM_CAPACITY)) ||
    null
  );
}

/**
 * Formats a room row with derived available_beds and normalized status.
 */
function formatRoom(room) {
  const capacity = Number(room.room_capacity || FIXED_ROOM_CAPACITY);
  const currentMembers = Number(room.current_members || 0);
  const availableBeds = Math.max(0, capacity - currentMembers);
  return {
    ...room,
    sharing_type: room.sharing_type || `${capacity}-Sharing`,
    room_capacity: capacity,
    current_members: currentMembers,
    available_beds: availableBeds,
    status: computeRoomStatus(currentMembers, capacity),
  };
}

/**
 * Sweep-line availability check across [reqStart, reqEnd).
 * A bed is free again from leaving_date (half-open interval [joining_date, leaving_date)).
 * Guarantees peak occupancy on EVERY day inside [reqStart, reqEnd) never exceeds roomCapacity.
 */
function computeMaxOccupancyForPeriod(roomCapacity, bookingsForRoom, reqStart, reqEnd) {
  const capacity = Number(roomCapacity || FIXED_ROOM_CAPACITY);
  const events = [];

  for (const b of bookingsForRoom) {
    if (!b.joining_date || !b.leaving_date) continue;
    if (b.joining_date < reqEnd && b.leaving_date > reqStart) {
      const clampedStart = b.joining_date > reqStart ? b.joining_date : reqStart;
      const clampedEnd = b.leaving_date < reqEnd ? b.leaving_date : reqEnd;
      if (clampedStart < clampedEnd) {
        events.push({ date: clampedStart, delta: 1 });
        events.push({ date: clampedEnd, delta: -1 });
      }
    }
  }

  events.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return a.delta - b.delta;
  });

  let running = 0;
  let maxPeak = 0;
  for (const ev of events) {
    running += ev.delta;
    if (running > maxPeak) {
      maxPeak = running;
    }
  }

  return {
    maxOccupancy: maxPeak,
    freeBeds: Math.max(0, capacity - maxPeak),
    hasFreeBed: maxPeak < capacity,
  };
}

/**
 * Applies the sequential room-order rule within a sharing type for the whole period [joiningDate, leavingDate).
 */
function findFirstAvailableRoomForDates({
  rooms,
  bookingsByRoomId,
  sharingType,
  joiningDate,
  leavingDate,
}) {
  const matchingRooms = rooms
    .filter((r) => !sharingType || r.sharing_type === sharingType)
    .sort(naturalRoomCompare);

  const roomsAvailability = matchingRooms.map((room) => {
    const roomBookings = bookingsByRoomId.get(Number(room.id)) || [];
    const check = computeMaxOccupancyForPeriod(
      room.room_capacity,
      roomBookings,
      joiningDate,
      leavingDate
    );
    return {
      ...formatRoom(room),
      period_max_occupancy: check.maxOccupancy,
      period_free_beds: check.freeBeds,
      period_available: check.hasFreeBed,
    };
  });

  const assignedRoom = roomsAvailability.find((r) => r.period_available) || null;
  return {
    assignedRoom,
    roomsAvailability,
  };
}

/**
 * Locks all rooms inside an active Postgres transaction and returns them sorted sequentially.
 */
async function lockAllRoomsSequentially(conn) {
  const { rows } = await conn.query(
    `SELECT id, room_number, sharing_type, room_capacity, current_members, status, floor, monthly_rent, amenities, image_url, description
     FROM public.rooms
     ORDER BY id ASC
     FOR UPDATE`
  );
  return rows.sort(naturalRoomCompare);
}

/**
 * Syncs a room's current_members and status directly from room_members count inside a transaction.
 */
async function syncRoomOccupancyTx(conn, roomId) {
  const { rows: roomRows } = await conn.query(
    'SELECT id, room_capacity FROM public.rooms WHERE id = $1 FOR UPDATE',
    [roomId]
  );
  const room = roomRows[0];
  if (!room) {
    throw new AppError('Room not found.', 404);
  }
  const capacity = Number(room.room_capacity || FIXED_ROOM_CAPACITY);

  const { rows: countRows } = await conn.query(
    'SELECT COUNT(*)::int AS cnt FROM public.room_members WHERE room_id = $1',
    [roomId]
  );
  const memberCount = Number(countRows[0]?.cnt || 0);
  if (memberCount > capacity) {
    throw new AppError(`Room capacity exceeded maximum limit of ${capacity} members.`, 409);
  }
  const status = computeRoomStatus(memberCount, capacity);
  await conn.query(
    'UPDATE public.rooms SET current_members = $1, status = $2 WHERE id = $3',
    [memberCount, status, roomId]
  );
  return { current_members: memberCount, status };
}

/**
 * Syncs expired APPROVED bookings out of room_members and activates starting-today APPROVED bookings.
 */
async function syncDatedOccupanciesTx(conn, todayStr = getTodayDateString()) {
  const { rows: expiredRows } = await conn.query(
    `SELECT rm.id, rm.room_id, rm.user_id
     FROM public.room_members rm
     JOIN public.bookings b ON b.user_id = rm.user_id AND b.room_id = rm.room_id AND b.booking_status = 'APPROVED'
     WHERE NOT EXISTS (
       SELECT 1 FROM public.bookings b2
       WHERE b2.user_id = rm.user_id
         AND b2.booking_status = 'APPROVED'
         AND b2.leaving_date > $1::date
     )
     FOR UPDATE OF rm`,
    [todayStr]
  );

  const touchedRoomIds = new Set();
  for (const row of expiredRows) {
    await conn.query('DELETE FROM public.room_members WHERE id = $1', [row.id]);
    touchedRoomIds.add(Number(row.room_id));
  }

  const { rows: activeBookings } = await conn.query(
    `SELECT b.user_id, b.room_id, b.joining_date
     FROM public.bookings b
     LEFT JOIN public.room_members rm ON rm.user_id = b.user_id
     WHERE b.booking_status = 'APPROVED'
       AND b.joining_date <= $1::date
       AND b.leaving_date > $2::date
       AND rm.id IS NULL
     FOR UPDATE OF b`,
    [todayStr, todayStr]
  );

  for (const b of activeBookings) {
    await conn.query(
      `INSERT INTO public.room_members (room_id, user_id, joining_date)
       VALUES ($1, $2, $3::timestamptz)
       ON CONFLICT (user_id) DO NOTHING`,
      [b.room_id, b.user_id, `${b.joining_date}T00:00:00Z`]
    );
    touchedRoomIds.add(Number(b.room_id));
  }

  for (const roomId of touchedRoomIds) {
    await syncRoomOccupancyTx(conn, roomId);
  }
}

/**
 * Collects all reservations per room_id for date-range availability checks.
 */
async function loadRoomReservationsForPeriodTx(
  conn,
  { roomIds, reqStart, reqEnd, statuses = ['PENDING', 'APPROVED'], excludeBookingId = null, todayStr = getTodayDateString() }
) {
  const map = new Map();
  if (!roomIds || roomIds.length === 0) return map;

  const params = [roomIds, statuses, reqEnd, reqStart];
  let excludeClause = '';
  if (excludeBookingId) {
    params.push(excludeBookingId);
    excludeClause = `AND b.id <> $${params.length}`;
  }

  const { rows: bookingRows } = await conn.query(
    `SELECT b.id, b.room_id, b.user_id, b.joining_date, b.leaving_date, b.booking_status
     FROM public.bookings b
     WHERE b.room_id = ANY($1::int[])
       AND b.booking_status = ANY($2::text[])
       AND b.joining_date < $3::date
       AND b.leaving_date > $4::date
       ${excludeClause}
     FOR UPDATE`,
    params
  );

  for (const row of bookingRows) {
    const rid = Number(row.room_id);
    if (!map.has(rid)) map.set(rid, []);
    map.get(rid).push(row);
  }

  const { rows: manualMembers } = await conn.query(
    `SELECT rm.room_id, rm.user_id, rm.joining_date::date AS joining_date
     FROM public.room_members rm
     WHERE rm.room_id = ANY($1::int[])
       AND NOT EXISTS (
         SELECT 1 FROM public.bookings b
         WHERE b.user_id = rm.user_id
           AND b.room_id = rm.room_id
           AND b.booking_status = 'APPROVED'
           AND b.leaving_date > $2::date
       )
     FOR UPDATE`,
    [roomIds, todayStr]
  );

  for (const m of manualMembers) {
    const rid = Number(m.room_id);
    if (!map.has(rid)) map.set(rid, []);
    map.get(rid).push({
      room_id: rid,
      user_id: m.user_id,
      joining_date: m.joining_date || todayStr,
      leaving_date: '9999-12-31',
      booking_status: 'MANUAL',
    });
  }

  return map;
}

/**
 * Assigns a user to a room inside an active transaction (used for manual admin assignment).
 */
async function assignUserToRoomTx(conn, { userId, targetRoomId = null, preferSequential = true }) {
  const { rows: userRows } = await conn.query(
    'SELECT id, full_name, email, status FROM public.users WHERE id = $1 FOR UPDATE',
    [userId]
  );
  const user = userRows[0];
  if (!user) {
    throw new AppError('User not found.', 404);
  }
  if (user.status !== 'ACTIVE') {
    throw new AppError('Cannot assign an inactive user account to a room.', 400);
  }

  const { rows: membershipRows } = await conn.query(
    `SELECT rm.id, rm.room_id, r.room_number
     FROM public.room_members rm
     JOIN public.rooms r ON r.id = rm.room_id
     WHERE rm.user_id = $1
     FOR UPDATE OF rm`,
    [userId]
  );
  const existingMembership = membershipRows[0];
  if (existingMembership) {
    throw new AppError(
      `User is already assigned to Room ${existingMembership.room_number}.`,
      409
    );
  }

  const rooms = await lockAllRoomsSequentially(conn);
  if (rooms.length === 0) {
    throw new AppError('No Rooms Available', 409, { suggestedRoom: null });
  }

  let chosenRoom = null;
  if (preferSequential) {
    chosenRoom = findNextAvailableRoom(rooms);
    if (!chosenRoom) {
      throw new AppError('No Rooms Available', 409, { suggestedRoom: null });
    }
  } else {
    const requested = rooms.find((r) => Number(r.id) === Number(targetRoomId));
    if (!requested) {
      throw new AppError('Selected room not found.', 404);
    }
    const cap = Number(requested.room_capacity || FIXED_ROOM_CAPACITY);
    if (Number(requested.current_members) >= cap) {
      const nextRoom = findNextAvailableRoom(rooms);
      throw new AppError(
        nextRoom
          ? `Room ${requested.room_number} is FULL. Suggested next available room: Room ${nextRoom.room_number}.`
          : `Room ${requested.room_number} is FULL. No Rooms Available.`,
        409,
        { suggestedRoom: nextRoom ? formatRoom(nextRoom) : null }
      );
    }
    chosenRoom = requested;
  }

  const chosenCap = Number(chosenRoom.room_capacity || FIXED_ROOM_CAPACITY);
  const { rows: countRows } = await conn.query(
    'SELECT COUNT(*)::int AS cnt FROM public.room_members WHERE room_id = $1',
    [chosenRoom.id]
  );
  if (Number(countRows[0]?.cnt || 0) >= chosenCap) {
    throw new AppError(
      `Room ${chosenRoom.room_number} has already reached maximum capacity of ${chosenCap} members.`,
      409
    );
  }

  await conn.query(
    'INSERT INTO public.room_members (room_id, user_id) VALUES ($1, $2)',
    [chosenRoom.id, userId]
  );

  const updated = await syncRoomOccupancyTx(conn, chosenRoom.id);

  return {
    user,
    room: formatRoom({
      ...chosenRoom,
      current_members: updated.current_members,
      status: updated.status,
    }),
  };
}

/**
 * Transfers an already-assigned user to a specific target room.
 */
async function moveUserToRoomTx(conn, { userId, targetRoomId }) {
  const { rows: userRows } = await conn.query(
    'SELECT id, full_name, email, status FROM public.users WHERE id = $1 FOR UPDATE',
    [userId]
  );
  const user = userRows[0];
  if (!user) {
    throw new AppError('User not found.', 404);
  }
  if (user.status !== 'ACTIVE') {
    throw new AppError('Cannot assign an inactive user account to a room.', 400);
  }

  const { rows: membershipRows } = await conn.query(
    'SELECT id, room_id FROM public.room_members WHERE user_id = $1 FOR UPDATE',
    [userId]
  );
  const existingMembership = membershipRows[0];

  if (existingMembership && Number(existingMembership.room_id) === Number(targetRoomId)) {
    throw new AppError('User is already assigned to this room.', 400);
  }

  const rooms = await lockAllRoomsSequentially(conn);
  const targetRoom = rooms.find((r) => Number(r.id) === Number(targetRoomId));
  if (!targetRoom) {
    throw new AppError('Target room not found.', 404);
  }

  const targetCap = Number(targetRoom.room_capacity || FIXED_ROOM_CAPACITY);
  if (Number(targetRoom.current_members) >= targetCap) {
    const nextRoom = findNextAvailableRoom(rooms);
    throw new AppError(
      nextRoom
        ? `Room ${targetRoom.room_number} is FULL. Suggested next available room: Room ${nextRoom.room_number}.`
        : 'No Rooms Available',
      409,
      { suggestedRoom: nextRoom ? formatRoom(nextRoom) : null }
    );
  }

  let previousRoomNumber = null;
  if (existingMembership) {
    const prevRoom = rooms.find((r) => Number(r.id) === Number(existingMembership.room_id));
    previousRoomNumber = prevRoom ? prevRoom.room_number : null;
    await conn.query('DELETE FROM public.room_members WHERE id = $1', [existingMembership.id]);
    await syncRoomOccupancyTx(conn, existingMembership.room_id);
  }

  await conn.query(
    'INSERT INTO public.room_members (room_id, user_id) VALUES ($1, $2)',
    [targetRoom.id, userId]
  );
  const updatedTarget = await syncRoomOccupancyTx(conn, targetRoom.id);

  return {
    user,
    previousRoomNumber,
    room: formatRoom({
      ...targetRoom,
      current_members: updatedTarget.current_members,
      status: updatedTarget.status,
    }),
  };
}

/**
 * Removes a user from their currently assigned room and updates room occupancy.
 */
async function removeUserFromRoomTx(conn, { userId }) {
  const { rows: membershipRows } = await conn.query(
    `SELECT rm.id, rm.room_id, r.room_number
     FROM public.room_members rm
     JOIN public.rooms r ON r.id = rm.room_id
     WHERE rm.user_id = $1
     FOR UPDATE OF rm`,
    [userId]
  );
  const membership = membershipRows[0];

  if (!membership) {
    throw new AppError('User is not currently assigned to any room.', 404);
  }

  await conn.query('SELECT id FROM public.rooms WHERE id = $1 FOR UPDATE', [membership.room_id]);
  await conn.query('DELETE FROM public.room_members WHERE id = $1', [membership.id]);
  const updated = await syncRoomOccupancyTx(conn, membership.room_id);

  return {
    roomId: membership.room_id,
    roomNumber: membership.room_number,
    ...updated,
  };
}

module.exports = {
  FIXED_ROOM_CAPACITY,
  computeRoomStatus,
  naturalRoomCompare,
  findNextAvailableRoom,
  formatRoom,
  computeMaxOccupancyForPeriod,
  findFirstAvailableRoomForDates,
  lockAllRoomsSequentially,
  syncRoomOccupancyTx,
  syncDatedOccupanciesTx,
  loadRoomReservationsForPeriodTx,
  assignUserToRoomTx,
  moveUserToRoomTx,
  removeUserFromRoomTx,
};
