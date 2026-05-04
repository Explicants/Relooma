# Business

## Mission

Extend the lifespan of things people and companies already own. Every laptop, phone, monitor, chair, desk, server, or oddity that finds a second owner is one less item manufactured and one less item thrown out.

The idea is simple: stuff already exists, somebody no longer needs it, somebody else would happily pay a fair price for it. We just make that exchange easy — at scale, in a setup the seller can trust.

## Two kinds of shop: private and public

Relooma powers two shop modes. Each tenant picks one when they're onboarded.

### Private shop — closed to a defined audience

Used by **companies that resell internally to their own employees** — Visma, Novo Nordisk, DSV.

- Visible only to people on the company's email-domain allowlist.
- The apex domain (`relooma.app`) does not name the tenant; outsiders cannot discover that the shop exists.
- Listings are not indexed by search engines (`noindex`).
- Payment is typically offline (cash or payroll deduction at pickup).

### Public shop — open marketplace under the tenant's brand

Used by **second-hand marketplaces operating in public**, e.g. **lelop.dk** (Danish flea-market style site). The tenant runs a public storefront under their own brand on their own domain (typically a domain they own, with Relooma powering the back end).

- Catalog is browsable without login.
- The tenant's domain is indexed by search engines (the tenant *wants* to be found).
- Buyers can be anyone — no email-domain gate. Their email is captured at checkout for receipts and pickup contact.
- Payment is typically online at checkout (card / MobilePay), because the buyer and seller may not be in the same room.
- Listings carry **QR / barcode stickers** so buyers can scan an item at a physical stand and complete the purchase on their phone.

The two modes share the same platform: same data model, same admin tooling, same isolation guarantees between tenants. They differ in **visibility** and **payment defaults**, both per-tenant flags.

## Categories and stands

Two distinct concepts. Both per-tenant.

**Category** (taxonomy) — *implemented in Phase 1.5*. A category is how listings are organised for *browsing*: Phones, Laptops, Monitors, Furniture. Every listing belongs to one category. Each tenant has its own category list. Categories drive the top-of-page menu, the breadcrumb, and the catalog filter. They have no permission model — every admin sees every category.

**Stand** (ownership / management unit) — *Phase 2, not yet implemented*. A stand is the unit of upload, ownership, and sometimes physical location. One or more **stand managers** own a stand and are responsible for everything in it.

- At **Visma**, stands are operational buckets: "Electronics" managed by Alice, "Furniture" managed by Bob, "IT decommission" managed by Carol. They likely think of these as **boxes** ("Electronics Box, Furniture Box").
- At **lelop**, stands are *physical seller booths* at a flea market. Stand #27 is rented by a seller, who fills it with their own items. Buyers might walk to a specific stand at the market — and the unified online catalog tells them which stand to walk to.

### Stand naming is per-tenant

Every tenant uses the same primitive (a `stand` row in their DB), but the **display label** in the UI is configurable: Visma's UI says "Box", lelop's says "Stand", a third customer might say "Section". One concept in code, native vocabulary in the UI. Set in `config/tenants.json` as e.g. `"standLabel": "Box"`.

### Stand vs. category

These are orthogonal:

- A stand can span categories: Visma's "IT decommission" stand lists Phones, Laptops, and Monitors.
- A category can be served by many stands: lelop has 30 stands all listing Furniture.

Every listing references both `category_id` (taxonomy) and `stand_id` (ownership) when stands land.

### Stand publish state

A stand has a state: **`draft`** while the manager is still uploading and photographing items, **`published`** when ready to go live. Listings in a draft stand do not appear in the unified catalog. Flipping to `published` is the manager's "ship it" moment.

### Many-to-many: users and stands

A user can manage multiple stands ("Alice runs Electronics Box and Accessories Box"). A stand can have multiple managers ("Stand 27 at lelop is run by a seller and their assistant"). The `stand_managers` table is a join table.

## Stand managers (Phase 2)

The day-to-day workflow for a stand manager:

1. Open their stand from `/admin/stands/<id>`.
2. Create listings — one per item. Add photos, condition notes, price, category.
3. Each listing gets a permanent URL and a printable QR/barcode sticker.
4. Manager prints stickers, attaches them to the physical items at their stand.
5. Manager flips the stand to **`published`**.
6. Listings appear in the unified catalog. Each listing card shows which stand it came from ("Stand 27" / "Electronics Box").
7. Buyer reserves or pays. Stand manager sees the result on their dashboard.

