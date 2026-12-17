const express = require('express');
const { pool, withTransaction } = require('../config/db');
const { checkAvailability } = require('../controllers/roomController');
const { createPublicBooking, lookupPublicBookings } = require('../controllers/bookingController');
const { getPaymentSettings } = require('../controllers/adminController');
const {
  naturalRoomCompare,
  findNextAvailableRoom,
  formatRoom,
  syncDatedOccupanciesTx,
} = require('../utils/allocation');

const router = express.Router();

const FOOD_TIMINGS = [
  {
    meal: 'Breakfast',
    time: '7:30 AM – 9:30 AM',
    menu: 'Idli, Dosa, Poha / Paratha, Chai, Coffee & Fresh Fruits',
  },
  {
    meal: 'Lunch',
    time: '12:30 PM – 2:30 PM',
    menu: 'Steamed Rice, Chapati, Dal, 2 Veg Curries, Curd & Salad',
  },
  {
    meal: 'Evening Snacks',
    time: '5:00 PM – 6:00 PM',
    menu: 'Hot Tea, Filter Coffee & Light Evening Snacks',
  },
  {
    meal: 'Dinner',
    time: '7:30 PM – 9:30 PM',
    menu: 'Phulka, Rice, Sabji, Dal / Special Curry & Dessert (Weekends)',
  },
];

// Public read-only PG overview (rooms 1-5 sharing, pricing, food timings, payment QR settings)
router.get('/catalog', async (_req, res, next) => {
  try {
    const { roomRows, pricingRows, paymentRows } = await withTransaction(async (conn) => {
      await syncDatedOccupanciesTx(conn);
      const { rows: rooms } = await conn.query(
        `SELECT id, room_number, sharing_type, room_capacity, current_members, status, floor, monthly_rent, amenities, image_url, description
         FROM public.rooms`
      );
      const { rows: pricing } = await conn.query(
        `SELECT id, sharing_type, capacity, price_day, price_week, price_month, price_year
         FROM public.sharing_pricing
         ORDER BY capacity ASC`
      );
      const { rows: pay } = await conn.query(
        `SELECT upi_id, payee_name, qr_image_url, payment_instructions, accept_pay_at_pg
         FROM public.payment_settings
         WHERE id = 1`
      );
      return { roomRows: rooms, pricingRows: pricing, paymentRows: pay };
    });

    const rooms = roomRows.sort(naturalRoomCompare).map(formatRoom);
    const nextAvailableRoom = findNextAvailableRoom(rooms);
    const paymentSettings = paymentRows[0] || {
      upi_id: '',
      payee_name: 'PG Booking',
      qr_image_url: null,
      payment_instructions:
        'Scan the QR code with any UPI app (GPay, PhonePe, Paytm) and enter your Transaction / UTR ID below.',
      accept_pay_at_pg: true,
    };

    res.json({
      totalRooms: rooms.length,
      rooms,
      pricing: pricingRows,
      foodTimings: FOOD_TIMINGS,
      paymentSettings,
      nextAvailableRoom,
    });
  } catch (error) {
    next(error);
  }
});

router.get('/payment-settings', getPaymentSettings);
router.get('/check-availability', checkAvailability);
router.post('/bookings', createPublicBooking);
router.get('/bookings/lookup', lookupPublicBookings);

module.exports = router;
