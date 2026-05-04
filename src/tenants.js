const fs = require('fs');
const path = require('path');

const CONFIG_PATH = path.join(__dirname, '..', 'config', 'tenants.json');

let cached = null;

function load() {
  if (cached) return cached;
  const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
  const json = JSON.parse(raw);
  const tenants = json.tenants;
  const bySlug = new Map();
  const byHost = new Map();
  for (const t of tenants) {
    bySlug.set(t.slug, t);
    for (const h of t.hosts || []) byHost.set(h.toLowerCase(), t);
  }
  cached = { tenants, bySlug, byHost };
  return cached;
}

function reload() {
  cached = null;
  return load();
}

module.exports = { load, reload };
