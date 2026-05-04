# Relooma

> An internal resale shop for things the company already owns. Phones, laptops, monitors, chairs, desks, servers — anything an employee or department no longer needs, sold to colleagues instead of binned. Cheap for the buyer, less waste for the planet, less storage clutter for IT and Facilities.

## What this is

Relooma is a **multi-tenant** platform: each customer company (Visma, Novo Nordisk, DSV, …) gets its own private shop. Tenants are physically isolated — each has its own SQLite database file, its own subdomain, its own admin login. They cannot see each other's listings, prices, buyers, or even existence from the apex domain.

## Quick start

```bash
npm install
RELOOMA_SECRET=<some-32+-char-random-string> npm run init-db
npm run import:visma   # populate Visma's catalog from seeds/visma_phones.csv
RELOOMA_SECRET=<same-secret> npm start
```

The server prints both URL styles on boot:

**Subdomain mode** (no `/etc/hosts` edit needed; `*.lvh.me` resolves to `127.0.0.1`):
- Visma:        `http://visma.lvh.me:3000`
- Novo Nordisk: `http://novo.lvh.me:3000`
- DSV:          `http://dsv.lvh.me:3000`
- Apex (marketing only, no tenant list): `http://localhost:3000`

**Path-mode fallback** (works on plain `localhost`):
- `http://localhost:3000/v/visma`
- `http://localhost:3000/v/novo`
- `http://localhost:3000/v/dsv`

> Note: subdomain mode is the production model — cookies, CSP, and isolation all assume per-subdomain origins. Path mode is a dev convenience and **not** for production.

## Logging in as admin

1. Visit `http://visma.lvh.me:3000/admin/login` (or `/v/visma/admin/login` in path mode).
2. Enter an email from the tenant's `admins` list in [config/tenants.json](config/tenants.json). Default: `claude-dp@prominic.net`.
3. The "magic link" is logged to the server console (no real email sender wired up yet — see [src/mailer.js](src/mailer.js)).
4. Open the link. You're signed in for 7 days. Cookies are scoped to the subdomain.

## Reserving an item (as an employee)

The reserver email **must** match a domain on the tenant's `emailDomains` allowlist. For Visma: `@visma.com`, `@visma.dk`, `@visma.no`, `@visma.se`, `@visma.fi`. The recipient of the device need not be the reserver — the email is just the employee-verification gate (you can buy for family).

## Read these next

- [BUSINESS.md](BUSINESS.md) — what we're building and why; tenant isolation as a hard product promise
- [ARCHITECTURE.md](ARCHITECTURE.md) — stack, file-per-tenant DB, hostname routing, magic-link auth
- [RULES.md](RULES.md) — development rules to keep us on track
