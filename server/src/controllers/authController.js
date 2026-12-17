const bcrypt = require('bcryptjs');
const { pool, withTransaction } = require('../config/db');
const { signToken } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');
const { syncDatedOccupanciesTx } = require('../utils/allocation');
const { getTodayDateString, computeStayMetrics } = require('../utils/dates');
const {
  cleanString,
  isValidEmail,
  isValidPhone,
  validatePasswordStrength,
} = require('../utils/validation');

async function registerUser(req, res, next) {
  try {
    const fullName = cleanString(req.body.full_name);
    const email = cleanString(req.body.email).toLowerCase();
    const phone = cleanString(req.body.phone);
    const password = req.body.password;

    if (!fullName || fullName.length < 2) {
      throw new AppError('Full name must be at least 2 characters.', 400);
    }
    if (!isValidEmail(email)) {
      throw new AppError('Please enter a valid email address.', 400);
    }
    if (!isValidPhone(phone)) {
      throw new AppError('Please enter a valid phone number (7-20 digits).', 400);
    }
    const passwordError = validatePasswordStrength(password);
    if (passwordError) {
      throw new AppError(passwordError, 400);
    }

    const { rows: existingUser } = await pool.query(
      'SELECT id FROM public.users WHERE email = $1',
      [email]
    );
    const { rows: existingAdmin } = await pool.query(
      'SELECT id FROM public.admins WHERE email = $1',
      [email]
    );
    if (existingUser.length > 0 || existingAdmin.length > 0) {
      throw new AppError('An account with this email already exists.', 409);
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const { rows } = await pool.query(
      `INSERT INTO public.users (full_name, email, phone, password, role, status)
       VALUES ($1, $2, $3, $4, 'USER', 'ACTIVE')
       RETURNING id, full_name, email, phone, role, status`,
      [fullName, email, phone, hashedPassword]
    );
    const user = rows[0];

    const token = signToken({
      id: user.id,
      email: user.email,
      role: user.role,
      full_name: user.full_name,
    });

    res.status(201).json({
      message: 'Registration successful! Welcome to PG Room Booking.',
      token,
      user,
    });
  } catch (error) {
    next(error);
  }
}

async function loginUser(req, res, next) {
  try {
    const email = cleanString(req.body.email).toLowerCase();
    const password = req.body.password || '';

    if (!isValidEmail(email) || !password) {
      throw new AppError('Email and password are required.', 400);
    }

    const { rows } = await pool.query(
      'SELECT id, full_name, email, phone, password, role, status, created_at FROM public.users WHERE email = $1',
      [email]
    );
    const user = rows[0];
    if (!user) {
      throw new AppError('Invalid email or password.', 401);
    }

    if (user.status !== 'ACTIVE') {
      throw new AppError('Your account is currently inactive. Please contact the administrator.', 403);
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      throw new AppError('Invalid email or password.', 401);
    }

    const token = signToken({
      id: user.id,
      email: user.email,
      role: 'USER',
      full_name: user.full_name,
    });

    res.json({
      message: 'Login successful.',
      token,
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        phone: user.phone,
        role: 'USER',
        status: user.status,
        created_at: user.created_at,
      },
    });
  } catch (error) {
    next(error);
  }
}

async function loginAdmin(req, res, next) {
  try {
    const email = cleanString(req.body.email).toLowerCase();
    const password = req.body.password || '';

    if (!isValidEmail(email) || !password) {
      throw new AppError('Admin email and password are required.', 400);
    }

    const { rows } = await pool.query(
      'SELECT id, full_name, email, password, role, created_at FROM public.admins WHERE email = $1',
      [email]
    );
    const admin = rows[0];
    if (!admin) {
      throw new AppError('Invalid admin credentials.', 401);
    }

    const isMatch = await bcrypt.compare(password, admin.password);
    if (!isMatch) {
      throw new AppError('Invalid admin credentials.', 401);
    }

    const token = signToken({
      id: admin.id,
      email: admin.email,
      role: 'ADMIN',
      full_name: admin.full_name,
    });

    res.json({
      message: 'Admin login successful.',
      token,
      user: {
        id: admin.id,
        full_name: admin.full_name,
        email: admin.email,
        role: 'ADMIN',
        created_at: admin.created_at,
      },
    });
  } catch (error) {
    next(error);
  }
}

