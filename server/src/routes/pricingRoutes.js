const express = require('express');
const { getAllPricing, updatePricing } = require('../controllers/pricingController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', authenticate, getAllPricing);
router.put('/:sharingType', authenticate, requireRole('ADMIN'), updatePricing);

module.exports = router;
