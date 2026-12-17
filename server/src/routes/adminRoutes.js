const express = require('express');
const {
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
} = require('../controllers/adminController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

// Protect every route in /api/admin
router.use(authenticate, requireRole('ADMIN'));

router.get('/dashboard', getDashboardStats);
router.get('/users', getAllUsers);
router.patch('/users/:id/status', updateUserStatus);
router.delete('/users/:id', deleteUser);
router.post('/allocations/assign', assignOrMoveUser);
router.delete('/allocations/remove/:userId', removeUserFromRoom);
router.get('/admins', getAdmins);
router.post('/admins', createAdmin);
router.get('/payment-settings', getPaymentSettings);
router.put('/payment-settings', updatePaymentSettings);

module.exports = router;
