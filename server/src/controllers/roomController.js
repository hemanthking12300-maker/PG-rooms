const { pool, withTransaction } = require('../config/db');
const { AppError } = require('../middleware/errorHandler');
const {
  naturalRoomCompare,
  findNextAvailableRoom,
  formatRoom,
  lockAllRoomsSequentially,
  syncDatedOccupanciesTx,
  loadRoomReservationsForPeriodTx,
  findFirstAvailableRoomForDates,
  computeRoomStatus,
} = require('../utils/allocation');
const {
  SHARING_TYPE_CAPACITIES,
  VALID_SHARING_TYPES,
  VALID_STAY_DURATIONS,
  DURATION_PRICE_COLUMN,
  getTodayDateString,
  isValidDateString,
  calculateLeavingDate,
} = require('../utils/dates');
const { cleanString, parsePositiveInt } = require('../utils/validation');

const DEFAULT_ROOM_IMAGES = [
  '/rooms/room-1.svg',
  '/rooms/room-2.svg',
  '/rooms/room-3.svg',
  '/rooms/room-4.svg',
];

function getDefaultImageForRoom(roomNumber) {
  const numeric = parseInt(String(roomNumber).replace(/\D/g, ''), 10);
  if (!Number.isNaN(numeric) && numeric > 0) {
    return DEFAULT_ROOM_IMAGES[(numeric - 1) % DEFAULT_ROOM_IMAGES.length];
  }
  return DEFAULT_ROOM_IMAGES[0];
}

async function getAllRooms(_req, res, next) {
  try {
    const rows = await withTransaction(async (conn) => {
      await syncDatedOccupanciesTx(conn);
      const { rows: roomRows } = await conn.query(
        `SELECT id, room_number, sharing_type, room_capacity, current_members, status, floor, monthly_rent, amenities, image_url, description, created_at, updated_at
         FROM public.rooms`
      );
      return roomRows;
    });

    const sorted = rows.sort(naturalRoomCompare).map(formatRoom);
    const nextAvailableRoom = findNextAvailableRoom(sorted);
    const allFull = sorted.length === 0 || !nextAvailableRoom;

    res.json({
      totalRooms: sorted.length,
      rooms: sorted,
      nextAvailableRoom,
      allFull,
      availabilityMessage: allFull
        ? 'No Rooms Available'
        : `Next available: Room ${nextAvailableRoom.room_number}`,
    });
  } catch (error) {
    next(error);
  }
}

async function getAvailableRooms(_req, res, next) {
  try {
    const rows = await withTransaction(async (conn) => {
      await syncDatedOccupanciesTx(conn);
      const { rows: roomRows } = await conn.query(
        `SELECT id, room_number, sharing_type, room_capacity, current_members, status, floor, monthly_rent, amenities, image_url, description, created_at, updated_at
         FROM public.rooms
         WHERE current_members < room_capacity`
      );
      return roomRows;
    });

    const sorted = rows.sort(naturalRoomCompare).map(formatRoom);
    const nextAvailableRoom = sorted.length > 0 ? sorted[0] : null;

    res.json({
      totalAvailableRooms: sorted.length,
      rooms: sorted,
      nextAvailableRoom,
      availabilityMessage: nextAvailableRoom
        ? `Next available: Room ${nextAvailableRoom.room_number}`
        : 'No Rooms Available',
    });
  } catch (error) {
    next(error);
  }
}

