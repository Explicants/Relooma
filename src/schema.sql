CREATE TABLE IF NOT EXISTS categories (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  slug        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_categories_sort ON categories(sort_order, name);

CREATE TABLE IF NOT EXISTS listings (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id      INTEGER REFERENCES categories(id),
  brand            TEXT NOT NULL,
  model            TEXT NOT NULL,
  variant          TEXT,
  storage          TEXT,
  serial_number    TEXT,
  imei             TEXT,
  battery_health   TEXT,
  condition_notes  TEXT,
  price_minor      INTEGER NOT NULL,
  includes_charger INTEGER NOT NULL DEFAULT 0,
  status           TEXT NOT NULL DEFAULT 'available',
  prior_owner      TEXT,
  source_row       TEXT,
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_listings_status ON listings(status);
CREATE INDEX IF NOT EXISTS idx_listings_category ON listings(category_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_listings_imei ON listings(imei) WHERE imei IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_listings_serial ON listings(serial_number);

CREATE TABLE IF NOT EXISTS reservations (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  listing_id      INTEGER NOT NULL REFERENCES listings(id),
  reserver_name   TEXT NOT NULL,
  reserver_email  TEXT NOT NULL,
  message         TEXT,
  status          TEXT NOT NULL DEFAULT 'active',
  expires_at      TEXT NOT NULL,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_reservations_listing ON reservations(listing_id);

CREATE TABLE IF NOT EXISTS admin_login_tokens (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash      TEXT NOT NULL UNIQUE,
  email           TEXT NOT NULL,
  expires_at      TEXT NOT NULL,
  used_at         TEXT,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_login_tokens_email ON admin_login_tokens(email);
