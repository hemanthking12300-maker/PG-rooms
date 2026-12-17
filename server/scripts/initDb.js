const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const { normalizeDatabaseUrl } = require('../src/config/db');

const envPath = path.resolve(__dirname, '../.env');
const envExamplePath = path.resolve(__dirname, '../.env.example');

if (!fs.existsSync(envPath) && fs.existsSync(envExamplePath)) {
  fs.copyFileSync(envExamplePath, envPath);
  console.log('Created server/.env from server/.env.example');
}

require('dotenv').config({ path: envPath });

function promptLine(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function saveDatabaseUrlToEnv(databaseUrl) {
  if (!fs.existsSync(envPath)) return;
  let content = fs.readFileSync(envPath, 'utf8');
  if (/^DATABASE_URL=.*$/m.test(content)) {
    content = content.replace(/^DATABASE_URL=.*$/m, `DATABASE_URL=${databaseUrl}`);
  } else {
    content += `\nDATABASE_URL=${databaseUrl}\n`;
  }
  fs.writeFileSync(envPath, content, 'utf8');
}

async function resolveConnectionString() {
  let url = (process.env.DATABASE_URL || '').trim();
  if ((!url || url.includes('YOUR_PROJECT_REF')) && process.stdin.isTTY) {
    console.log('\nDATABASE_URL is not configured in server/.env.');
    url = await promptLine('Paste your Supabase PostgreSQL Connection String (DATABASE_URL): ');
    if (url) {
      saveDatabaseUrlToEnv(url);
      console.log('Saved DATABASE_URL to server/.env');
    }
  }
  if (!url || url.includes('YOUR_PROJECT_REF')) {
    throw new Error('DATABASE_URL is missing. Add your Supabase PostgreSQL URL to server/.env and re-run.');
  }
  return url;
}

async function initDatabase() {
  const connectionString = normalizeDatabaseUrl(await resolveConnectionString());
  const isLocal =
    connectionString.includes('localhost') || connectionString.includes('127.0.0.1');
  const useSsl = isLocal && process.env.DB_SSL !== 'true' ? false : process.env.DB_SSL !== 'false';

  const pool = new Pool({
    connectionString,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
  });

  const adminName = process.env.DEFAULT_ADMIN_NAME || 'PG Administrator';
  const adminEmail = (process.env.DEFAULT_ADMIN_EMAIL || 'admin@pgbooking.com').toLowerCase();
  const adminPassword = process.env.DEFAULT_ADMIN_PASSWORD || 'Admin@123';
  const includeSeedRooms = process.argv.includes('--seed');

  const client = await pool.connect();
  try {
    const schemaPath = path.resolve(__dirname, '../../database/schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    await client.query(schemaSql);
    console.log('Supabase PostgreSQL schema (tables, indexes, RLS) initialized.');

    const hashedAdminPassword = await bcrypt.hash(adminPassword, 10);
    await client.query(
      `INSERT INTO public.admins (full_name, email, password, role)
       VALUES ($1, $2, $3, 'ADMIN')
       ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name`,
      [adminName, adminEmail, hashedAdminPassword]
    );
    console.log(`Default admin ready: ${adminEmail} (password: ${adminPassword})`);

    if (includeSeedRooms) {
      const seedPath = path.resolve(__dirname, '../../database/seed.sql');
      const seedSql = fs.readFileSync(seedPath, 'utf8');
      await client.query(seedSql);
      console.log('Sharing prices (1-5 Sharing) and starter PG rooms seeded.');
    }
  } finally {
    client.release();
    await pool.end();
  }
}

initDatabase()
  .then(() => {
    console.log('Supabase database initialization complete.');
    process.exit(0);
  })
  .catch((err) => {
    console.error('Failed to initialize Supabase database:', err.message);
    process.exit(1);
  });
