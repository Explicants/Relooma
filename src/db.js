const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const DATA_DIR = path.join(__dirname, '..', 'data');
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

const cache = new Map();

function getDb(tenantSlug) {
  if (!tenantSlug || !/^[a-z0-9-]+$/.test(tenantSlug)) {
    throw new Error(`invalid tenant slug: ${tenantSlug}`);
  }
  const cached = cache.get(tenantSlug);
  if (cached) return cached;
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const dbPath = path.join(DATA_DIR, `${tenantSlug}.db`);
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  cache.set(tenantSlug, db);
  return db;
}

function initDb(tenantSlug) {
  const db = getDb(tenantSlug);
  const schema = fs.readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schema);
  return db;
}

const LISTING_STATUSES = Object.freeze(['available', 'reserved', 'sold', 'inspection_needed']);
const RESERVATION_STATUSES = Object.freeze(['active', 'cancelled', 'fulfilled']);

module.exports = {
  getDb,
  initDb,
  LISTING_STATUSES,
  RESERVATION_STATUSES,
  DATA_DIR,
};
