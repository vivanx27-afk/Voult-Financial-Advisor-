const { sendJson, requireAuth, handleError } = require('../lib/auth');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'DELETE') {
    res.setHeader('Allow', 'DELETE');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  try {
    const auth = await requireAuth(req, res);
    if (!auth) return;
    const { db, uid } = auth;

    await db.query('DELETE FROM users WHERE id = $1', [uid]);
    return sendJson(res, 200, { ok: true });
  } catch (err) {
    return handleError(res, err, 'account');
  }
};
