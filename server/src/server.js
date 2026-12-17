const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const app = require('./app');
const { pool } = require('./config/db');

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  try {
    await pool.query('SELECT 1');
    console.log('Supabase PostgreSQL connection verified successfully.');
  } catch (error) {
    console.warn('Warning: Unable to connect to Supabase PostgreSQL at startup:', error.message);
    console.warn('Set DATABASE_URL in server/.env and run `npm run init-db`.');
  }

  const server = app.listen(PORT, () => {
    console.log(`PG Room Booking API running on http://localhost:${PORT}`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`Port ${PORT} is already in use by another running server process.`);
      console.error('Close the other terminal running `npm run dev` (or stop the process on port 5000) and try again.');
      process.exit(1);
    }
    throw err;
  });
}

startServer();
