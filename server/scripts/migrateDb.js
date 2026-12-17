const fs = require('fs');
const path = require('path');
const { pool } = require('../src/config/db');

/**
 * Applies the idempotent Supabase PostgreSQL schema and seed data.
 */
async function runPostgresMigration() {
  const client = await pool.connect();
  try {
    const schemaPath = path.resolve(__dirname, '../../database/schema.sql');
    const seedPath = path.resolve(__dirname, '../../database/seed.sql');
    await client.query(fs.readFileSync(schemaPath, 'utf8'));
    if (fs.existsSync(seedPath)) {
      await client.query(fs.readFileSync(seedPath, 'utf8'));
    }
    console.log('Supabase PostgreSQL schema and seed applied safely.');
  } finally {
    client.release();
    await pool.end();
  }
}

if (require.main === module) {
  runPostgresMigration().catch((err) => {
    console.error('Migration failed:', err.message);
    process.exit(1);
  });
}

module.exports = { runPostgresMigration };
