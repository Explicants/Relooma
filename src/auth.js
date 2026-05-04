const crypto = require('crypto');

const SECRET = process.env.RELOOMA_SECRET || 'dev-secret-change-me';
if (SECRET === 'dev-secret-change-me') {
  console.warn('WARNING: using insecure default RELOOMA_SECRET. Set RELOOMA_SECRET in your environment for any non-local use.');
}

const COOKIE_NAME = 'relooma_admin';
const TOKEN_TTL_MS = 15 * 60 * 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function hmac(input) {
  return crypto.createHmac('sha256', SECRET).update(input).digest();
}

function hashToken(token) {
  return hmac(token).toString('hex');
}

function generateToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function signCookie(payload) {
  const json = JSON.stringify(payload);
  const data = Buffer.from(json).toString('base64url');
  const sig = hmac(data).toString('base64url');
  return `${data}.${sig}`;
}

function verifyCookie(value) {
  if (!value || typeof value !== 'string' || !value.includes('.')) return null;
  const [data, sig] = value.split('.');
  const expected = hmac(data).toString('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (payload.exp && payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

function issueLoginToken(db, email) {
  const token = generateToken();
  const tokenHash = hashToken(token);
  const expires = new Date(Date.now() + TOKEN_TTL_MS).toISOString();
  db.prepare('INSERT INTO admin_login_tokens (token_hash, email, expires_at) VALUES (?, ?, ?)').run(tokenHash, email, expires);
  return token;
}

function consumeLoginToken(db, token) {
  if (!token || typeof token !== 'string') return null;
  const tokenHash = hashToken(token);
  const row = db.prepare('SELECT * FROM admin_login_tokens WHERE token_hash = ?').get(tokenHash);
  if (!row) return null;
  if (row.used_at) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) return null;
  db.prepare("UPDATE admin_login_tokens SET used_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").run(row.id);
  return row.email;
}

function setAdminCookie(res, payload) {
  const value = signCookie({ ...payload, exp: Date.now() + SESSION_TTL_MS });
  res.cookie(COOKIE_NAME, value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: SESSION_TTL_MS,
    path: '/',
  });
}

function clearAdminCookie(res) {
  res.clearCookie(COOKIE_NAME, { path: '/' });
}

function getAdminFromCookie(req) {
  const value = req.cookies && req.cookies[COOKIE_NAME];
  return verifyCookie(value);
}

function requireAdmin(req, res, next) {
  const admin = getAdminFromCookie(req);
  if (!admin || admin.tenantSlug !== req.tenant.slug) {
    return res.redirect(`${req.tenantBase}/admin/login`);
  }
  const allowed = (req.tenant.admins || []).map(s => s.toLowerCase());
  if (!allowed.includes(admin.email.toLowerCase())) {
    return res.redirect(`${req.tenantBase}/admin/login`);
  }
  req.admin = admin;
  res.locals.admin = admin;
  next();
}

module.exports = {
  issueLoginToken,
  consumeLoginToken,
  setAdminCookie,
  clearAdminCookie,
  getAdminFromCookie,
  requireAdmin,
};
