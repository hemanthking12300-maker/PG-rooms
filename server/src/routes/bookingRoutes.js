const express = require('express');
const {
  createBooking,
  getMyBookings,
  cancelMyBooking,
  getAllBookings,
  approveBooking,
  rejectBooking,
} = require('../controllers/bookingController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

// User booking endpoints
router.post('/', authenticate, requireRole('USER'), createBooking);
router.get('/my', authenticate, requireRole('USER'), getMyBookings);
router.patch('/:id/cancel', authenticate, requireRole('USER'), cancelMyBooking);

// Admin booking management & history endpoints
router.get('/', authenticate, requireRole('ADMIN'), getAllBookings);
router.patch('/:id/approve', authenticate, requireRole('ADMIN'), approveBooking);
router.patch('/:id/reject', authenticate, requireRole('ADMIN'), rejectBooking);

module.exports = router;
