const express = require('express');
const { formatPrice } = require('../money');

const router = express.Router({ mergeParams: true });

router.get('/', (req, res) => {
  const categorySlug = req.query.category || null;
  const brand = req.query.brand || null;
  const status = req.query.status || null;

  let activeCategory = null;
  if (categorySlug) {
    activeCategory = req.db.prepare('SELECT id, slug, name FROM categories WHERE slug = ?').get(categorySlug) || null;
  }
  res.locals.activeCategorySlug = activeCategory ? activeCategory.slug : null;

  const listings = req.db.prepare(`
    SELECT l.*, c.slug AS category_slug, c.name AS category_name
    FROM listings l
    LEFT JOIN categories c ON c.id = l.category_id
    WHERE (@category_id IS NULL OR l.category_id = @category_id)
      AND (@brand IS NULL OR l.brand = @brand)
      AND (@status IS NULL OR l.status = @status)
    ORDER BY
      CASE l.status WHEN 'available' THEN 0 WHEN 'reserved' THEN 1 WHEN 'inspection_needed' THEN 2 ELSE 3 END,
      l.brand, l.model, l.price_minor
  `).all({ category_id: activeCategory ? activeCategory.id : null, brand, status });

  const brands = req.db.prepare('SELECT DISTINCT brand FROM listings ORDER BY brand').all().map(r => r.brand);

  const crumbs = activeCategory
    ? [{ label: req.tenant.name, href: `${req.tenantBase}/` }, { label: activeCategory.name }]
    : null;

  res.render('catalog', {
    listings,
    brands,
    activeBrand: brand,
    activeStatus: status,
    activeCategory,
    crumbs,
    formatPrice,
    title: activeCategory ? `${activeCategory.name} — ${req.tenant.name}` : `${req.tenant.name} — used hardware`,
  });
});

router.get('/listings/:id', (req, res) => {
  const listing = req.db.prepare(`
    SELECT l.*, c.slug AS category_slug, c.name AS category_name
    FROM listings l
    LEFT JOIN categories c ON c.id = l.category_id
    WHERE l.id = ?
  `).get(req.params.id);
  if (!listing) return res.status(404).render('not_found', { message: 'Listing not found.' });

  res.locals.activeCategorySlug = listing.category_slug;

  const crumbs = [{ label: req.tenant.name, href: `${req.tenantBase}/` }];
  if (listing.category_slug) {
    crumbs.push({ label: listing.category_name, href: `${req.tenantBase}/?category=${listing.category_slug}` });
  }
  crumbs.push({ label: `${listing.brand} ${listing.model}` });

  res.render('listing', {
    listing,
    crumbs,
    formatPrice,
    title: `${listing.brand} ${listing.model}`,
  });
});

router.post('/listings/:id/reserve', (req, res) => {
  const listing = req.db.prepare(`
    SELECT l.*, c.slug AS category_slug, c.name AS category_name
    FROM listings l
    LEFT JOIN categories c ON c.id = l.category_id
    WHERE l.id = ?
  `).get(req.params.id);
  if (!listing) return res.status(404).render('not_found', { message: 'Listing not found.' });

  res.locals.activeCategorySlug = listing.category_slug;

  const name = (req.body.name || '').trim();
  const email = (req.body.email || '').trim().toLowerCase();
  const message = (req.body.message || '').trim() || null;

  const crumbs = [{ label: req.tenant.name, href: `${req.tenantBase}/` }];
  if (listing.category_slug) crumbs.push({ label: listing.category_name, href: `${req.tenantBase}/?category=${listing.category_slug}` });
  crumbs.push({ label: `${listing.brand} ${listing.model}` });

  const renderForm = (error, status = 400) => res.status(status).render('listing', {
    listing,
    crumbs,
    formatPrice,
    title: `${listing.brand} ${listing.model}`,
    error,
    formValues: { name, email, message },
  });

  if (!name || !email) return renderForm('Name and email are required.');

  const emailDomain = email.split('@')[1];
  const allowed = (req.tenant.emailDomains || []).map(d => d.toLowerCase());
  if (!emailDomain || !allowed.includes(emailDomain)) {
    return renderForm(`This shop is for ${req.tenant.name} employees only. Please use your work email (${allowed.join(', ')}).`, 403);
  }

  if (listing.status !== 'available') {
    return renderForm('Sorry — this item is no longer available.', 409);
  }

  const reserveStmt = req.db.prepare(`
    UPDATE listings SET status = 'reserved', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = ? AND status = 'available'
  `);
  const insertStmt = req.db.prepare(`
    INSERT INTO reservations (listing_id, reserver_name, reserver_email, message, expires_at)
    VALUES (?, ?, ?, ?, ?)
  `);

  const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const txn = req.db.transaction(() => {
    const result = reserveStmt.run(listing.id);
    if (result.changes === 0) throw new Error('race');
    insertStmt.run(listing.id, name, email, message, expires);
  });

  try {
    txn();
  } catch {
    return renderForm('Sorry — someone reserved this item just before you.', 409);
  }
  res.redirect(`${req.tenantBase}/listings/${listing.id}/reserved`);
});

router.get('/listings/:id/reserved', (req, res) => {
  const listing = req.db.prepare(`
    SELECT l.*, c.slug AS category_slug, c.name AS category_name
    FROM listings l
    LEFT JOIN categories c ON c.id = l.category_id
    WHERE l.id = ?
  `).get(req.params.id);
  if (!listing) return res.status(404).render('not_found', { message: 'Listing not found.' });

  res.locals.activeCategorySlug = listing.category_slug;

  const crumbs = [{ label: req.tenant.name, href: `${req.tenantBase}/` }];
  if (listing.category_slug) crumbs.push({ label: listing.category_name, href: `${req.tenantBase}/?category=${listing.category_slug}` });
  crumbs.push({ label: 'Reserved' });

  res.render('reserved', {
    listing,
    crumbs,
    formatPrice,
    title: 'Reservation confirmed',
  });
});

module.exports = router;
