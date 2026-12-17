const bcrypt = require('bcryptjs');
const { pool, withTransaction } = require('../config/db');
const { AppError } = require('../middleware/errorHandler');
const {
  naturalRoomCompare,
  findNextAvailableRoom,
  formatRoom,
  assignUserToRoomTx,
  moveUserToRoomTx,
  removeUserFromRoomTx,
  syncRoomOccupancyTx,
  syncDatedOccupanciesTx,
} = require('../utils/allocation');
const { getTodayDateString, addDays, computeStayMetrics } = require('../utils/dates');
const {
  cleanString,
  isValidEmail,
  parsePositiveInt,
  validatePasswordStrength,
} = require('../utils/validation');

async function getDashboardStats(_req, res, next) {
  try {
    const todayStr = getTodayDateString();
    const sevenDaysLaterStr = addDays(todayStr, 7);

    const {
      rooms,
      pendingCount,
      usersCount,
      joiningToday,
      leavingToday,
      endingWithin7Days,
      recentBookings,
    } =
      await withTransaction(async (conn) => {
        await syncDatedOccupanciesTx(conn, todayStr);

        const { rows: roomRows } = await conn.query('SELECT * FROM public.rooms');
        const { rows: pendingRows } = await conn.query(
          "SELECT COUNT(*)::int AS cnt FROM public.bookings WHERE booking_status = 'PENDING'"
        );
        const { rows: usersRows } = await conn.query('SELECT COUNT(*)::int AS cnt FROM public.users');

        const { rows: joiningRows } = await conn.query(
          `SELECT b.id, b.user_id, b.room_id, b.sharing_type, b.joining_date, b.leaving_date, b.stay_duration, b.total_price,
                  u.full_name AS user_name, u.email AS user_email, u.phone AS user_phone,
                  r.room_number, r.floor
           FROM public.bookings b
           JOIN public.users u ON u.id = b.user_id
           JOIN public.rooms r ON r.id = b.room_id
           WHERE b.booking_status = 'APPROVED' AND b.joining_date = $1::date
           ORDER BY r.room_number ASC, u.full_name ASC`,
          [todayStr]
        );

        const { rows: leavingRows } = await conn.query(
          `SELECT b.id, b.user_id, b.room_id, b.sharing_type, b.joining_date, b.leaving_date, b.stay_duration, b.total_price,
                  u.full_name AS user_name, u.email AS user_email, u.phone AS user_phone,
                  r.room_number, r.floor
           FROM public.bookings b
           JOIN public.users u ON u.id = b.user_id
           JOIN public.rooms r ON r.id = b.room_id
           WHERE b.booking_status = 'APPROVED' AND b.leaving_date = $1::date
           ORDER BY r.room_number ASC, u.full_name ASC`,
          [todayStr]
        );

        const { rows: endingSoonRows } = await conn.query(
          `SELECT b.id, b.user_id, b.room_id, b.sharing_type, b.joining_date, b.leaving_date, b.stay_duration, b.total_price,
                  u.full_name AS user_name, u.email AS user_email, u.phone AS user_phone,
                  r.room_number, r.floor
           FROM public.bookings b
           JOIN public.users u ON u.id = b.user_id
           JOIN public.rooms r ON r.id = b.room_id
           WHERE b.booking_status = 'APPROVED'
             AND b.leaving_date >= $1::date
             AND b.leaving_date <= $2::date
           ORDER BY b.leaving_date ASC, r.room_number ASC`,
          [todayStr, sevenDaysLaterStr]
        );

        const { rows: recentRows } = await conn.query(
          `SELECT b.id, b.sharing_type, b.booking_status, b.joining_date, b.leaving_date,
                  b.stay_duration, b.total_price, b.booking_date,
                  u.full_name AS user_name, u.email AS user_email,
                  r.room_number
           FROM public.bookings b
           JOIN public.users u ON u.id = b.user_id
           LEFT JOIN public.rooms r ON r.id = b.room_id
           ORDER BY b.booking_date DESC, b.id DESC
           LIMIT 5`
        );

        return {
          rooms: roomRows,
          pendingCount: Number(pendingRows[0]?.cnt || 0),
          usersCount: Number(usersRows[0]?.cnt || 0),
          joiningToday: joiningRows.map((b) => ({
            ...b,
            ...computeStayMetrics(b.joining_date, b.leaving_date, todayStr),
          })),
          leavingToday: leavingRows.map((b) => ({
            ...b,
            ...computeStayMetrics(b.joining_date, b.leaving_date, todayStr),
          })),
          endingWithin7Days: endingSoonRows.map((b) => ({
            ...b,
            ...computeStayMetrics(b.joining_date, b.leaving_date, todayStr),
          })),
          recentBookings: recentRows,
        };
      });

    const formattedRooms = rooms.sort(naturalRoomCompare).map(formatRoom);

    const totalRooms = formattedRooms.length;
    const availableRooms = formattedRooms.filter((r) => r.status === 'AVAILABLE').length;
    const fullRooms = formattedRooms.filter((r) => r.status === 'FULL').length;
    const occupiedRooms = formattedRooms.filter((r) => r.current_members > 0).length;
    const vacantRooms = formattedRooms.filter((r) => r.current_members === 0).length;
    const totalMembers = formattedRooms.reduce((sum, r) => sum + Number(r.current_members), 0);
    const totalCapacity = formattedRooms.reduce((sum, r) => sum + Number(r.room_capacity), 0);
    const availableBeds = Math.max(0, totalCapacity - totalMembers);
    const nextAvailableRoom = findNextAvailableRoom(formattedRooms);

    res.json({
      today: todayStr,
      stats: {
        totalRooms,
        availableRooms,
        fullRooms,
        occupiedRooms,
        vacantRooms,
        totalMembers,
        totalCapacity,
        availableBeds,
        pendingBookings: pendingCount,
        totalUsers: usersCount,
      },
      stayAlerts: {
        joiningToday,
        leavingToday,
        endingWithin7Days,
      },
      recentBookings,
      nextAvailableRoom,
      availabilityMessage: nextAvailableRoom
        ? `Next available: Room ${nextAvailableRoom.room_number} (${nextAvailableRoom.available_beds} bed(s) left)`
        : 'No Rooms Available',
      rooms: formattedRooms,
    });
  } catch (error) {
    next(error);
  }
}

