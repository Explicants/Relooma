const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const { resolveTenant } = require('./src/tenant');
const tenants = require('./src/tenants');
const tenantRoutes = require('./src/routes');

const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.set('trust proxy', true);

app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

app.use((req, res, next) => {
  const cfg = tenants.load();
  const host = (req.hostname || '').toLowerCase();
  if (cfg.byHost.has(host)) {
    return resolveTenant(req, res, () => tenantRoutes(req, res, next));
  }
  next();
});

app.use('/v/:tenantSlug', resolveTenant, tenantRoutes);

app.get('/', (req, res) => {
  res.render('marketing', { tenant: null, title: 'Relooma — give office gear a second life' });
});

app.use((req, res) => {
  res.status(404).render('not_found', { tenant: null, message: 'Page not found.' });
});

app.listen(PORT, () => {
  const cfg = tenants.load();
  console.log(`Relooma listening on http://localhost:${PORT}`);
  console.log('');
  console.log('Subdomain mode (no /etc/hosts edit needed; *.lvh.me resolves to 127.0.0.1):');
  for (const t of cfg.tenants) {
    console.log(`  ${t.name.padEnd(15)} → http://${t.slug}.lvh.me:${PORT}`);
  }
  console.log('');
  console.log('Path-mode fallback (works on plain localhost):');
  for (const t of cfg.tenants) {
    console.log(`  ${t.name.padEnd(15)} → http://localhost:${PORT}/v/${t.slug}`);
  }
});
