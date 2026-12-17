const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { pool, withTransaction } = require('../config/db');
const { AppError } = require('../middleware/errorHandler');
const {
  lockAllRoomsSequentially,
  syncDatedOccupanciesTx,
  syncRoomOccupancyTx,
  loadRoomReservationsForPeriodTx,
  findFirstAvailableRoomForDates,
} = require('../utils/allocation');
const {
  VALID_SHARING_TYPES,
  VALID_STAY_DURATIONS,
  DURATION_PRICE_COLUMN,
  getTodayDateString,
  isValidDateString,
  calculateLeavingDate,
  computeStayMetrics,
} = require('../utils/dates');
const {
  cleanString,
  isValidEmail,
  isValidPhone,
  parsePositiveInt,
} = require('../utils/validation');

function enrichBookingWithStayMetrics(booking, todayStr = getTodayDateString()) {
  const metrics = computeStayMetrics(booking.joining_date, booking.leaving_date, todayStr);
  return {
    ...booking,
    ...metrics,
  };
}

/**
 * Shared transactional booking creation helper used by both public guest booking and user booking.
 */
async function createBookingTx(
  conn,
  {
    userId,
    requestedRoomId = null,
    rawSharingType = '',
    joiningDate,
    stayDuration,
    notes = null,
    paymentMethod = 'PAY_AT_PG',
    paymentReference = null,
    todayStr,
  }
) {
  await syncDatedOccupanciesTx(conn, todayStr);

  const { rows: userRows } = await conn.query(
    'SELECT id, full_name, email, phone, status FROM public.users WHERE id = $1 FOR UPDATE',
    [userId]
  );
  const user = userRows[0];
  if (!user) throw new AppError('Customer record not found.', 404);
  if (user.status !== 'ACTIVE') {
    throw new AppError('This customer account is inactive and cannot request bookings.', 403);
  }

  const { rows: existingRows } = await conn.query(
    `SELECT b.id, b.booking_status, b.joining_date, b.leaving_date, r.room_number
     FROM public.bookings b
     JOIN public.rooms r ON r.id = b.room_id
     WHERE b.user_id = $1
       AND b.booking_status IN ('PENDING', 'APPROVED')
       AND b.leaving_date > $2::date
     FOR UPDATE OF b`,
    [userId, todayStr]
  );
  const existingActiveOrUpcoming = existingRows[0];
  if (existingActiveOrUpcoming) {
    throw new AppError(
      `This customer already has a ${existingActiveOrUpcoming.booking_status.toLowerCase()} booking (Room ${existingActiveOrUpcoming.room_number}, ${existingActiveOrUpcoming.joining_date} to ${existingActiveOrUpcoming.leaving_date}). Only one current or upcoming booking is allowed.`,
      409
    );
  }

  const { rows: manualRows } = await conn.query(
    `SELECT rm.id, r.room_number
     FROM public.room_members rm
     JOIN public.rooms r ON r.id = rm.room_id
     WHERE rm.user_id = $1
     FOR UPDATE OF rm`,
    [userId]
  );
  if (manualRows[0]) {
    throw new AppError(
      `Customer is currently staying in Room ${manualRows[0].room_number}.`,
      409
    );
  }

  const allRooms = await lockAllRoomsSequentially(conn);
  if (allRooms.length === 0) {
    throw new AppError('No Rooms Available', 409);
  }

  let sharingType = rawSharingType;
  if (!sharingType && requestedRoomId) {
    const reqRoom = allRooms.find((r) => Number(r.id) === Number(requestedRoomId));
    sharingType = reqRoom ? reqRoom.sharing_type : '4-Sharing';
  }
  if (!sharingType) {
    sharingType = '4-Sharing';
  }
  if (!VALID_SHARING_TYPES.includes(sharingType)) {
    throw new AppError(`Invalid sharing type. Allowed: ${VALID_SHARING_TYPES.join(', ')}`, 400);
  }

  const { rows: pricingRows } = await conn.query(
    'SELECT * FROM public.sharing_pricing WHERE sharing_type = $1 FOR UPDATE',
    [sharingType]
  );
  const pricingRow = pricingRows[0];
  if (!pricingRow) {
    throw new AppError(`Pricing is not configured for ${sharingType}.`, 404);
  }
  const priceCol = DURATION_PRICE_COLUMN[stayDuration];
  const totalPrice = Number(pricingRow[priceCol]);

  const matchingRooms = allRooms.filter((r) => r.sharing_type === sharingType);
  if (matchingRooms.length === 0) {
    throw new AppError(`No ${sharingType} rooms are currently configured.`, 409);
  }

  const leavingDate = calculateLeavingDate(joiningDate, stayDuration);

  const reservations = await loadRoomReservationsForPeriodTx(conn, {
    roomIds: matchingRooms.map((r) => r.id),
    reqStart: joiningDate,
    reqEnd: leavingDate,
    statuses: ['PENDING', 'APPROVED'],
    todayStr,
  });

  const availability = findFirstAvailableRoomForDates({
    rooms: matchingRooms,
    bookingsByRoomId: reservations,
    sharingType,
    joiningDate,
    leavingDate,
  });

  if (!availability.assignedRoom) {
    throw new AppError(
      `No ${sharingType} rooms available for the selected dates (${joiningDate} to ${leavingDate}).`,
      409
    );
  }

  const assignedRoom = availability.assignedRoom;
  const normalizedMethod = paymentMethod === 'UPI_QR' ? 'UPI_QR' : 'PAY_AT_PG';
  const normalizedStatus = normalizedMethod === 'UPI_QR' ? 'SUBMITTED' : 'PAY_ON_ARRIVAL';

  const { rows: insertedRows } = await conn.query(
    `INSERT INTO public.bookings (
       user_id, room_id, sharing_type, joining_date, stay_duration, leaving_date, total_price,
       payment_method, payment_reference, payment_status, booking_status, notes
     ) VALUES ($1, $2, $3, $4::date, $5, $6::date, $7, $8, $9, $10, 'PENDING', $11)
     RETURNING id`,
    [
      userId,
      assignedRoom.id,
      sharingType,
      joiningDate,
      stayDuration,
      leavingDate,
      totalPrice,
      normalizedMethod,
      paymentReference,
      normalizedStatus,
      notes,
    ]
  );

  const { rows: createdRows } = await conn.query(
    `SELECT b.*, u.full_name AS user_name, u.email AS user_email, u.phone AS user_phone,
            r.room_number, r.floor, r.room_capacity
     FROM public.bookings b
     JOIN public.users u ON u.id = b.user_id
     JOIN public.rooms r ON r.id = b.room_id
     WHERE b.id = $1`,
    [insertedRows[0].id]
  );

  return enrichBookingWithStayMetrics(createdRows[0], todayStr);
}

