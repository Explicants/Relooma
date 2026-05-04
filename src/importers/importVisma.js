const fs = require('fs');
const path = require('path');
const { parse } = require('csv-parse/sync');
const { getDb } = require('../db');
const { parsePriceToMinor } = require('../money');

const TENANT_SLUG = 'visma';
const CSV_PATH = path.join(__dirname, '..', '..', 'seeds', 'visma_phones.csv');

const db = getDb(TENANT_SLUG);

const phonesCategory = db.prepare("SELECT id FROM categories WHERE slug = 'phones'").get();
if (!phonesCategory) {
  console.error("Tenant DB has no 'phones' category. Run: npm run init-db");
  process.exit(1);
}
const PHONES_CATEGORY_ID = phonesCategory.id;

const upsertByImei = db.prepare(`
  INSERT INTO listings (
    category_id, brand, model, variant, storage, serial_number, imei,
    battery_health, condition_notes, price_minor, includes_charger,
    status, prior_owner, source_row
  ) VALUES (
    @category_id, @brand, @model, @variant, @storage, @serial_number, @imei,
    @battery_health, @condition_notes, @price_minor, @includes_charger,
    @status, @prior_owner, @source_row
  )
  ON CONFLICT(imei) WHERE imei IS NOT NULL DO UPDATE SET
    category_id = excluded.category_id,
    brand = excluded.brand,
    model = excluded.model,
    variant = excluded.variant,
    storage = excluded.storage,
    serial_number = excluded.serial_number,
    battery_health = excluded.battery_health,
    condition_notes = excluded.condition_notes,
    price_minor = excluded.price_minor,
    includes_charger = excluded.includes_charger,
    prior_owner = excluded.prior_owner,
    source_row = excluded.source_row,
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
`);

const insertWithoutImei = db.prepare(`
  INSERT INTO listings (
    category_id, brand, model, variant, storage, serial_number, imei,
    battery_health, condition_notes, price_minor, includes_charger,
    status, prior_owner, source_row
  ) VALUES (
    @category_id, @brand, @model, @variant, @storage, @serial_number, @imei,
    @battery_health, @condition_notes, @price_minor, @includes_charger,
    @status, @prior_owner, @source_row
  )
`);

function normalizeBrand(name) {
  const n = (name || '').trim().toLowerCase();
  if (n.startsWith('iphone')) return 'Apple';
  if (n.startsWith('samsung')) return 'Samsung';
  if (n.startsWith('sony')) return 'Sony';
  if (!n) return 'Unknown';
  return name.trim();
}

function buildModel(rawName, rawModel) {
  const name = (rawName || '').trim();
  const model = (rawModel || '').trim();
  const brand = normalizeBrand(name);
  if (brand === 'Apple') return `iPhone ${model}`.trim();
  if (brand === 'Samsung') {
    const sub = name.replace(/^samsung\s*/i, '').trim();
    return `${sub} ${model}`.replace(/\s+/g, ' ').trim();
  }
  if (brand === 'Sony') {
    const sub = name.replace(/^sony\s*/i, '').trim();
    return `${sub} ${model}`.replace(/\s+/g, ' ').trim();
  }
  return `${name} ${model}`.replace(/\s+/g, ' ').trim();
}

function statusFromBattery(battery) {
  const b = (battery || '').toLowerCase();
  if (b.includes('inspection')) return 'inspection_needed';
  return 'available';
}

function emptyToNull(s) {
  const t = (s ?? '').trim();
  return t.length ? t : null;
}

function importRow(row) {
  const rawName = row.NAVN;
  const rawModel = row.MODEL;
  const brand = normalizeBrand(rawName);
  const model = buildModel(rawName, rawModel);
  const priceMinor = parsePriceToMinor(row.Priser);
  if (priceMinor == null) return { skipped: true, reason: 'no price' };

  const charger = (row.Lader || '').toLowerCase();
  const includesCharger = charger.includes('without') ? 0 : (charger.length ? 1 : 0);

  const params = {
    category_id: PHONES_CATEGORY_ID,
    brand,
    model,
    variant: emptyToNull(row['Størlse']),
    storage: (emptyToNull(row.Hukomelse) || '').toUpperCase().replace(/^(\d+)$/, '$1GB') || null,
    serial_number: emptyToNull(row.SN),
    imei: emptyToNull(row.IMEI),
    battery_health: emptyToNull(row.Batteri),
    condition_notes: emptyToNull(row['Fejl & mangler']),
    price_minor: priceMinor,
    includes_charger: includesCharger,
    status: statusFromBattery(row.Batteri),
    prior_owner: emptyToNull(row['Købt af']),
    source_row: JSON.stringify(row),
  };

  if (params.imei) upsertByImei.run(params);
  else insertWithoutImei.run(params);
  return { skipped: false };
}

function main() {
  const raw = fs.readFileSync(CSV_PATH, 'utf8');
  const rows = parse(raw, { columns: true, skip_empty_lines: true, bom: true, trim: true });
  let imported = 0;
  let skipped = 0;
  const txn = db.transaction((items) => {
    for (const row of items) {
      const r = importRow(row);
      if (r.skipped) skipped += 1;
      else imported += 1;
    }
  });
  txn(rows);
  console.log(`Imported ${imported} listings into "${TENANT_SLUG}" (skipped ${skipped}).`);
}

main();
