const { Pool } = require('pg');

let pool;
let schemaPromise;

function getConnectionString() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  if (process.env.POSTGRES_URL) return process.env.POSTGRES_URL;
  if (process.env.POSTGRES_PRISMA_URL) return process.env.POSTGRES_PRISMA_URL;
  // Support custom Vercel Marketplace prefixes (e.g. NEON_ROSE_HORIZON_DATABASE_URL)
  const keys = Object.keys(process.env);
  const match =
    keys.find((k) => k.endsWith('_DATABASE_URL') && !/UNPOOLED|NON_POOLING/i.test(k) && process.env[k]) ||
    keys.find((k) => k.endsWith('_POSTGRES_URL') && !/UNPOOLED|NON_POOLING/i.test(k) && process.env[k]) ||
    keys.find((k) => k.endsWith('_DATABASE_URL') && process.env[k]) ||
    keys.find((k) => k.endsWith('_POSTGRES_URL') && process.env[k]);
  return match ? process.env[match] : '';
}

function getPool() {
  if (pool) return pool;
  const raw = getConnectionString();
  if (!raw) {
    throw new Error('Database not configured. Set DATABASE_URL in environment variables.');
  }

  let connectionString = raw;
  let ssl = false;
  try {
    const parsed = new URL(raw);
    const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    const sslMode = parsed.searchParams.get('sslmode');
    if (isLocal || sslMode === 'disable') {
      ssl = false;
    } else if (sslMode === 'verify-full' || sslMode === 'verify-ca') {
      ssl = true;
    } else {
      // Cloud poolers (Neon/Supabase) require TLS; avoid pg sslmode override warnings
      parsed.searchParams.delete('sslmode');
      connectionString = parsed.toString();
      ssl = { rejectUnauthorized: false };
    }
  } catch {
    ssl = { rejectUnauthorized: false };
  }

  pool = new Pool({
    connectionString,
    ssl,
    max: 5,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000,
  });
  return pool;
}

async function ensureSchema() {
  const db = getPool();
  if (!schemaPromise) {
    schemaPromise = db
      .query(`
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          email TEXT UNIQUE NOT NULL,
          salt TEXT NOT NULL,
          hash TEXT NOT NULL,
          state TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS sessions (
          token_hash TEXT PRIMARY KEY,
          uid INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          expires BIGINT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_sessions_uid ON sessions(uid);
        CREATE TABLE IF NOT EXISTS rate_limits (
          key TEXT PRIMARY KEY,
          count INTEGER NOT NULL,
          reset_at BIGINT NOT NULL
        );
      `)
      .catch((err) => {
        schemaPromise = null;
        throw err;
      });
  }
  await schemaPromise;
  return db;
}

module.exports = { getPool, ensureSchema, getConnectionString };