async function checkAvailability(req, res, next) {
  try {
    const sharingType = cleanString(req.query.sharing_type) || '4-Sharing';
    const joiningDate = cleanString(req.query.joining_date);
    const stayDuration = cleanString(req.query.stay_duration) || '1 Month';
    const todayStr = getTodayDateString();

    if (!VALID_SHARING_TYPES.includes(sharingType)) {
      throw new AppError(`Invalid sharing type. Allowed: ${VALID_SHARING_TYPES.join(', ')}`, 400);
    }
    if (!isValidDateString(joiningDate)) {
      throw new AppError('Please provide a valid joining date (YYYY-MM-DD).', 400);
    }
    if (joiningDate < todayStr) {
      throw new AppError('Past joining dates are not allowed.', 400);
    }
    if (!VALID_STAY_DURATIONS.includes(stayDuration)) {
      throw new AppError(`Invalid stay duration. Allowed: ${VALID_STAY_DURATIONS.join(', ')}`, 400);
    }

    const leavingDate = calculateLeavingDate(joiningDate, stayDuration);

    const result = await withTransaction(async (conn) => {
      await syncDatedOccupanciesTx(conn, todayStr);

      const { rows: pricingRows } = await conn.query(
        'SELECT * FROM public.sharing_pricing WHERE sharing_type = $1',
        [sharingType]
      );
      const pricingRow = pricingRows[0];
      if (!pricingRow) {
        throw new AppError(`Pricing is not configured for ${sharingType}.`, 404);
      }

      const priceCol = DURATION_PRICE_COLUMN[stayDuration];
      const totalPrice = Number(pricingRow[priceCol]);

      const allRooms = await lockAllRoomsSequentially(conn);
      const matchingIds = allRooms
        .filter((r) => r.sharing_type === sharingType)
        .map((r) => r.id);

      const reservations = await loadRoomReservationsForPeriodTx(conn, {
        roomIds: matchingIds,
        reqStart: joiningDate,
        reqEnd: leavingDate,
        statuses: ['PENDING', 'APPROVED'],
        todayStr,
      });

      const availability = findFirstAvailableRoomForDates({
        rooms: allRooms,
        bookingsByRoomId: reservations,
        sharingType,
        joiningDate,
        leavingDate,
      });

      return {
        sharing_type: sharingType,
        joining_date: joiningDate,
        stay_duration: stayDuration,
        leaving_date: leavingDate,
        total_price: totalPrice,
        available: Boolean(availability.assignedRoom),
        assignedRoom: availability.assignedRoom,
        roomsAvailability: availability.roomsAvailability,
        message: availability.assignedRoom
          ? `Room ${availability.assignedRoom.room_number} (${sharingType}) has ${availability.assignedRoom.period_free_beds} free bed(s) for ${joiningDate} to ${leavingDate}.`
          : `No ${sharingType} rooms available for the full period (${joiningDate} to ${leavingDate}).`,
      };
    });

    res.json(result);
  } catch (error) {
    next(error);
  }
}

async function getRoomById(req, res, next) {
  try {
    const roomId = parsePositiveInt(req.params.id);
    if (!roomId) throw new AppError('Invalid room ID.', 400);

    const { rows: roomRows } = await pool.query(
      `SELECT id, room_number, sharing_type, room_capacity, current_members, status, floor, monthly_rent, amenities, image_url, description, created_at, updated_at
       FROM public.rooms
       WHERE id = $1`,
      [roomId]
    );
    const room = roomRows[0];
    if (!room) throw new AppError('Room not found.', 404);

    let members = [];
    if (req.auth && req.auth.role === 'ADMIN') {
      const { rows } = await pool.query(
        `SELECT rm.id AS membership_id, rm.joining_date, u.id AS user_id, u.full_name, u.email, u.phone, u.status
         FROM public.room_members rm
         JOIN public.users u ON u.id = rm.user_id
         WHERE rm.room_id = $1
         ORDER BY rm.joining_date ASC`,
        [roomId]
      );
      members = rows;
    }

    res.json({
      room: formatRoom(room),
      ...(req.auth && req.auth.role === 'ADMIN' ? { members } : {}),
    });
  } catch (error) {
    next(error);
  }
}