async function getMe(req, res, next) {
  try {
    if (req.auth.role === 'ADMIN') {
      const { rows } = await pool.query(
        'SELECT id, full_name, email, role, created_at FROM public.admins WHERE id = $1',
        [req.auth.id]
      );
      const admin = rows[0];
      if (!admin) {
        throw new AppError('Admin account not found.', 404);
      }
      return res.json({ user: admin });
    }

    const todayStr = getTodayDateString();
    const { user, assignedRoom, activeBooking, roommates } = await withTransaction(async (conn) => {
      await syncDatedOccupanciesTx(conn, todayStr);

      const { rows: uRows } = await conn.query(
        'SELECT id, full_name, email, phone, role, status, created_at FROM public.users WHERE id = $1',
        [req.auth.id]
      );
      const u = uRows[0];
      if (!u) {
        throw new AppError('User account not found.', 404);
      }

      const { rows: roomRows } = await conn.query(
        `SELECT r.id, r.room_number, r.sharing_type, r.room_capacity, r.current_members, r.status,
                r.floor, r.monthly_rent, r.amenities, r.image_url, r.description,
                rm.joining_date
         FROM public.room_members rm
         JOIN public.rooms r ON r.id = rm.room_id
         WHERE rm.user_id = $1`,
        [req.auth.id]
      );
      const roomRow = roomRows[0] || null;

      const { rows: bookingRows } = await conn.query(
        `SELECT b.*, r.room_number, r.sharing_type, r.room_capacity, r.current_members, r.status AS room_status,
                r.floor, r.monthly_rent, r.amenities, r.image_url, r.description
         FROM public.bookings b
         JOIN public.rooms r ON r.id = b.room_id
         WHERE b.user_id = $1
           AND b.booking_status = 'APPROVED'
           AND b.leaving_date > $2::date
         ORDER BY b.joining_date ASC
         LIMIT 1`,
        [req.auth.id, todayStr]
      );
      const bookingRow = bookingRows[0] || null;

      let mates = [];
      const targetRoomId = roomRow ? roomRow.id : bookingRow ? bookingRow.room_id : null;
      if (targetRoomId) {
        const { rows: mateRows } = await conn.query(
          `SELECT u.id, u.full_name, rm.joining_date
           FROM public.room_members rm
           JOIN public.users u ON u.id = rm.user_id
           WHERE rm.room_id = $1
           ORDER BY rm.joining_date ASC`,
          [targetRoomId]
        );
        mates = mateRows;
      }

      return {
        user: u,
        assignedRoom: roomRow,
        activeBooking: bookingRow,
        roommates: mates,
      };
    });

    let formattedAssignedRoom = null;
    if (assignedRoom) {
      const stayInfo = activeBooking
        ? computeStayMetrics(activeBooking.joining_date, activeBooking.leaving_date, todayStr)
        : null;
      formattedAssignedRoom = {
        ...assignedRoom,
        available_beds: Math.max(
          0,
          Number(assignedRoom.room_capacity) - Number(assignedRoom.current_members)
        ),
        roommates,
        ...(activeBooking
          ? {
              booking_id: activeBooking.id,
              joining_date: activeBooking.joining_date,
              leaving_date: activeBooking.leaving_date,
              stay_duration: activeBooking.stay_duration,
              total_price: activeBooking.total_price,
              ...stayInfo,
            }
          : {}),
      };
    } else if (activeBooking) {
      const stayInfo = computeStayMetrics(
        activeBooking.joining_date,
        activeBooking.leaving_date,
        todayStr
      );
      formattedAssignedRoom = {
        id: activeBooking.room_id,
        room_number: activeBooking.room_number,
        sharing_type: activeBooking.sharing_type,
        room_capacity: activeBooking.room_capacity,
        current_members: activeBooking.current_members,
        status: activeBooking.room_status,
        floor: activeBooking.floor,
        monthly_rent: activeBooking.monthly_rent,
        amenities: activeBooking.amenities,
        image_url: activeBooking.image_url,
        description: activeBooking.description,
        available_beds: Math.max(
          0,
          Number(activeBooking.room_capacity) - Number(activeBooking.current_members)
        ),
        roommates,
        booking_id: activeBooking.id,
        joining_date: activeBooking.joining_date,
        leaving_date: activeBooking.leaving_date,
        stay_duration: activeBooking.stay_duration,
        total_price: activeBooking.total_price,
        ...stayInfo,
      };
    }

    return res.json({
      user,
      assignedRoom: formattedAssignedRoom,
    });
  } catch (error) {
    return next(error);
  }
}

