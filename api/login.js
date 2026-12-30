const { ensureSchema } = require('../lib/db');
const {
  sendJson,
  parseJsonBody,
  validCredentials,
  verifyPassword,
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
    const allowed = await checkRateLimit(db, 'login', req);
    if (!allowed) {
      return sendJson(res, 429, { error: 'Too many tries. Wait 15 minutes.' });
    }

    const body = await parseJsonBody(req, 16 * 1024);
    if (!validCredentials(body)) {
      return sendJson(res, 401, { error: 'Wrong email or password.' });
    }

    const email = body.email.trim().toLowerCase();
    const { rows } = await db.query(
      'SELECT id, salt, hash FROM users WHERE email = $1',
      [email]
    );
    const user = rows[0];
    if (!user || !verifyPassword(body.password, user.salt, user.hash)) {
      return sendJson(res, 401, { error: 'Wrong email or password.' });
    }

    const token = await createSession(db, user.id);
    return sendJson(res, 200, { token });
  } catch (err) {
    return handleError(res, err, 'login');
  }
};
