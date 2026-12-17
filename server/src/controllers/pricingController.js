const { pool, withTransaction } = require('../config/db');
const { AppError } = require('../middleware/errorHandler');
const { VALID_SHARING_TYPES } = require('../utils/dates');

async function getAllPricing(_req, res, next) {
  try {
    const { rows: pricing } = await pool.query(
      `SELECT id, sharing_type, capacity, price_day, price_week, price_month, price_year, updated_at
       FROM public.sharing_pricing
       ORDER BY capacity ASC`
    );
    res.json({ pricing });
  } catch (error) {
    next(error);
  }
}

async function updatePricing(req, res, next) {
  try {
    const sharingType = decodeURIComponent(req.params.sharingType || '').trim();
    if (!VALID_SHARING_TYPES.includes(sharingType)) {
      throw new AppError(`Invalid sharing type. Allowed: ${VALID_SHARING_TYPES.join(', ')}`, 400);
    }

    const priceDay = Number(req.body.price_day);
    const priceWeek = Number(req.body.price_week);
    const priceMonth = Number(req.body.price_month);
    const priceYear = Number(req.body.price_year);

    if (
      [priceDay, priceWeek, priceMonth, priceYear].some(
        (v) => Number.isNaN(v) || v <= 0
      )
    ) {
      throw new AppError('All duration prices (day, week, month, year) must be positive numbers.', 400);
    }

    const updated = await withTransaction(async (conn) => {
      const { rows: existingRows } = await conn.query(
        'SELECT * FROM public.sharing_pricing WHERE sharing_type = $1 FOR UPDATE',
        [sharingType]
      );
      if (existingRows.length === 0) {
        throw new AppError(`Pricing entry not found for ${sharingType}.`, 404);
      }

      const { rows: updatedRows } = await conn.query(
        `UPDATE public.sharing_pricing
         SET price_day = $1, price_week = $2, price_month = $3, price_year = $4
         WHERE sharing_type = $5
         RETURNING *`,
        [priceDay, priceWeek, priceMonth, priceYear, sharingType]
      );

      await conn.query(
        'UPDATE public.rooms SET monthly_rent = $1 WHERE sharing_type = $2',
        [priceMonth, sharingType]
      );

      return updatedRows[0];
    });

    res.json({
      message: `Updated ${sharingType} prices. Existing bookings retain their saved prices.`,
      pricing: updated,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getAllPricing,
  updatePricing,
};
