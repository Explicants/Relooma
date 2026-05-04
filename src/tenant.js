const { getDb } = require('./db');
const tenants = require('./tenants');

const THEME_KEYS = ['brand-50', 'brand-100', 'brand-200', 'brand-500', 'brand-600', 'brand-700'];
const THEME_VALUE = /^\d{1,3}\s+\d{1,3}\s+\d{1,3}$/;

function generateThemeCss(theme) {
  if (!theme || typeof theme !== 'object') return null;
  const decls = [];
  for (const key of THEME_KEYS) {
    const v = typeof theme[key] === 'string' ? theme[key].trim().replace(/\s+/g, ' ') : null;
    if (v && THEME_VALUE.test(v)) {
      decls.push(`--${key}:${v}`);
    }
  }
  return decls.length ? `:root{${decls.join(';')}}` : null;
}

function resolveTenant(req, res, next) {
  const cfg = tenants.load();
  const host = (req.hostname || '').toLowerCase();
  let tenant = cfg.byHost.get(host);
  let viaHost = !!tenant;
  if (!tenant && req.params && req.params.tenantSlug) {
    tenant = cfg.bySlug.get(req.params.tenantSlug);
  }
  if (!tenant) {
    return res.status(404).render('not_found', { tenant: null, message: 'Unknown shop.' });
  }
  req.tenant = tenant;
  req.db = getDb(tenant.slug);
  req.tenantBase = viaHost ? '' : `/v/${tenant.slug}`;
  res.locals.tenant = tenant;
  res.locals.tenantBase = req.tenantBase;
  res.locals.themeCss = generateThemeCss(tenant.theme);
  res.locals.categories = req.db.prepare('SELECT id, slug, name FROM categories ORDER BY sort_order, name').all();
  res.locals.activeCategorySlug = null;
  next();
}

module.exports = { resolveTenant, generateThemeCss };
