const { initDb } = require('./db');
const tenants = require('./tenants');

const cfg = tenants.load();

const upsertCategory = (db) => db.prepare(`
  INSERT INTO categories (slug, name, sort_order)
  VALUES (@slug, @name, @sort_order)
  ON CONFLICT(slug) DO NOTHING
`);

for (const t of cfg.tenants) {
  const db = initDb(t.slug);
  console.log(`Initialized database for tenant "${t.slug}" (${t.name})`);

  if (Array.isArray(t.categories) && t.categories.length) {
    const stmt = upsertCategory(db);
    const txn = db.transaction((rows) => {
      for (const c of rows) stmt.run({ slug: c.slug, name: c.name, sort_order: c.sort_order ?? 0 });
    });
    txn(t.categories);
    console.log(`  seeded ${t.categories.length} categories`);
  }
}

console.log(`Done. ${cfg.tenants.length} tenant database(s) ready.`);
