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

These are two related-but-distinct concepts.

**Category** (taxonomy) — *implemented in Phase 1.5*. A category is how listings are organised for *browsing*: Phones, Laptops, Monitors, Furniture, etc. Every listing belongs to one category. Each tenant has its own categories (Visma's "Lab equipment" doesn't make sense for DSV; DSV has "Warehouse equipment" instead). Categories drive the top-of-page menu, the breadcrumb, and the catalog filter. They have no permission model — every admin sees every category.

**Stand** (ownership) — *Phase 2b, not yet implemented*. A stand is who *owns and operates* a sub-area of the shop, with its own manager, listings, sales, and visibility scope. For Visma, "Stand A" might be the Electronics team's listings, run by user A; "Stand B" is the Furniture team's, run by user B. For lelop, each stand is a seller's booth.

A stand is *not* the same as a category. A stand can span categories (Visma's "IT decommission" stand might list both Phones and Laptops), and a category can be served by multiple stands (lelop has many sellers all listing furniture). When stands land, every listing will reference both `category_id` (taxonomy) and `stand_id` (ownership).

For now, only categories exist.

## Stand managers (Phase 2b)

A shop is divided into **stands**. Each stand has one or more managers who run it.

- **Visma (private)** stands are *operational categories*: "Electronics" managed by user A, "Furniture" managed by user B, "IT decommission" managed by user C. Same company, different teams, different owners.
- **lelop.dk (public)** stands are *seller booths*: each registered seller has their own stand and lists their own items. A stand corresponds 1:1 to a seller.

A stand manager:

- Can create, edit, and change the status of listings on **their stand only**.
- Sees their stand's reservations and sales — and only their stand's.
- Cannot see other stands' listings, customers, or sales (configurable per tenant: a tenant admin can grant cross-stand visibility for, say, an "Electronics" admin who oversees three sub-stands).

A tenant admin sees and can manage everything across all stands in their tenant.

## Roles

Within a tenant:

| Role           | Can do                                                                           |
|----------------|----------------------------------------------------------------------------------|
| Tenant admin   | Everything in this tenant: stands, listings, all reservations, all reports.       |
| Stand manager  | CRUD on their stand's listings; see their stand's reservations and sales.        |
| Buyer          | Browse, reserve, pay. (In private shops, also gated by email domain.)             |

Across tenants: there is **no global role**. A user signed in for Visma cannot act on Novo. A stand manager at lelop.dk cannot see anything at Visma.

## Payments and QR codes

### Payments

- **Private shops** default to offline payment (cash, payroll deduction, internal transfer). Status moves `available → reserved → sold`, with the actual cash changing hands outside Relooma. The admin marks `sold` once payment is received.
- **Public shops** default to online payment. The buyer pays at the moment they reserve; the listing flips to `sold` only after the payment provider confirms. Stripe and MobilePay are the first two providers we'll integrate.

Each tenant can override the default for an individual listing if needed (e.g. a public shop can offer "pay at pickup" on a heavy item).

### QR codes

Every listing has a stable URL (`https://lelop.dk/listings/<id>` or `https://visma.relooma.app/listings/<id>`). For **public shops with physical stands**, Relooma generates a printable QR sticker for each listing that encodes that URL.

The flow:

1. Stand manager prints a QR sticker for each item.
2. Buyer at the stand scans the sticker with their phone.
3. They land on the listing detail page, see the price and condition, and pay online.
4. Listing status flips to `sold`. Stand manager sees it on their dashboard.
5. Buyer shows the digital receipt to the stand manager and walks off with the item.

Barcodes are an alternative encoding for the same URL when QR isn't ideal (very small items, integration with existing barcode scanners). The data is the same.

For **private shops**, the QR is still useful — print one per listing for pickup tracking — but online payment is optional.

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
1. **Turn-key second-hand storefront** — they don't build a webshop, payment integration, or admin tooling.
2. **Multi-seller out of the box** — each stand is a seller; managers manage themselves.
3. **Physical-to-digital bridge** — QR stickers tie real-world stands to online checkout.
4. **Per-stand accounting** — sellers see their own numbers without needing a custom report.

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

### Phase 2 — Stands and stand managers

- Add `stand` concept with managers scoped to a stand
- Tenant admins create stands; stand managers manage their listings
- Per-stand dashboards and reports (numbers visible to the manager)
- Listings carry a `stand_id`; admin views can filter by stand
- Cross-stand visibility flag (per tenant) for senior stand managers

### Phase 3 — Public-shop mode

- `visibility: "private" | "public"` flag on each tenant
- Public-mode catalog browsable without login
- `index, follow` on public-tenant domains; `noindex` everywhere else
- Buyer accounts (light — email + name on first purchase)
- Optional listing on the apex marketing page for public tenants

### Phase 4 — Payments and QR

- Stripe and MobilePay integration; pluggable per tenant
- Online checkout for public shops (mandatory for `sold`)
- Per-listing QR sticker generation (printable PDFs / sheets)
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
3. A listing has one of these statuses: `available`, `reserved`, `sold`, `inspection_needed`.
4. Once a listing is `reserved`, it cannot be reserved again until the reservation is cancelled or expires.
5. Reservations expire after 7 days if not converted to `sold` (we don't enforce this in MVP, but the model carries `expires_at`).
6. For public shops, `sold` requires confirmed payment from the provider. For private shops, an admin or stand manager flips it manually.
7. Prices are stored in **minor units** (øre for DKK) as integers. Never floats.
8. We never delete a listing — sold ones stay in the database for history. Use a `status` change.
9. Admin actions are tenant-scoped; no global admin.
10. Stand managers' actions are stand-scoped; they cannot see or act on other stands unless the tenant has explicitly granted cross-stand visibility.
11. **Private shops:** the reserver email must match a domain in the tenant's `emailDomains` allowlist. The recipient of the item need not be the reserver (e.g. an employee buying for family).
12. **Public shops:** reservation/checkout is open to anyone; the email is captured for receipts and pickup contact, not as a gate.
13. Admin login is by magic link to an email in the tenant's `admins` allowlist. Admins can only sign in to their own tenant.
14. Stand-manager login uses the same magic-link mechanism; the email is in a per-stand `managers` allowlist.
15. The apex domain never reveals **private** tenant identities. Public tenants may opt in to apex listing.
16. Search engines must not index private-tenant pages (`noindex` header). Public tenants opt in to indexing on their own domain.
17. QR sticker URLs always go to the canonical listing detail page on the tenant's host. They never reveal the tenant slug if the tenant is private.

## Pricing model (for Relooma itself)

Not in MVP. When we charge tenants, options under consideration:

- **Private shops** — flat per-month subscription, sized by employee count.
- **Public shops** — percentage of GMV (typical marketplace economics) or per-transaction fee, since they generate online payment volume.

Decide once we have a second customer in each mode.
