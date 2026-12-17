const path = require('path');
const { Pool, types } = require('pg');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

// Keep PostgreSQL DATE (OID 1082) as exact 'YYYY-MM-DD' string to prevent timezone shifts
types.setTypeParser(1082, (val) => val);
// Parse INT8 / BIGINT (OID 20, e.g. COUNT(*)) as integer
types.setTypeParser(20, (val) => parseInt(val, 10));

/**
 * Safely normalizes DATABASE_URL when passwords contain unencoded '#', '@', etc.
 */
function normalizeDatabaseUrl(rawUrl) {
  const trimmed = (rawUrl || '').trim();
  const match = /^(postgres(?:ql)?:\/\/)([^:@/]+):(.+)@([^@/?#]+(?::\d+)?(?:\/[^?#]*)?(?:\?.*)?)$/.exec(
    trimmed
  );
  if (!match) return trimmed;

  const [, scheme, user, rawPassword, hostAndRest] = match;
  let decodedPassword = rawPassword;
  try {
    decodedPassword = decodeURIComponent(rawPassword);
  } catch (_e) {
    // rawPassword was not percent-encoded
  }
  return `${scheme}${user}:${encodeURIComponent(decodedPassword)}@${hostAndRest}`;
}

function buildPoolConfig() {
  const connectionString = normalizeDatabaseUrl(process.env.DATABASE_URL);
  const useSsl = process.env.DB_SSL !== 'false';

  if (connectionString) {
    const isLocal =
      connectionString.includes('localhost') || connectionString.includes('127.0.0.1');
    return {
      connectionString,
      ssl: isLocal && process.env.DB_SSL !== 'true' ? false : useSsl ? { rejectUnauthorized: false } : false,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
    };
  }

  return {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 5432,
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'postgres',
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000,
  };
}

const pool = new Pool(buildPoolConfig());

pool.on('error', (err) => {
  console.warn('Supabase PostgreSQL idle client error (auto-recovering):', err.message);
});

async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (_rollbackError) {
      // Ignore rollback errors if connection already closed
    }
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  pool,
  withTransaction,
  buildPoolConfig,
  normalizeDatabaseUrl,
};
