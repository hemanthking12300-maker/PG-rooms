const express = require('express');
const {
  getAllRooms,
  getAvailableRooms,
  checkAvailability,
  getRoomById,
  createRoom,
  updateRoom,
  deleteRoom,
  getRoomMembersList,
} = require('../controllers/roomController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', authenticate, getAllRooms);
router.get('/available', authenticate, getAvailableRooms);
router.get('/check-availability', authenticate, checkAvailability);
router.get('/members', authenticate, requireRole('ADMIN'), getRoomMembersList);
router.get('/:id', authenticate, getRoomById);

// Admin-only room mutations
router.post('/', authenticate, requireRole('ADMIN'), createRoom);
router.put('/:id', authenticate, requireRole('ADMIN'), updateRoom);
router.delete('/:id', authenticate, requireRole('ADMIN'), deleteRoom);

module.exports = router;
