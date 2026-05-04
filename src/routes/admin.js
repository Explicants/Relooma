const express = require('express');
const { LISTING_STATUSES } = require('../db');
const { formatPrice } = require('../money');
const auth = require('../auth');
const { sendMagicLink } = require('../mailer');

const router = express.Router({ mergeParams: true });

router.get('/login', (req, res) => {
  res.render('admin/login', {
    title: `${req.tenant.name} admin login`,
    error: null,
    sent: false,
    email: '',
  });
});

router.post('/login', (req, res) => {
  const email = (req.body.email || '').trim().toLowerCase();
  if (!email) {
    return res.render('admin/login', {
      title: `${req.tenant.name} admin login`,
      error: 'Email required.',
      sent: false,
      email: '',
    });
  }

  const allowed = (req.tenant.admins || []).map(s => s.toLowerCase());

  if (allowed.includes(email)) {
    const token = auth.issueLoginToken(req.db, email);
    const protocol = req.protocol;
    const host = req.get('host');
    const link = `${protocol}://${host}${req.tenantBase}/admin/login/verify?token=${encodeURIComponent(token)}`;
    sendMagicLink(email, link, req.tenant.name);
  }

  res.render('admin/login', {
    title: `${req.tenant.name} admin login`,
    error: null,
    sent: true,
    email,
  });
});

router.get('/login/verify', (req, res) => {
  const token = req.query.token;
  if (!token) return res.redirect(`${req.tenantBase}/admin/login`);

  const email = auth.consumeLoginToken(req.db, token);
  if (!email) {
    return res.status(400).render('admin/login', {
      title: `${req.tenant.name} admin login`,
      error: 'That link is invalid or expired. Request a new one.',
      sent: false,
      email: '',
    });
  }

  const allowed = (req.tenant.admins || []).map(s => s.toLowerCase());
  if (!allowed.includes(email.toLowerCase())) {
    return res.status(403).render('admin/login', {
      title: `${req.tenant.name} admin login`,
      error: 'This account is no longer authorized.',
      sent: false,
      email: '',
    });
  }

  auth.setAdminCookie(res, { tenantSlug: req.tenant.slug, email });
  res.redirect(`${req.tenantBase}/admin`);
});

router.get('/logout', (req, res) => {
  auth.clearAdminCookie(res);
  res.redirect(`${req.tenantBase}/admin/login`);
});

router.use(auth.requireAdmin);

router.get('/', (req, res) => {
  const listings = req.db.prepare(`
    SELECT l.*,
      c.slug AS category_slug, c.name AS category_name,
      (SELECT COUNT(*) FROM reservations r WHERE r.listing_id = l.id AND r.status = 'active') AS active_reservations
    FROM listings l
    LEFT JOIN categories c ON c.id = l.category_id
    ORDER BY l.created_at DESC, l.id DESC
  `).all();
  const counts = req.db.prepare('SELECT status, COUNT(*) AS n FROM listings GROUP BY status').all();
  const byStatus = Object.fromEntries(counts.map(r => [r.status, r.n]));
  const crumbs = [
    { label: req.tenant.name, href: `${req.tenantBase}/` },
    { label: 'Admin' },
  ];
  res.render('admin/dashboard', {
    listings,
    byStatus,
    statuses: LISTING_STATUSES,
    crumbs,
    formatPrice,
    title: `${req.tenant.name} admin`,
  });
});

router.post('/listings/:id/status', (req, res) => {
  const newStatus = req.body.status;
  if (!LISTING_STATUSES.includes(newStatus)) {
    return res.status(400).send('Invalid status');
  }
  req.db.prepare(`
    UPDATE listings SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = ?
  `).run(newStatus, req.params.id);
  res.redirect(`${req.tenantBase}/admin`);
});

module.exports = router;
