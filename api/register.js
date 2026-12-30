const crypto = require('crypto');
const { ensureSchema } = require('../lib/db');
const {
  sendJson,
  parseJsonBody,
  validCredentials,
  hashPassword,
  createSession,
  checkRateLimit,
  handleError,
} = require('../lib/auth');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  try {
    const db = await ensureSchema();
    const allowed = await checkRateLimit(db, 'register', req);
    if (!allowed) {
      return sendJson(res, 429, { error: 'Too many tries. Wait 15 minutes.' });
    }

    const body = await parseJsonBody(req, 16 * 1024);
    if (!validCredentials(body)) {
      return sendJson(res, 400, {
        error: 'Enter a valid email and a password of 8 or more characters.',
      });
    }
    if (body.adult !== true) {
      return sendJson(res, 400, { error: 'You must be 18 or older.' });
    }

    const email = body.email.trim().toLowerCase();
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPassword(body.password, salt);

    try {
      const { rows } = await db.query(
        'INSERT INTO users (email, salt, hash) VALUES ($1, $2, $3) RETURNING id',
        [email, salt, hash]
      );
      const token = await createSession(db, rows[0].id);
      return sendJson(res, 200, { token });
    } catch (err) {
      if (err && err.code === '23505') {
        return sendJson(res, 409, { error: 'That email is already registered.' });
      }
      throw err;
    }
  } catch (err) {
    return handleError(res, err, 'register');
  }
};
