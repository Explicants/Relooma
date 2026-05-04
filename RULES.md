# Rules

Rules to follow as the codebase grows. If you find yourself wanting to break one, push back on yourself first — most of these exist because the alternative is harder to undo.

## Tenant isolation (the contract)

Tenant isolation is a hard product promise (see [BUSINESS.md](BUSINESS.md)). Visma, Novo, and DSV must never see each other's data, prices, customers, or even existence. These rules enforce that.

1. **One SQLite file per tenant.** No `tenants` table, no `tenant_id` columns. The file is the boundary.
2. **Every DB access goes through `req.db`** — set by the tenant middleware. Never import a tenant's DB directly into routes (would bypass the boundary).
3. **`req.tenant` is the only source of truth** for who the request belongs to. Never read tenant identity from query params, form fields, or referer headers.
4. **404, not 403, when something doesn't belong to this tenant** — but with file-per-tenant this is mostly automatic, since the row doesn't exist in *this* file.
5. **The apex domain reveals nothing.** No tenant list, no count, no statistics. The apex page is marketing only.
6. **Cross-tenant aggregations require explicit opt-in** in [BUSINESS.md](BUSINESS.md). No "top sellers across all customers" feature without that.
7. **Admin sessions are tenant-scoped.** The signed cookie carries `tenantSlug`; `requireAdmin` rejects mismatches.
8. **Reservations are gated by `emailDomains`.** Even on a known URL, only employees can act.
9. **Admin login is gated by the per-tenant `admins` allowlist** plus single-use, expiring magic links. No password reuse, no SSO yet.

## Data hygiene

10. **Money is integer minor units** (øre, cents). Never floats, never strings like `"800.-KR"` stored as price.
11. **Timestamps are ISO 8601 strings (UTC).** SQLite has no native datetime; pick text and stick with it.
12. **Status fields are validated against an exported `STATUSES` constant** in app code. Don't sprinkle string literals.
13. **Soft-delete by status, never `DELETE FROM listings`.** History matters for audit and the sustainability story.
14. **Importers are idempotent.** Re-running `npm run import:visma` should not duplicate rows. Use IMEI / serial as the natural key when present.
15. **Keep the raw import row in `source_row` JSON.** Lets us re-normalize without re-importing if parsing logic changes.

## Stack discipline

16. **Build steps are limited to CSS/JS production assets**, not to the dev iteration loop. Specifically: Tailwind compiles `src/styles/app.css` → `public/style.css` (justified: per-tenant theming, ~10KB output instead of ~200KB, industry-standard tooling). EJS, route, and DB code stays buildless — edit a `.js`/`.ejs` and refresh. No bundler for application JS unless we add HTMX/Alpine in a way that genuinely needs one.
17. **No new runtime dependency without a clear reason.** Each `package.json` line is something to keep maintained. Prefer the standard library.
18. **Server-rendered HTML is the default.** Add JS only where it's needed. No SPA in MVP.
19. **SQLite today, Postgres-ready SQL.** Avoid SQLite-specific syntax that would block a migration (e.g. `WITHOUT ROWID`, `INSERT OR REPLACE` — use `ON CONFLICT` instead).

## Code style

20. **No comments unless the *why* is non-obvious.** Code already shows the *what*.
21. **No defensive validation against impossible states.** Validate at the boundary (incoming HTTP, CSV parse) and trust internal callers.
22. **Don't introduce abstractions for hypothetical future requirements.** Three duplicated lines beat a premature helper.
23. **Don't add backwards-compat shims** (`oldFunc = newFunc` re-exports, `// removed: ...` comments). Delete and move on.

## Security

24. **Parameterize all SQL.** Never string-interpolate user input into a query, even "internal" admin queries.
25. **Escape EJS output by default** (`<%= %>`, not `<%- %>`). Only use unescaped output for trusted HTML you generated yourself.
26. **No secrets in the repo.** `RELOOMA_SECRET` and any future SMTP / payment keys come from environment variables.
27. **Cookies are `httpOnly`, `sameSite=lax`, and `secure` in production.** Already set in `auth.js`. Don't add a non-secure cookie path.
28. **`<meta name="robots" content="noindex,nofollow">`** on every page. Tenant catalogs must never appear in search results.
29. **Generic responses on auth-related actions.** Login form returns the same "if you're an admin we sent it" page for known and unknown emails — to prevent enumeration.
30. **Don't leak existence across tenants.** Generic 404 on unknown hostnames; never "did you mean visma?".

## Process

31. **Update [BUSINESS.md](BUSINESS.md) when scope changes.** It's the authoritative product spec.
32. **Update [ARCHITECTURE.md](ARCHITECTURE.md) when stack or data model changes.** Drift here is how systems become incomprehensible.
33. **Don't add a feature without checking it's in MVP scope** in BUSINESS.md. If it isn't, propose the scope change first.