async function updateProfile(req, res, next) {
  try {
    const fullName = cleanString(req.body.full_name);
    const phone = cleanString(req.body.phone);
    const currentPassword = req.body.current_password;
    const newPassword = req.body.new_password;

    if (req.auth.role === 'ADMIN') {
      const { rows } = await pool.query('SELECT * FROM public.admins WHERE id = $1', [req.auth.id]);
      const admin = rows[0];
      if (!admin) throw new AppError('Admin not found.', 404);

      const updatedName = fullName || admin.full_name;
      if (updatedName.length < 2) {
        throw new AppError('Full name must be at least 2 characters.', 400);
      }

      let hashedPassword = admin.password;
      if (newPassword) {
        if (!currentPassword) {
          throw new AppError('Current password is required to set a new password.', 400);
        }
        const matches = await bcrypt.compare(currentPassword, admin.password);
        if (!matches) {
          throw new AppError('Current password is incorrect.', 400);
        }
        const pwErr = validatePasswordStrength(newPassword);
        if (pwErr) throw new AppError(pwErr, 400);
        hashedPassword = await bcrypt.hash(newPassword, 10);
      }

      await pool.query('UPDATE public.admins SET full_name = $1, password = $2 WHERE id = $3', [
        updatedName,
        hashedPassword,
        req.auth.id,
      ]);

      return res.json({
        message: 'Admin profile updated successfully.',
        user: {
          id: admin.id,
          full_name: updatedName,
          email: admin.email,
          role: 'ADMIN',
        },
      });
    }

    const { rows } = await pool.query('SELECT * FROM public.users WHERE id = $1', [req.auth.id]);
    const user = rows[0];
    if (!user) throw new AppError('User not found.', 404);

    const updatedName = fullName || user.full_name;
    const updatedPhone = phone || user.phone;
    if (updatedName.length < 2) {
      throw new AppError('Full name must be at least 2 characters.', 400);
    }
    if (!isValidPhone(updatedPhone)) {
      throw new AppError('Please provide a valid phone number.', 400);
    }

    let hashedPassword = user.password;
    if (newPassword) {
      if (!currentPassword) {
        throw new AppError('Current password is required to set a new password.', 400);
      }
      const matches = await bcrypt.compare(currentPassword, user.password);
      if (!matches) {
        throw new AppError('Current password is incorrect.', 400);
      }
      const pwErr = validatePasswordStrength(newPassword);
      if (pwErr) throw new AppError(pwErr, 400);
      hashedPassword = await bcrypt.hash(newPassword, 10);
    }

    await pool.query(
      'UPDATE public.users SET full_name = $1, phone = $2, password = $3 WHERE id = $4',
      [updatedName, updatedPhone, hashedPassword, req.auth.id]
    );

    return res.json({
      message: 'Profile updated successfully.',
      user: {
        id: user.id,
        full_name: updatedName,
        email: user.email,
        phone: updatedPhone,
        role: 'USER',
        status: user.status,
      },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  registerUser,
  loginUser,
  loginAdmin,
  getMe,
  updateProfile,
};
