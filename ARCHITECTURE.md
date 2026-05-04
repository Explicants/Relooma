# Architecture

## Stack

All free and open source. Chosen to minimize moving parts so a single developer can ship and a small team can maintain.

| Layer       | Choice                  | Why |
|-------------|-------------------------|-----|
| Runtime     | Node.js (LTS)           | Matches sibling [accounting/](../accounting/) project; ubiquitous. |
| Web         | Express 4               | Minimal, well-known, no surprises. |
| DB          | SQLite via `better-sqlite3` | Single file, zero-config, synchronous API. **One file per tenant** for hard isolation. |
| Templating  | EJS                     | Server-rendered HTML, no build step. |
| CSS         | **Tailwind CSS**        | Utility-first, ~13KB after purge, per-tenant theming via CSS variables. **Has a build step** (justified in RULES.md rule 16). |
| Frontend JS | Vanilla today; **HTMX + Alpine.js** when admin gets more interactive | No SPA, no bundler. HTMX swaps server-rendered fragments for free; Alpine handles small UI state (~14KB each). Both ship via `<script>` tag — still no build step for JS. |
| Cookies     | `cookie-parser`         | Tiny dep for reading signed cookies. |
| CSV parsing | `csv-parse`             | One job, well maintained. |
| Crypto      | Node `crypto` (built-in) | HMAC for cookie signing and magic-link token hashing. No dep. |

**Build step is limited to CSS.** `npm run build:css` compiles `src/styles/app.css` → `public/style.css`. `prestart` runs it automatically. While iterating on styles, keep `npm run watch:css` in another terminal. Editing `.js` or `.ejs` is still no-build — refresh and go.

### Tailwind setup

- [tailwind.config.js](tailwind.config.js) defines content paths (`views/**/*.ejs`, `src/routes/**/*.js`) and theme tokens (`brand-50` … `brand-700`) wired to CSS variables.
- [src/styles/app.css](src/styles/app.css) holds the `@tailwind` directives + a small `@layer components` for repeated patterns (`.btn`, `.input`, `.pill`, `.card`, `.wrap`).
- Default `--brand-*` CSS variables live on `:root` in `app.css`.

The built `public/style.css` is committed — that way `npm install && npm start` works without anyone needing to know about Tailwind. If you only edit `.ejs` or `.js`, no rebuild is needed.

### Per-tenant theming (scales to 100+ tenants)

Each tenant in [config/tenants.json](config/tenants.json) can carry a `theme` block:

```json
"theme": {
  "brand-500": "0 71 160",
  "brand-600": "0 53 122",
  ...
}
```