async function getAllUsers(_req, res, next) {
  try {
    const { rows: users } = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.status, u.created_at,
              rm.room_id AS assigned_room_id, rm.joining_date,
              r.room_number AS assigned_room_number,
              (
                SELECT b.booking_status
                FROM public.bookings b
                WHERE b.user_id = u.id
                ORDER BY b.booking_date DESC, b.id DESC
                LIMIT 1
              ) AS latest_booking_status
       FROM public.users u
       LEFT JOIN public.room_members rm ON rm.user_id = u.id
       LEFT JOIN public.rooms r ON r.id = rm.room_id
       ORDER BY u.created_at DESC, u.id DESC`
    );

    res.json({ users });
  } catch (error) {
    next(error);
  }
}

async function updateUserStatus(req, res, next) {
  try {
    const userId = parsePositiveInt(req.params.id);
    if (!userId) throw new AppError('Invalid user ID.', 400);

    const status = cleanString(req.body.status).toUpperCase();
    if (!['ACTIVE', 'INACTIVE'].includes(status)) {
      throw new AppError("Status must be either 'ACTIVE' or 'INACTIVE'.", 400);
    }

    await withTransaction(async (conn) => {
      const { rows: userRows } = await conn.query(
        'SELECT id, full_name FROM public.users WHERE id = $1 FOR UPDATE',
        [userId]
      );
      if (userRows.length === 0) throw new AppError('User not found.', 404);

      if (status === 'INACTIVE') {
        const { rows: memRows } = await conn.query(
          'SELECT id FROM public.room_members WHERE user_id = $1 FOR UPDATE',
          [userId]
        );
        if (memRows.length > 0) {
          throw new AppError(
            'Cannot deactivate a user who is currently assigned to a room. Remove them from the room first.',
            409
          );
        }
      }

      await conn.query('UPDATE public.users SET status = $1 WHERE id = $2', [status, userId]);
    });

    res.json({ message: `User status updated to ${status}.` });
  } catch (error) {
    next(error);
  }
}

async function deleteUser(req, res, next) {
  try {
    const userId = parsePositiveInt(req.params.id);
    if (!userId) throw new AppError('Invalid user ID.', 400);

    await withTransaction(async (conn) => {
      const { rows: userRows } = await conn.query(
        'SELECT id FROM public.users WHERE id = $1 FOR UPDATE',
        [userId]
      );
      if (userRows.length === 0) throw new AppError('User not found.', 404);

      const { rows: memRows } = await conn.query(
        'SELECT id, room_id FROM public.room_members WHERE user_id = $1 FOR UPDATE',
        [userId]
      );
      const membership = memRows[0];

      if (membership) {
        await conn.query('SELECT id FROM public.rooms WHERE id = $1 FOR UPDATE', [membership.room_id]);
        await conn.query('DELETE FROM public.room_members WHERE id = $1', [membership.id]);
        await syncRoomOccupancyTx(conn, membership.room_id);
      }

      await conn.query('DELETE FROM public.users WHERE id = $1', [userId]);
    });

    res.json({ message: 'User account deleted successfully.' });
  } catch (error) {
    next(error);
  }
}

async function assignOrMoveUser(req, res, next) {
  try {
    const userId = parsePositiveInt(req.body.user_id);
    const roomId = req.body.room_id ? parsePositiveInt(req.body.room_id) : null;
    const mode = cleanString(req.body.mode).toLowerCase();

    if (!userId) throw new AppError('Valid user_id is required.', 400);

    const result = await withTransaction(async (conn) => {
      const { rows: memRows } = await conn.query(
        'SELECT id, room_id FROM public.room_members WHERE user_id = $1 FOR UPDATE',
        [userId]
      );

      if (memRows.length > 0) {
        if (!roomId) {
          throw new AppError('Target room_id is required to transfer an assigned user.', 400);
        }
        return moveUserToRoomTx(conn, { userId, targetRoomId: roomId });
      }

      const preferSequential = mode === 'sequential' || !roomId;
      return assignUserToRoomTx(conn, {
        userId,
        targetRoomId: roomId,
        preferSequential,
      });
    });

    const actionText = result.previousRoomNumber
      ? `transferred from Room ${result.previousRoomNumber} to Room ${result.room.room_number}`
      : `assigned to Room ${result.room.room_number}`;

    res.json({
      message: `${result.user.full_name} ${actionText} (${result.room.current_members}/${result.room.room_capacity} occupied).`,
      room: result.room,
      user: result.user,
    });
  } catch (error) {
    next(error);
  }
}

async function removeUserFromRoom(req, res, next) {
  try {
    const userId = parsePositiveInt(req.params.userId || req.body.user_id);
    if (!userId) throw new AppError('Valid user ID is required.', 400);

    const result = await withTransaction(async (conn) => removeUserFromRoomTx(conn, { userId }));

    res.json({
      message: `User removed from Room ${result.roomNumber}. Room occupancy updated (${result.status}).`,
      ...result,
    });
  } catch (error) {
    next(error);
  }
}

async function getAdmins(_req, res, next) {
  try {
    const { rows: admins } = await pool.query(
      'SELECT id, full_name, email, role, created_at FROM public.admins ORDER BY created_at ASC'
    );
    res.json({ admins });
  } catch (error) {
    next(error);
  }
}

async function createAdmin(req, res, next) {
  try {
    const fullName = cleanString(req.body.full_name);
    const email = cleanString(req.body.email).toLowerCase();
    const password = req.body.password;

    if (!fullName || fullName.length < 2) {
      throw new AppError('Full name must be at least 2 characters.', 400);
    }
    if (!isValidEmail(email)) {
      throw new AppError('Valid email address is required.', 400);
    }
    const pwErr = validatePasswordStrength(password);
    if (pwErr) throw new AppError(pwErr, 400);

    const { rows: dupAdmin } = await pool.query(
      'SELECT id FROM public.admins WHERE email = $1',
      [email]
    );
    const { rows: dupUser } = await pool.query(
      'SELECT id FROM public.users WHERE email = $1',
      [email]
    );
    if (dupAdmin.length > 0 || dupUser.length > 0) {
      throw new AppError('An account with this email already exists.', 409);
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const { rows: inserted } = await pool.query(
      `INSERT INTO public.admins (full_name, email, password, role)
       VALUES ($1, $2, $3, 'ADMIN')
       RETURNING id, full_name, email, role`,
      [fullName, email, hashedPassword]
    );

    res.status(201).json({
      message: 'New administrator account created.',
      admin: inserted[0],
    });
  } catch (error) {
    next(error);
  }
}

async function getPaymentSettings(_req, res, next) {
  try {
    const { rows } = await pool.query(
      `SELECT id, upi_id, payee_name, qr_image_url, payment_instructions, accept_pay_at_pg, updated_at
       FROM public.payment_settings
       WHERE id = 1`
    );
    const settings = rows[0] || {
      id: 1,
      upi_id: '',
      payee_name: 'PG Booking',
      qr_image_url: null,
      payment_instructions:
        'Scan the QR code with any UPI app (GPay, PhonePe, Paytm) and enter your Transaction / UTR ID below.',
      accept_pay_at_pg: true,
    };
    res.json({ paymentSettings: settings });
  } catch (error) {
    next(error);
  }
}

async function updatePaymentSettings(req, res, next) {
  try {
    const upiId = cleanString(req.body.upi_id).slice(0, 120);
    const payeeName = cleanString(req.body.payee_name).slice(0, 120) || 'PG Booking';
    const rawQr = typeof req.body.qr_image_url === 'string' ? req.body.qr_image_url.trim() : '';
    const instructions =
      cleanString(req.body.payment_instructions).slice(0, 400) ||
      'Scan the QR code with any UPI app (GPay, PhonePe, Paytm) and enter your Transaction / UTR ID below.';
    const acceptPayAtPg = req.body.accept_pay_at_pg !== false;

    if (
      rawQr &&
      !/^data:image\/(png|jpe?g|webp|gif|svg\+xml);base64,/i.test(rawQr) &&
      !/^https?:\/\//i.test(rawQr)
    ) {
      throw new AppError('Invalid QR code format. Paste a valid image or https URL.', 400);
    }

    const { rows } = await pool.query(
      `INSERT INTO public.payment_settings (id, upi_id, payee_name, qr_image_url, payment_instructions, accept_pay_at_pg)
       VALUES (1, $1, $2, $3, $4, $5)
       ON CONFLICT (id) DO UPDATE SET
         upi_id = EXCLUDED.upi_id,
         payee_name = EXCLUDED.payee_name,
         qr_image_url = EXCLUDED.qr_image_url,
         payment_instructions = EXCLUDED.payment_instructions,
         accept_pay_at_pg = EXCLUDED.accept_pay_at_pg
       RETURNING id, upi_id, payee_name, qr_image_url, payment_instructions, accept_pay_at_pg, updated_at`,
      [upiId, payeeName, rawQr || null, instructions, acceptPayAtPg]
    );

    res.json({
      message: 'Payment QR & method settings saved successfully.',
      paymentSettings: rows[0],
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getDashboardStats,
  getAllUsers,
  updateUserStatus,
  deleteUser,
  assignOrMoveUser,
  removeUserFromRoom,
  getAdmins,
  createAdmin,
  getPaymentSettings,
  updatePaymentSettings,
};