async function createRoom(req, res, next) {
  try {
    const roomNumber = cleanString(req.body.room_number);
    const sharingType = cleanString(req.body.sharing_type) || '4-Sharing';
    if (!VALID_SHARING_TYPES.includes(sharingType)) {
      throw new AppError(`Invalid sharing type. Allowed: ${VALID_SHARING_TYPES.join(', ')}`, 400);
    }

    const capacity = SHARING_TYPE_CAPACITIES[sharingType];
    const floor = cleanString(req.body.floor) || '1st Floor';

    const { rows: pricingRows } = await pool.query(
      'SELECT price_month FROM public.sharing_pricing WHERE sharing_type = $1',
      [sharingType]
    );
    const defaultRent = pricingRows[0] ? Number(pricingRows[0].price_month) : 6500;
    const monthlyRentRaw =
      req.body.monthly_rent !== undefined && req.body.monthly_rent !== ''
        ? Number(req.body.monthly_rent)
        : defaultRent;

    const amenities =
      cleanString(req.body.amenities) ||
      `High-Speed Wi-Fi, ${capacity} Bed(s), Wardrobes, Study Desk, Attached Bath`;
    const imageUrl = cleanString(req.body.image_url) || getDefaultImageForRoom(roomNumber);
    const description =
      cleanString(req.body.description) ||
      `Comfortable ${sharingType} PG room (${roomNumber}) with essential amenities.`;

    if (!roomNumber) {
      throw new AppError('Room number is required.', 400);
    }
    if (roomNumber.length > 20) {
      throw new AppError('Room number must be 20 characters or less.', 400);
    }
    if (Number.isNaN(monthlyRentRaw) || monthlyRentRaw <= 0) {
      throw new AppError('Monthly rent must be a positive number.', 400);
    }

    const { rows: existing } = await pool.query(
      'SELECT id FROM public.rooms WHERE room_number = $1',
      [roomNumber]
    );
    if (existing.length > 0) {
      throw new AppError(`Room ${roomNumber} already exists.`, 409);
    }

    const { rows: createdRows } = await pool.query(
      `INSERT INTO public.rooms (room_number, sharing_type, room_capacity, current_members, status, floor, monthly_rent, amenities, image_url, description)
       VALUES ($1, $2, $3, 0, 'AVAILABLE', $4, $5, $6, $7, $8)
       RETURNING *`,
      [roomNumber, sharingType, capacity, floor, monthlyRentRaw, amenities, imageUrl, description]
    );

    res.status(201).json({
      message: `Room ${roomNumber} (${sharingType}, capacity ${capacity}) created successfully.`,
      room: formatRoom(createdRows[0]),
    });
  } catch (error) {
    next(error);
  }
}

async function updateRoom(req, res, next) {
  try {
    const roomId = parsePositiveInt(req.params.id);
    if (!roomId) throw new AppError('Invalid room ID.', 400);

    const { rows: existingRows } = await pool.query('SELECT * FROM public.rooms WHERE id = $1', [
      roomId,
    ]);
    const existing = existingRows[0];
    if (!existing) throw new AppError('Room not found.', 404);

    const roomNumber = cleanString(req.body.room_number) || existing.room_number;
    const sharingType = cleanString(req.body.sharing_type) || existing.sharing_type || '4-Sharing';
    if (!VALID_SHARING_TYPES.includes(sharingType)) {
      throw new AppError(`Invalid sharing type. Allowed: ${VALID_SHARING_TYPES.join(', ')}`, 400);
    }

    const newCapacity = SHARING_TYPE_CAPACITIES[sharingType];
    if (Number(existing.current_members) > newCapacity) {
      throw new AppError(
        `Cannot change Room ${existing.room_number} to ${sharingType} (capacity ${newCapacity}) because ${existing.current_members} member(s) are currently occupying it.`,
        409
      );
    }

    const floor = cleanString(req.body.floor) || existing.floor;
    const monthlyRent =
      req.body.monthly_rent !== undefined && req.body.monthly_rent !== ''
        ? Number(req.body.monthly_rent)
        : Number(existing.monthly_rent);
    const amenities =
      req.body.amenities !== undefined ? cleanString(req.body.amenities) : existing.amenities;
    const imageUrl =
      req.body.image_url !== undefined
        ? cleanString(req.body.image_url) || getDefaultImageForRoom(roomNumber)
        : existing.image_url;
    const description =
      req.body.description !== undefined ? cleanString(req.body.description) : existing.description;

    if (roomNumber.length > 20) {
      throw new AppError('Room number must be 20 characters or less.', 400);
    }
    if (Number.isNaN(monthlyRent) || monthlyRent <= 0) {
      throw new AppError('Monthly rent must be a positive number.', 400);
    }

    if (roomNumber !== existing.room_number) {
      const { rows: dup } = await pool.query(
        'SELECT id FROM public.rooms WHERE room_number = $1 AND id <> $2',
        [roomNumber, roomId]
      );
      if (dup.length > 0) {
        throw new AppError(`Room ${roomNumber} already exists.`, 409);
      }
    }

    const newStatus = computeRoomStatus(existing.current_members, newCapacity);

    const { rows: updatedRows } = await pool.query(
      `UPDATE public.rooms
       SET room_number = $1, sharing_type = $2, room_capacity = $3, status = $4, floor = $5, monthly_rent = $6, amenities = $7, image_url = $8, description = $9
       WHERE id = $10
       RETURNING *`,
      [
        roomNumber,
        sharingType,
        newCapacity,
        newStatus,
        floor,
        monthlyRent,
        amenities,
        imageUrl,
        description,
        roomId,
      ]
    );

    res.json({
      message: `Room ${updatedRows[0].room_number} updated successfully.`,
      room: formatRoom(updatedRows[0]),
    });
  } catch (error) {
    next(error);
  }
}