async function createPublicBooking(req, res, next) {
  try {
    const fullName = cleanString(req.body.full_name);
    const email = cleanString(req.body.email).toLowerCase();
    const phone = cleanString(req.body.phone);
    const requestedRoomId = req.body.room_id ? parsePositiveInt(req.body.room_id) : null;
    const rawSharingType = cleanString(req.body.sharing_type);
    const joiningDate = cleanString(req.body.joining_date) || getTodayDateString();
    const stayDuration = cleanString(req.body.stay_duration) || '1 Month';
    const notes = cleanString(req.body.notes).slice(0, 255) || null;
    const rawPayMethod = cleanString(req.body.payment_method).toUpperCase();
    const paymentMethod = rawPayMethod === 'UPI_QR' ? 'UPI_QR' : 'PAY_AT_PG';
    const paymentReference = cleanString(req.body.payment_reference).slice(0, 120) || null;
    const todayStr = getTodayDateString();

    if (paymentMethod === 'UPI_QR' && (!paymentReference || paymentReference.length < 4)) {
      throw new AppError(
        'Please enter your UPI Transaction ID / UTR reference after scanning the QR code.',
        400
      );
    }

    if (!fullName || fullName.length < 2) {
      throw new AppError('Please enter your full name (at least 2 characters).', 400);
    }
    if (!isValidEmail(email)) {
      throw new AppError('Please enter a valid email address.', 400);
    }
    if (!isValidPhone(phone)) {
      throw new AppError('Please enter a valid phone number (7-20 digits).', 400);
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

    const randomPlaceholderPw = await bcrypt.hash(crypto.randomBytes(16).toString('hex'), 8);

    const bookingResult = await withTransaction(async (conn) => {
      const { rows: adminRows } = await conn.query(
        'SELECT id FROM public.admins WHERE email = $1',
        [email]
      );
      if (adminRows.length > 0) {
        throw new AppError('Please use a customer email address (not an admin email).', 400);
      }

      let userId;
      const { rows: existingUsers } = await conn.query(
        'SELECT id, status FROM public.users WHERE email = $1 FOR UPDATE',
        [email]
      );

      if (existingUsers.length > 0) {
        userId = existingUsers[0].id;
        await conn.query(
          'UPDATE public.users SET full_name = $1, phone = $2 WHERE id = $3',
          [fullName, phone, userId]
        );
      } else {
        const { rows: userInsert } = await conn.query(
          `INSERT INTO public.users (full_name, email, phone, password, role, status)
           VALUES ($1, $2, $3, $4, 'USER', 'ACTIVE')
           RETURNING id`,
          [fullName, email, phone, randomPlaceholderPw]
        );
        userId = userInsert[0].id;
      }

      return createBookingTx(conn, {
        userId,
        requestedRoomId,
        rawSharingType,
        joiningDate,
        stayDuration,
        notes,
        paymentMethod,
        paymentReference,
        todayStr,
      });
    });

    res.status(201).json({
      message: `Booking #${bookingResult.id} submitted for Room ${bookingResult.room_number} (${bookingResult.sharing_type})! Sent to Admin for approval.`,
      booking: bookingResult,
    });
  } catch (error) {
    next(error);
  }
}

async function lookupPublicBookings(req, res, next) {
  try {
    const query = cleanString(req.query.query);
    if (!query || query.length < 1) {
      throw new AppError('Please enter your Booking ID, Email, or Phone number.', 400);
    }

    const todayStr = getTodayDateString();
    const numericId = /^\d+$/.test(query) ? Number(query) : null;

    const { rows } = await pool.query(
      `SELECT b.id, b.sharing_type, b.joining_date, b.stay_duration, b.leaving_date,
              b.total_price, b.booking_status, b.booking_date, b.reviewed_at, b.notes,
              u.full_name AS user_name, u.email AS user_email, u.phone AS user_phone,
              r.room_number, r.floor
       FROM public.bookings b
       JOIN public.users u ON u.id = b.user_id
       JOIN public.rooms r ON r.id = b.room_id
       WHERE ($1::int IS NOT NULL AND b.id = $1::int)
          OR LOWER(u.email) = LOWER($2)
          OR u.phone = $2
       ORDER BY b.booking_date DESC, b.id DESC
       LIMIT 10`,
      [numericId, query]
    );

    res.json({
      bookings: rows.map((b) => enrichBookingWithStayMetrics(b, todayStr)),
    });
  } catch (error) {
    next(error);
  }
}

async function createBooking(req, res, next) {
  try {
    const userId = req.auth.id;
    const requestedRoomId = req.body.room_id ? parsePositiveInt(req.body.room_id) : null;
    const rawSharingType = cleanString(req.body.sharing_type);
    const joiningDate = cleanString(req.body.joining_date) || getTodayDateString();
    const stayDuration = cleanString(req.body.stay_duration) || '1 Month';
    const notes = cleanString(req.body.notes).slice(0, 255) || null;
    const rawPayMethod = cleanString(req.body.payment_method).toUpperCase();
    const paymentMethod = rawPayMethod === 'UPI_QR' ? 'UPI_QR' : 'PAY_AT_PG';
    const paymentReference = cleanString(req.body.payment_reference).slice(0, 120) || null;
    const todayStr = getTodayDateString();

    if (paymentMethod === 'UPI_QR' && (!paymentReference || paymentReference.length < 4)) {
      throw new AppError(
        'Please enter your UPI Transaction ID / UTR reference after scanning the QR code.',
        400
      );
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

    const bookingResult = await withTransaction((conn) =>
      createBookingTx(conn, {
        userId,
        requestedRoomId,
        rawSharingType,
        joiningDate,
        stayDuration,
        notes,
        todayStr,
      })
    );

    res.status(201).json({
      message: `Booking request submitted for Room ${bookingResult.room_number} (${bookingResult.sharing_type}, ${bookingResult.joining_date} to ${bookingResult.leaving_date}). Waiting for admin approval.`,
      booking: bookingResult,
    });
  } catch (error) {
    next(error);
  }
}

async function getMyBookings(req, res, next) {
  try {
    const todayStr = getTodayDateString();
    const { rows: bookings } = await pool.query(
      `SELECT b.id, b.user_id, b.room_id, b.sharing_type, b.joining_date, b.stay_duration, b.leaving_date,
              b.total_price, b.booking_status, b.booking_date, b.reviewed_at, b.notes,
              r.room_number, r.floor, r.monthly_rent, r.status AS room_status, r.current_members, r.room_capacity
       FROM public.bookings b
       JOIN public.rooms r ON r.id = b.room_id
       WHERE b.user_id = $1
       ORDER BY b.booking_date DESC, b.id DESC`,
      [req.auth.id]
    );

    res.json({
      bookings: bookings.map((b) => enrichBookingWithStayMetrics(b, todayStr)),
    });
  } catch (error) {
    next(error);
  }
}

async function cancelMyBooking(req, res, next) {
  try {
    const bookingId = parsePositiveInt(req.params.id);
    if (!bookingId) throw new AppError('Invalid booking ID.', 400);

    await withTransaction(async (conn) => {
      const { rows } = await conn.query(
        'SELECT id, user_id, booking_status FROM public.bookings WHERE id = $1 FOR UPDATE',
        [bookingId]
      );
      const booking = rows[0];
      if (!booking) throw new AppError('Booking request not found.', 404);
      if (Number(booking.user_id) !== Number(req.auth.id)) {
        throw new AppError('You can only cancel your own booking requests.', 403);
      }
      if (booking.booking_status !== 'PENDING') {
        throw new AppError(`Cannot cancel a booking that is already ${booking.booking_status}.`, 400);
      }

      await conn.query(
        "UPDATE public.bookings SET booking_status = 'CANCELLED', reviewed_at = NOW() WHERE id = $1",
        [bookingId]
      );
    });

    res.json({ message: 'Booking request cancelled.' });
  } catch (error) {
    next(error);
  }
}

async function getAllBookings(req, res, next) {
  try {
    const todayStr = getTodayDateString();
    const statusFilter = cleanString(req.query.status).toUpperCase();
    const durationFilter = cleanString(req.query.duration);
    const sharingFilter = cleanString(req.query.sharing_type);
    const dateFilter = cleanString(req.query.date);
    const fromDate = cleanString(req.query.from_date);
    const toDate = cleanString(req.query.to_date);

    const validStatuses = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'];
    const conditions = [];
    const params = [];

    if (statusFilter && statusFilter !== 'ALL') {
      if (!validStatuses.includes(statusFilter)) {
        throw new AppError('Invalid booking status filter.', 400);
      }
      params.push(statusFilter);
      conditions.push(`b.booking_status = $${params.length}`);
    }

    if (durationFilter && durationFilter !== 'ALL') {
      if (!VALID_STAY_DURATIONS.includes(durationFilter)) {
        throw new AppError('Invalid duration filter.', 400);
      }
      params.push(durationFilter);
      conditions.push(`b.stay_duration = $${params.length}`);
    }

    if (sharingFilter && sharingFilter !== 'ALL') {
      if (!VALID_SHARING_TYPES.includes(sharingFilter)) {
        throw new AppError('Invalid sharing type filter.', 400);
      }
      params.push(sharingFilter);
      conditions.push(`b.sharing_type = $${params.length}`);
    }

    if (dateFilter) {
      if (!isValidDateString(dateFilter)) {
        throw new AppError('Invalid date filter (expected YYYY-MM-DD).', 400);
      }
      params.push(dateFilter);
      const pIdx = params.length;
      conditions.push(`(b.joining_date <= $${pIdx}::date AND b.leaving_date >= $${pIdx}::date)`);
    }

    if (fromDate) {
      if (!isValidDateString(fromDate)) {
        throw new AppError('Invalid from_date filter (expected YYYY-MM-DD).', 400);
      }
      params.push(fromDate);
      conditions.push(`b.leaving_date >= $${params.length}::date`);
    }

    if (toDate) {
      if (!isValidDateString(toDate)) {
        throw new AppError('Invalid to_date filter (expected YYYY-MM-DD).', 400);
      }
      params.push(toDate);
      conditions.push(`b.joining_date <= $${params.length}::date`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const { rows: bookings } = await pool.query(
      `SELECT b.id, b.user_id, b.room_id, b.sharing_type, b.joining_date, b.stay_duration, b.leaving_date,
              b.total_price, b.booking_status, b.booking_date, b.reviewed_at, b.reviewed_by, b.notes,
              u.full_name AS user_name, u.email AS user_email, u.phone AS user_phone,
              r.room_number, r.floor, r.monthly_rent, r.current_members, r.room_capacity, r.status AS room_status,
              a.full_name AS reviewed_by_name,
              rm.room_id AS current_assigned_room_id,
              ar.room_number AS current_assigned_room_number
       FROM public.bookings b
       JOIN public.users u ON u.id = b.user_id
       JOIN public.rooms r ON r.id = b.room_id
       LEFT JOIN public.admins a ON a.id = b.reviewed_by
       LEFT JOIN public.room_members rm ON rm.user_id = u.id
       LEFT JOIN public.rooms ar ON ar.id = rm.room_id
       ${whereClause}
       ORDER BY
         CASE WHEN b.booking_status = 'PENDING' THEN 0 ELSE 1 END,
         b.joining_date ASC,
         b.booking_date DESC,
         b.id DESC`,
      params
    );

    res.json({
      bookings: bookings.map((b) => enrichBookingWithStayMetrics(b, todayStr)),
    });
  } catch (error) {
    next(error);
  }
}

async function approveBooking(req, res, next) {
  try {
    const bookingId = parsePositiveInt(req.params.id);
    if (!bookingId) throw new AppError('Invalid booking ID.', 400);

    const adminNotes = cleanString(req.body.notes).slice(0, 255) || null;
    const todayStr = getTodayDateString();

    const result = await withTransaction(async (conn) => {
      await syncDatedOccupanciesTx(conn, todayStr);

      const { rows: bookingRows } = await conn.query(
        'SELECT * FROM public.bookings WHERE id = $1 FOR UPDATE',
        [bookingId]
      );
      const booking = bookingRows[0];
      if (!booking) {
        throw new AppError('Booking request not found.', 404);
      }
      if (booking.booking_status !== 'PENDING') {
        throw new AppError(`Booking is already ${booking.booking_status}.`, 400);
      }

      const { rows: userRows } = await conn.query(
        'SELECT id, full_name, status FROM public.users WHERE id = $1 FOR UPDATE',
        [booking.user_id]
      );
      const user = userRows[0];
      if (!user) throw new AppError('Applicant user not found.', 404);
      if (user.status !== 'ACTIVE') {
        throw new AppError('Cannot approve booking for an inactive user account.', 400);
      }

      const { rows: dupRows } = await conn.query(
        `SELECT b.id, r.room_number
         FROM public.bookings b
         JOIN public.rooms r ON r.id = b.room_id
         WHERE b.user_id = $1
           AND b.id <> $2
           AND b.booking_status = 'APPROVED'
           AND b.leaving_date > $3::date
         FOR UPDATE OF b`,
        [booking.user_id, bookingId, todayStr]
      );
      if (dupRows[0]) {
        throw new AppError(
          `User already has an approved active/upcoming booking in Room ${dupRows[0].room_number}.`,
          409
        );
      }

      const allRooms = await lockAllRoomsSequentially(conn);
      const sharingType = booking.sharing_type || '4-Sharing';
      const matchingRooms = allRooms.filter((r) => r.sharing_type === sharingType);

      if (matchingRooms.length === 0) {
        throw new AppError(`No ${sharingType} rooms available.`, 409);
      }

      const approvedReservations = await loadRoomReservationsForPeriodTx(conn, {
        roomIds: matchingRooms.map((r) => r.id),
        reqStart: booking.joining_date,
        reqEnd: booking.leaving_date,
        statuses: ['APPROVED'],
        excludeBookingId: bookingId,
        todayStr,
      });

      const availability = findFirstAvailableRoomForDates({
        rooms: matchingRooms,
        bookingsByRoomId: approvedReservations,
        sharingType,
        joiningDate: booking.joining_date,
        leavingDate: booking.leaving_date,
      });

      if (!availability.assignedRoom) {
        throw new AppError(
          `No ${sharingType} rooms have a free bed for the whole period (${booking.joining_date} to ${booking.leaving_date}).`,
          409
        );
      }

      const chosenRoom = availability.assignedRoom;

      await conn.query(
        `UPDATE public.bookings
         SET booking_status = 'APPROVED',
             payment_status = CASE WHEN payment_status = 'SUBMITTED' THEN 'VERIFIED' ELSE payment_status END,
             room_id = $1,
             reviewed_at = NOW(),
             reviewed_by = $2,
             notes = COALESCE($3, notes)
         WHERE id = $4`,
        [chosenRoom.id, req.auth.id, adminNotes, bookingId]
      );

      if (booking.joining_date <= todayStr && booking.leaving_date > todayStr) {
        const { rows: existingMember } = await conn.query(
          'SELECT id FROM public.room_members WHERE user_id = $1 FOR UPDATE',
          [booking.user_id]
        );
        if (existingMember.length > 0) {
          throw new AppError('User is already occupying a room.', 409);
        }
        await conn.query(
          'INSERT INTO public.room_members (room_id, user_id, joining_date) VALUES ($1, $2, $3::timestamptz)',
          [chosenRoom.id, booking.user_id, `${booking.joining_date}T00:00:00Z`]
        );
        await syncRoomOccupancyTx(conn, chosenRoom.id);
      }

      const { rows: updatedRoomRows } = await conn.query(
        'SELECT * FROM public.rooms WHERE id = $1',
        [chosenRoom.id]
      );
      const { rows: updatedBookingRows } = await conn.query(
        `SELECT b.*, u.full_name AS user_name, r.room_number
         FROM public.bookings b
         JOIN public.users u ON u.id = b.user_id
         JOIN public.rooms r ON r.id = b.room_id
         WHERE b.id = $1`,
        [bookingId]
      );

      return {
        booking: enrichBookingWithStayMetrics(updatedBookingRows[0], todayStr),
        assignedRoom: updatedRoomRows[0],
      };
    });

    res.json({
      message: `Booking approved! ${result.booking.user_name} has been assigned to Room ${result.assignedRoom.room_number} (${result.booking.joining_date} to ${result.booking.leaving_date}).`,
      ...result,
    });
  } catch (error) {
    next(error);
  }
}

async function rejectBooking(req, res, next) {
  try {
    const bookingId = parsePositiveInt(req.params.id);
    if (!bookingId) throw new AppError('Invalid booking ID.', 400);

    const reason = cleanString(req.body.notes).slice(0, 255) || 'Rejected by administrator.';

    await withTransaction(async (conn) => {
      const { rows } = await conn.query(
        'SELECT * FROM public.bookings WHERE id = $1 FOR UPDATE',
        [bookingId]
      );
      const booking = rows[0];
      if (!booking) {
        throw new AppError('Booking request not found.', 404);
      }
      if (booking.booking_status !== 'PENDING') {
        throw new AppError(`Booking is already ${booking.booking_status}.`, 400);
      }

      await conn.query(
        `UPDATE public.bookings
         SET booking_status = 'REJECTED',
             reviewed_at = NOW(),
             reviewed_by = $1,
             notes = $2
         WHERE id = $3`,
        [req.auth.id, reason, bookingId]
      );
    });

    res.json({ message: 'Booking request rejected.' });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createPublicBooking,
  lookupPublicBookings,
  createBooking,
  getMyBookings,
  cancelMyBooking,
  getAllBookings,
  approveBooking,
  rejectBooking,
};