Permission scope:

- A stand manager can **CRUD listings on their stand** only.
- Sees **their stand's reservations and sales** — only their stand's.
- Cannot see other stands' listings, customers, or sales by default (a tenant admin can grant cross-stand visibility for an "Electronics" admin who oversees three sub-stands).

A tenant admin sees and can manage everything across all stands in their tenant.

## Roles

Within a tenant:

| Role           | Can do                                                                           |
|----------------|----------------------------------------------------------------------------------|
| Tenant admin   | Everything in this tenant: stands, listings, all reservations, all reports.       |
| Stand manager  | CRUD on their stand's listings; see their stand's reservations and sales.        |
| Buyer          | Browse, reserve, pay. (In private shops, also gated by email domain.)             |

Across tenants: there is **no global role**. A user signed in for Visma cannot act on Novo. A stand manager at lelop.dk cannot see anything at Visma.

## Reserve vs sell flows

Every listing supports two checkout flows. The flow is **per-listing**, not per-shop, with a sensible default per shop mode:

| Flow | What happens | Default for |
|---|---|---|
| **Reserve** | Buyer clicks Reserve, fills in name + email + optional message, no money moves. The listing flips to `reserved`. The stand manager / admin contacts the buyer, confirms availability and pickup, and payment happens **outside Relooma** (cash, payroll deduction, agreed transfer). Admin marks `sold` after payment is received. | Private shops |
| **Sell** | Buyer pays at checkout via Stripe / MobilePay. Status flips to `sold` only after the payment provider confirms. Buyer gets a digital receipt to show the stand manager. | Public shops |

Why both? Even on a public shop, some listings should be reserve-only (a €15 000 piece of furniture, a server you want to inspect first). Even on a private shop, some listings might be sell-online (small items, internal payroll integration). Override per listing.

### QR / barcode stickers (every listing)

Every listing — regardless of flow — has a stable URL. The platform generates a printable QR / barcode sticker per listing that encodes that URL.

The flow at a physical stand (lelop case):