async function deleteRoom(req, res, next) {
  try {
    const roomId = parsePositiveInt(req.params.id);
    if (!roomId) throw new AppError('Invalid room ID.', 400);

    await withTransaction(async (conn) => {
      const { rows: roomRows } = await conn.query(
        'SELECT id, room_number, current_members FROM public.rooms WHERE id = $1 FOR UPDATE',
        [roomId]
      );
      const room = roomRows[0];
      if (!room) {
        throw new AppError('Room not found.', 404);
      }

      const { rows: countRows } = await conn.query(
        'SELECT COUNT(*)::int AS cnt FROM public.room_members WHERE room_id = $1',
        [roomId]
      );
      const cnt = Number(countRows[0]?.cnt || 0);
      if (cnt > 0) {
        throw new AppError(
          `Cannot delete Room ${room.room_number} because ${cnt} member(s) are currently staying in it. Remove or reassign them first.`,
          409
        );
      }

      await conn.query('DELETE FROM public.rooms WHERE id = $1', [roomId]);
    });

    res.json({ message: 'Room deleted successfully.' });
  } catch (error) {
    next(error);
  }
}

async function getRoomMembersList(req, res, next) {
  try {
    const roomIdFilter = req.query.room_id ? parsePositiveInt(req.query.room_id) : null;
    if (req.query.room_id && !roomIdFilter) {
      throw new AppError('Invalid room_id query parameter.', 400);
    }

    const { rooms, members } = await withTransaction(async (conn) => {
      await syncDatedOccupanciesTx(conn);
      const { rows: roomRows } = await conn.query(
        roomIdFilter ? 'SELECT * FROM public.rooms WHERE id = $1' : 'SELECT * FROM public.rooms',
        roomIdFilter ? [roomIdFilter] : []
      );
      const { rows: memberRows } = await conn.query(
        `SELECT rm.id AS membership_id, rm.room_id, rm.joining_date,
                u.id AS user_id, u.full_name, u.email, u.phone, u.status
         FROM public.room_members rm
         JOIN public.users u ON u.id = rm.user_id
         ${roomIdFilter ? 'WHERE rm.room_id = $1' : ''}
         ORDER BY rm.joining_date ASC`,
        roomIdFilter ? [roomIdFilter] : []
      );
      return { rooms: roomRows, members: memberRows };
    });

    const membersByRoom = new Map();
    for (const member of members) {
      if (!membersByRoom.has(member.room_id)) {
        membersByRoom.set(member.room_id, []);
      }
      membersByRoom.get(member.room_id).push(member);
    }

    const result = rooms
      .sort(naturalRoomCompare)
      .map((room) => ({
        ...formatRoom(room),
        members: membersByRoom.get(room.id) || [],
      }));

    res.json({ rooms: result });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getAllRooms,
  getAvailableRooms,
  checkAvailability,
  getRoomById,
  createRoom,
  updateRoom,
  deleteRoom,
  getRoomMembersList,
};
