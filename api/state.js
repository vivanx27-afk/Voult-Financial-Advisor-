const { sendJson, parseJsonBody, requireAuth, handleError } = require('../lib/auth');

const MAX_STATE_BYTES = 512 * 1024;

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'PUT') {
    res.setHeader('Allow', 'GET, PUT');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  try {
    const auth = await requireAuth(req, res);
    if (!auth) return;
    const { db, uid } = auth;

    if (req.method === 'GET') {
      const { rows } = await db.query('SELECT state FROM users WHERE id = $1', [uid]);
      return sendJson(res, 200, { state: rows[0] ? rows[0].state : null });
    }

    const body = await parseJsonBody(req, MAX_STATE_BYTES);
    if (typeof body?.state !== 'string') {
      return sendJson(res, 400, { error: 'Bad data.' });
    }
    await db.query('UPDATE users SET state = $1 WHERE id = $2', [body.state, uid]);
    return sendJson(res, 200, { ok: true });
  } catch (err) {
    return handleError(res, err, 'state');
  }
};