1. Stand manager prints stickers when creating listings.
2. Stickers go on the physical items.
3. Buyer at the stand scans → lands on the listing page.
4. Buyer reserves or pays (depending on the listing's flow).
5. Stand manager sees the result on their dashboard. Sticker = receipt confirmation when buyer takes the item.

For **private shops**, stickers are still useful for pickup tracking ("scan the IMEI sticker, mark as collected") even if the actual payment is offline.

Barcodes are an alternate encoding of the same URL — for very small items or when integrating with existing barcode scanners.

## Reporting and dashboards

Two levels.

### Stand-level (visible to stand managers)

- Active listings on this stand and their status
- Reservations awaiting pickup or payment
- Sold items in this stand, by week / month / all time
- Revenue (gross) for this stand
- Average days from listing → sold

### Shop-level (visible to tenant admins only)

- All of the above, aggregated per stand and across the shop
- Top stands by revenue, top stands by velocity
- CO₂ savings (rough estimate, by category)
- For public shops: payment-provider reconciliation (gross / fees / net per period)
- For private shops: number of unique reservers, repeat buyers

Reports are read-only views in MVP. Export to CSV in a later phase.

## Tenant isolation: a hard product promise

Different tenants must never see each other's data — regardless of mode.

- **Storage**: each tenant has its own SQLite database file (`data/<slug>.db`). The web layer only opens the file for the tenant matching the incoming request. Cross-tenant access is impossible at the storage layer, not just the query layer.
- **URL**: each tenant lives on its own host (`visma.relooma.app` for private; `lelop.dk` or similar for public). Browser cookies are scoped per origin.
- **Roles**: stand managers can only act on their stand. Admins can only act on their tenant.

The two modes differ only in **public-facing visibility**:

| Aspect                              | Private shop                          | Public shop                                  |
|-------------------------------------|---------------------------------------|----------------------------------------------|
| Tenant's identity public?           | No — apex never names them            | Yes — they want to be found                  |
| Catalog visible without login?      | No — email-domain gate at reserve     | Yes — public browsing; gate is at payment    |
| Search-engine indexing?             | No — `noindex` on every page          | Yes — `index, follow` on the tenant's domain |
| Listed on relooma.app marketing?    | No                                    | Optional, with tenant consent                |

Cross-tenant data isolation is **always** in force. A stand manager at lelop never sees Visma data, and vice versa.

## Why each kind of user uses Relooma

### Why private-shop tenants (Visma, Novo, DSV) use this
1. **Value stays inside the company** — items would otherwise go to a wholesaler for pennies, or to landfill.
2. **Less waste, real numbers** — every reused item avoids the manufacturing footprint of a new one. A line in the ESG report.
3. **Frees up storage** — old phones in IT closets, spare chairs in Facilities rooms. Cleared.
4. **Trust** — employees buy from their own employer, not a stranger on Marketplace.

### Why public-shop tenants (lelop.dk) use this
1. **Browse before you walk.** A flea market with 100 stands is unscannable on foot. Buyers pre-shop the unified online catalog, identify the 5 items they want, and walk straight to those stands. Stands they didn't visit still get exposure they otherwise wouldn't.
2. **Turn-key second-hand storefront** — they don't build a webshop, payment integration, or admin tooling.
3. **Multi-seller out of the box** — each stand is a seller; stand managers self-serve uploads, photos, prices, and stickers.
4. **Physical-to-digital bridge** — QR stickers tie each item at each stand to its online listing. Scan, see, buy.
5. **Per-stand accounting** — each seller sees their own listings, reservations, and sales without a custom report.

### Why buyers (employees, public visitors) use this
1. **Fair prices** — items priced to move, not to maximize margin.
2. **Known history** — condition notes, prior owner where relevant.
3. **Convenience** — pick it up from the office or stand; scan a QR, pay, done.
4. **Buy for family or yourself** — no employer-mandated reason needed.

### Why stand managers use this
1. **Own their inventory** — list, edit, mark sold, all without involving a central admin.
2. **See their numbers** — a real dashboard for their items.
3. **No infrastructure** — no spreadsheets, no payment plumbing, no separate accounting.

## Sustainability framing

Every reused item avoids the manufacturing footprint of a new one. We will surface a per-listing CO₂-saved estimate (rough, by category — laptop / phone / monitor / furniture) so it shows up at point of purchase and rolls up in admin reports. Designed-in from the data model; not yet implemented.

## Phased scope

The shipped system implements **Phase 1 only**. Everything past that is on the roadmap.

### Phase 1 — Private internal shop (✅ shipped)

- Three private tenants (Visma, Novo Nordisk, DSV); Visma seeded from CSV
- File-per-tenant SQLite isolation
- Subdomain-per-tenant routing + `/v/:slug` dev fallback
- Apex marketing page that does **not** list tenants
- Per-tenant catalog: browse, filter, listing detail
- Reservation flow with **email-domain gating**
- Magic-link admin login (single admin role per tenant)
- Admin view: all listings, change status
- Per-tenant Tailwind theming (brand colors via CSS variables)

### Phase 1.5 — Categories, navigation, and breadcrumb (✅ shipped)

- Per-tenant `categories` table seeded from `config/tenants.json`
- `listings.category_id` foreign key
- Top-of-page category menu (All / Phones / Laptops / Furniture / …)
- Breadcrumb on listing, filtered catalog, and admin pages
- 4-column grid on desktop (responsive: 2 / 3 / 4)

### Phase 2 — Stands

- `stands` table with `name`, `slug`, `state` (`draft` / `published`), per-tenant
- `stand_managers` join table (many-to-many: users ↔ stands)
- `listings.stand_id` foreign key; catalog filters listings to stands in `published` state
- Per-tenant `standLabel` config ("Box" / "Stand" / "Section") — UI display label
- Stand-manager dashboard: their listings, their reservations, their stand's status
- Cross-stand visibility flag (per tenant) for senior stand managers
- Catalog cards show stand attribution per listing

### Phase 3 — Photos + public-shop mode

- Image upload per listing — **mandatory in practice for public shops**
- File storage on local disk for MVP, S3-compatible bucket as a later swap
- `visibility: "private" | "public"` flag on each tenant
- Public-mode catalog browsable without login (no email-domain gate)
- `index, follow` on public-tenant domains; `noindex` everywhere else
- Buyer accounts (light — email + name on first reserve / purchase)
- Optional listing on apex marketing page for public tenants

### Phase 4 — Payments + QR / barcode

- Stripe and MobilePay; pluggable per tenant
- Per-listing **reserve** vs **sell** flow (with shop-mode default + per-listing override)
- Online checkout for `sell` flow; status flips on payment-provider confirmation
- Per-listing QR / barcode generation; printable PDF sheets for stand managers
- Receipt page after successful payment
- Payment reconciliation in admin reports

### Phase 5+ — Later

- Real SMTP for magic links
- Image uploads
- CO₂ savings calculator
- Search (SQLite FTS5)
- Tenant self-onboarding UI
- Postgres migration if a tenant outgrows SQLite
- Mobile app for stand managers (scan, list, sell)

## Business rules

1. A listing exists in exactly one tenant's database. Cross-tenant access is impossible by construction (separate files).
2. A listing belongs to exactly one stand within its tenant.
3. A listing belongs to exactly one category within its tenant.
4. A stand has a state: `draft` (manager working on it) or `published` (live in the unified catalog). Listings in a `draft` stand do not appear in the public catalog.
5. A user can manage multiple stands; a stand can have multiple managers (`stand_managers` many-to-many).
6. A listing has one of these statuses: `available`, `reserved`, `sold`, `inspection_needed`.
7. Each listing has a **flow**: `reserve` (offline payment) or `sell` (online payment). Default is set by shop mode and overridable per listing.
8. For `reserve` flow: a user reserves with name + email; payment happens offline; an admin or stand manager flips status to `sold` when paid.
9. For `sell` flow: status flips to `sold` only when the payment provider confirms. Until then, the listing is held for the buyer.
10. Once a listing is `reserved`, it cannot be reserved again until the reservation is cancelled or expires.
11. Reservations expire after 7 days if not converted to `sold` (we carry `expires_at`; enforcement is later).
12. Prices are stored in **minor units** (øre for DKK) as integers. Never floats.
13. We never delete a listing — sold ones stay in the database for history. Use a `status` change.
14. Admin actions are tenant-scoped; no global admin.
15. Stand managers' actions are stand-scoped; they cannot see or act on other stands unless the tenant has granted cross-stand visibility.
16. **Private shops:** the reserver email must match a domain in the tenant's `emailDomains` allowlist. The recipient of the item need not be the reserver (e.g. an employee buying for family).
17. **Public shops:** reservation/checkout is open to anyone; the email is captured for receipts and pickup contact, not as a gate.
18. Admin login is by magic link to an email in the tenant's `admins` allowlist. Admins can only sign in to their own tenant.
19. Stand-manager login uses the same magic-link mechanism; the email is on the `stand_managers` table for that stand.
20. The apex domain never reveals **private** tenant identities. Public tenants may opt in to apex listing.
21. Search engines must not index private-tenant pages (`noindex` header). Public tenants opt in to indexing on their own domain.
22. QR / barcode sticker URLs always go to the canonical listing detail page on the tenant's host. They never reveal the tenant slug if the tenant is private.
23. Every listing card in the catalog shows its **stand attribution** ("Stand 27" / "Electronics Box") so buyers know where to walk.

## Pricing model (for Relooma itself)

Two distinct economics, mirroring the two shop modes. Numbers TBD; structure below.

### Private-shop tenants (Visma, Novo, DSV)

Relooma is the customer's tool — their employees don't pay Relooma directly.

- **Flat subscription**, sized by either employee count, stand count, or listing volume.
- No commission on internal transactions (private payment is offline anyway).
- Optional add-ons: branding customisation, SSO, audit-log export.

### Public-shop tenants (lelop.dk)

Relooma charges *the public-shop tenant*. The tenant in turn charges its own end users (stand renters, buyers) by whatever model they choose. Two layers of fee from us to the tenant:

1. **Per-published-stand fee** — small monthly or per-event amount for every stand currently `published`. Encourages tenants to clean up unpublished/draft stands.
2. **Commission on online sales** — a fixed percentage when a sale clears via Stripe / MobilePay. Tenant takes the remainder and settles with stand renters per their own contract.

We don't insert ourselves between the tenant and the stand renter. The tenant owns the seller relationship; Relooma is the platform.

### Specific numbers

Decide once we have a real second customer in each mode and have run the unit economics.
