const crypto = require('crypto');
const { ensureSchema } = require('./db');

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_ATTEMPTS = 20;
const EMAIL_RE = /^\S+@\S+\.\S+$/;

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

async function parseJsonBody(req, maxBytes = 128 * 1024) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    const size = Buffer.byteLength(JSON.stringify(req.body), 'utf8');
    if (size > maxBytes) {
      const err = new Error('Payload too large.');
      err.status = 413;
      throw err;
    }
    return req.body;
  }
  if (typeof req.body === 'string') {
    if (Buffer.byteLength(req.body, 'utf8') > maxBytes) {
      const err = new Error('Payload too large.');
      err.status = 413;
      throw err;
    }
    try {
      return JSON.parse(req.body);
    } catch {
      const err = new Error('Invalid JSON.');
      err.status = 400;
      throw err;
    }
  }

  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        const err = new Error('Payload too large.');
        err.status = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        const err = new Error('Invalid JSON.');
        err.status = 400;
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function validCredentials(body) {
  return (
    body &&
    typeof body.email === 'string' &&
    EMAIL_RE.test(body.email.trim()) &&
    typeof body.password === 'string' &&
    body.password.length >= 8 &&
    body.password.length < 100
  );
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password, salt, expectedHash) {
  const actual = Buffer.from(hashPassword(password, salt), 'utf8');
  const expected = Buffer.from(String(expectedHash || ''), 'utf8');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function createSession(db, uid) {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const expires = Date.now() + SESSION_TTL_MS;
  await db.query(
    'INSERT INTO sessions (token_hash, uid, expires) VALUES ($1, $2, $3)',
    [tokenHash, uid, expires]
  );
  return token;
}

async function checkRateLimit(db, action, req) {
  const ip = getClientIp(req);
  const key = `${action}:${ip}`;
  const now = Date.now();
  const resetAt = now + RATE_WINDOW_MS;

  const { rows } = await db.query(
    `INSERT INTO rate_limits (key, count, reset_at)
     VALUES ($1, 1, $2)
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN rate_limits.reset_at <= $3 THEN 1 ELSE rate_limits.count + 1 END,
       reset_at = CASE WHEN rate_limits.reset_at <= $3 THEN $2 ELSE rate_limits.reset_at END
     RETURNING count`,
    [key, resetAt, now]
  );
  return rows[0].count <= RATE_MAX_ATTEMPTS;
}

async function requireAuth(req, res) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token || token === 'null') {
    sendJson(res, 401, { error: 'Please log in.' });
    return null;
  }
  const db = await ensureSchema();
  const tokenHash = hashToken(token);
  const { rows } = await db.query(
    'SELECT uid FROM sessions WHERE token_hash = $1 AND expires > $2',
    [tokenHash, Date.now()]
  );
  if (!rows.length) {
    sendJson(res, 401, { error: 'Please log in.' });
    return null;
  }
  return { db, uid: rows[0].uid };
}

function handleError(res, err, label) {
  if (err && err.status) {
    return sendJson(res, err.status, { error: err.message });
  }
  console.error(`${label}:`, err && err.message ? err.message : err);
  if (err && /Database not configured/i.test(err.message)) {
    return sendJson(res, 503, { error: 'Server database is not configured yet.' });
  }
  return sendJson(res, 500, { error: 'Server error. Please try again.' });
}

module.exports = {
  sendJson,
  parseJsonBody,
  validCredentials,
  hashPassword,
  verifyPassword,
  createSession,
  checkRateLimit,
  requireAuth,
  handleError,
};