Values are RGB triples (space-separated, no commas — matches Tailwind's `<alpha-value>` syntax).

[src/tenant.js](src/tenant.js) `generateThemeCss()` reads the block, validates each value against `/^\d{1,3}\s+\d{1,3}\s+\d{1,3}$/` (rejects anything that could be a CSS injection), and produces a tiny `:root{--brand-500:0 71 160;…}` rule. The result is exposed as `res.locals.themeCss` and rendered as `<style>` in the page head.

Why this scales:
- **No build per tenant.** 100 tenants = 100 JSON entries. Same `style.css` for all of them. Theme overrides are ~200 bytes each.
- **No subdomain-aware build pipeline.** The same compiled CSS works because Tailwind utilities reference `rgb(var(--brand-500) / <alpha-value>)`, which the per-request `<style>` overrides.
- **Validated at the boundary** — invalid theme values are silently dropped, can never produce arbitrary CSS.
- **Future power-user override**: add `customCss` field per tenant for a small extra rules block. Validate or sandbox it (CSP allows inline styles via nonce, or a stricter regex) when we get there.

Tenants without a `theme` block fall back to the defaults baked into `app.css`.

## Tenant isolation: how

Three independent layers — defence in depth.

### 1. Storage isolation: one SQLite file per tenant

Each tenant's data lives in `data/<slug>.db`:

```
data/
  visma.db     ← Visma's listings, reservations, admin login tokens
  novo.db      ← Novo Nordisk's data
  dsv.db       ← DSV's data
```

[src/db.js](src/db.js) exposes `getDb(tenantSlug)` which opens (and caches) the file for that tenant. The web layer **only ever opens the file for the tenant that matches the incoming request**. A request for Novo never touches `visma.db`. This makes cross-tenant access impossible at the storage layer — not just at the query layer.

The schema in [src/schema.sql](src/schema.sql) has **no `tenant_id` columns** because the file itself is the tenant boundary. Less code, less to get wrong.

### 2. URL isolation: per-tenant subdomain

Each tenant has its own subdomain: `visma.relooma.app`, `novo.relooma.app`, `dsv.relooma.app`. Browser cookies are scoped per origin, so a session for Visma's admin literally cannot be sent to Novo's subdomain.

The apex domain (`relooma.app` / `localhost`) is a **marketing page only**. It does not list tenants. There is no global directory. A random visitor cannot discover that Visma uses Relooma.

Tenant resolution lives in [src/tenant.js](src/tenant.js):

1. Try to match `req.hostname` against `tenants.json` `hosts` array → set `req.tenant`, `req.db`, `req.tenantBase = ''`.
2. Otherwise (path mode, dev-only) match `req.params.tenantSlug` → set `req.tenantBase = '/v/<slug>'`.
3. Otherwise, generic 404.

`req.tenantBase` is the prefix used to build URLs and redirects so the same routes work in either mode.

### 3. Action gating: email domain + admin allowlist

Even if someone knows a tenant's URL, they cannot act:

- **Reservations** require an email whose domain is in the tenant's `emailDomains` allowlist (e.g. `@visma.com`). [src/routes/public.js](src/routes/public.js).
- **Admin login** requires the email to be in the tenant's `admins` allowlist. We deliberately render the same "if you're on the list, we sent it" page either way to prevent enumeration. [src/routes/admin.js](src/routes/admin.js).

## Tenant configuration

[config/tenants.json](config/tenants.json) is the single source of truth for which tenants exist. Per tenant:

- `slug` — the database filename and dev path-mode segment
- `name` — display name
- `currency` — ISO code (DKK)
- `hosts` — list of hostnames that map to this tenant (`visma.lvh.me`, `visma.relooma.app`, …)
- `emailDomains` — allowed reserver email domains
- `admins` — list of email addresses that can sign in as admin

Loaded once and cached by [src/tenants.js](src/tenants.js). Restart the server after editing.

## Magic-link admin auth

No passwords. [src/auth.js](src/auth.js) handles two things:

**Login tokens** — stored hashed in each tenant's `admin_login_tokens` table. The hash is HMAC-SHA256 with the `RELOOMA_SECRET` env var, so a leaked DB doesn't yield valid login tokens. One-time use: `used_at` is set on consumption. 15-minute expiry.

**Sessions** — a single signed cookie `relooma_admin` carrying `{tenantSlug, email, exp}` HMAC-signed with the same secret. No server-side session store. `requireAdmin` middleware checks the signature, the tenant slug match, and that the email is still on the tenant's admins allowlist.

Email "sending" is currently `console.log` in [src/mailer.js](src/mailer.js) — swap for nodemailer + per-tenant SMTP later.

## Project layout

```
relooma/
├── README.md / BUSINESS.md / ARCHITECTURE.md / RULES.md
├── package.json
├── server.js                  ← Express app entry; hostname + path routing
├── config/
│   └── tenants.json           ← single source of truth for who exists
├── src/
│   ├── db.js                  ← getDb(slug) factory + status enums
│   ├── schema.sql             ← per-tenant schema (no tenant_id columns)
│   ├── init-db.js             ← creates one DB per tenant
│   ├── tenants.js             ← loads & caches tenants.json
│   ├── tenant.js              ← middleware: resolves tenant from host or path
│   ├── auth.js                ← magic-link tokens + signed cookies
│   ├── mailer.js              ← console-log "sender" (swap to SMTP later)
│   ├── money.js               ← format minor units → DKK display string
│   ├── routes/
│   │   ├── index.js           ← combines admin + public sub-routers
│   │   ├── public.js          ← /, /listings/:id, /listings/:id/reserve
│   │   └── admin.js           ← /admin/login, /admin, /admin/listings/:id/status
│   └── importers/
│       └── importVisma.js     ← reads seeds/visma_phones.csv → visma.db
├── views/
│   ├── marketing.ejs          ← apex page (NO tenant list)
│   ├── catalog.ejs / listing.ejs / reserved.ejs / not_found.ejs
│   ├── partials/header.ejs / footer.ejs
│   └── admin/login.ejs / dashboard.ejs
├── public/style.css
├── data/                      ← gitignored; one .db file per tenant
└── seeds/visma_phones.csv
```

## Data model (per tenant DB)

```
categories
  id, slug, name, sort_order, created_at
  UNIQUE INDEX on slug

listings
  id, category_id (FK), brand, model, variant, storage,
  serial_number, imei, battery_health, condition_notes,
  price_minor, includes_charger,
  status, prior_owner, source_row,
  created_at, updated_at
  UNIQUE INDEX on imei (where not null)
  INDEX on category_id

reservations
  id, listing_id, reserver_name, reserver_email,
  message, status, expires_at, created_at

admin_login_tokens
  id, token_hash, email, expires_at, used_at, created_at
```

`source_row` keeps the raw CSV row as JSON so we can re-derive normalized fields without re-importing.

### Categories (taxonomy)

Categories are **per-tenant** content, not config: a `categories` table lives in each tenant DB. Tenants control their own taxonomy.

**Seeding model:** `config/tenants.json` carries a `categories` array per tenant. On `init-db`, those rows are inserted with `INSERT … ON CONFLICT(slug) DO NOTHING` — idempotent. After first seed, the DB is the source of truth: re-running `init-db` is safe (no overwriting renames), and an admin UI (later) can mutate the table directly.

**Listings → categories:** `listings.category_id` is a nullable foreign key. The catalog query LEFT JOINs categories so untagged items still render. The catalog accepts `?category=<slug>` to filter; the menu and breadcrumb use the same slug. Hierarchy is flat for now (no `parent_id`); we'll add it when a tenant actually needs nested categories.

**Categories vs. stands:** these are different concepts. A *category* is taxonomy (Phones / Furniture). A *stand* (Phase 2b in BUSINESS.md) is an ownership unit with its own manager, sales, and access scope. A stand may map to one or more categories — but stands are not yet implemented.

## Money

DKK only in MVP. Stored as `price_minor` (INTEGER, øre). Display formatting in [src/money.js](src/money.js). Never floats.

## Request flow (subdomain mode)

```
GET https://visma.relooma.app/listings/42
  → server.js subdomain middleware: hostname matches → resolveTenant
  → resolveTenant: req.tenant = visma config, req.db = visma.db handle
  → tenantRoutes → publicRoutes → GET /listings/:id
  → SELECT * FROM listings WHERE id = 42  (visma.db is the only DB even open for this request)
  → render listing.ejs
```

```
POST https://visma.relooma.app/listings/42/reserve  (form: email=foo@gmail.com)
  → email domain "gmail.com" not in tenant.emailDomains
  → 403, render listing.ejs with error
```

```
GET https://novo.relooma.app/admin
  (cookie was set on visma.relooma.app and is NOT sent to novo.relooma.app — different origin)
  → requireAdmin: no cookie → redirect to /admin/login
```

## What to defer (and where it would slot in)

- **Real SMTP for magic links** — swap the body of `sendMagicLink` in [src/mailer.js](src/mailer.js) for `nodemailer` against per-tenant SMTP creds.
- **CSRF tokens** — add a per-session token, embed in forms, verify on POST. Not yet wired.
- **Rate limiting** — `express-rate-limit` on login + reserve POSTs.
- **Audit log** — new `audit_events` table per tenant, written on admin login, status change, reservation. CISOs always ask.
- **Image storage** — listings get an `images` JSON column or sibling `listing_images` table. Files served from `/uploads/...`.
- **CO₂ savings** — per-device-class lookup table; computed on the listing page.
- **Search** — SQLite FTS5 virtual table per tenant DB.
- **Tenant self-onboarding** — admin UI that edits `tenants.json` and runs `initDb`.
- **Postgres migration** — write portable SQL (avoid SQLite-specific syntax). One DB per tenant becomes one schema per tenant.
