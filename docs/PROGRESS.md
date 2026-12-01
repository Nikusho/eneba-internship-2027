# Progress

Checkpoint at the end of **day 2 (1 December 2026)**. Deadline: **7 December 2026** (internal target 6 December).
Read this first when resuming. Details live in the linked docs.

## Where we are

| Area | Status |
|---|---|
| Transcript workflow | ✅ Done (`docs/TRANSCRIPTS.md`) |
| Requirements, decisions, architecture | ✅ Done (`docs/REQUIREMENTS.md`, `docs/ARCHITECTURE.md`) |
| Laravel 13 + React/TypeScript scaffold (same origin) | ✅ Done |
| Neon PostgreSQL: development and test branches, `pg_trgm` + `unaccent` | ✅ Done (production branch exists, **untouched**) |
| Test isolation and database safety guard | ✅ Done (`docs/TESTING.md`) |
| Marketplace schema with database-enforced inventory rules | ✅ Done, migrated on development and test |
| Demo seed data (repeatable) | ✅ Done, seeded on development |
| Catalog API: listing, filters, product page, search suggestions | ✅ Done (`docs/API.md`) |
| Visual design requirements | ✅ Done: measured from eneba.com, approved (`docs/DESIGN.md`) |
| Frontend foundation: tokens, Metropolis, app shell, header, navigation, footer | ✅ Done (day 3) |
| Global search with suggestions (debounce, keyboard, loading/empty/error states) | ✅ Done (day 3) |
| Store page: filters, sorting, pagination, search results, URL state, loading/empty/error states | ✅ Done (day 3) |
| Product page: best offer, seller comparison, platform/region facts, responsive | ✅ Done (day 3) |
| Authentication: register, log in, log out, account page, header and mobile menu entries | ✅ Done (day 3, `docs/AUTH.md`) |
| **Cart and checkout**, then order history | ⏭️ **Next** |
| Cart, checkout, order history | ⏳ Not started (API designed in `docs/ARCHITECTURE.md` §3–4) |
| Homepage blocks (API + UI) | ⏳ Not started (tables and seed data exist) |
| Docker image + Render deployment (production) | ⏳ Not started |
| README, final transcript export, submission | ⏳ Day 7 |

## Commits so far

| Commit | Milestone |
|---|---|
| `e73524c` | Transcript retention and export workflow |
| `4c6e4ce` | Requirements, decisions and approved architecture |
| `91e6b32` | Laravel 13 + React/TypeScript SPA scaffold |
| `6144fb2` | Test isolation on the Neon test branch; search extensions |
| `3105382` | Marketplace schema with database-enforced inventory consistency |
| `e9e7786` | Repeatable demo seed data and catalog API |

## Current architecture (summary)

- **One Laravel 13 app** (PHP 8.5) serves the React 19 + TypeScript SPA (`resources/js`, Vite) and the REST API
  (`/api`) from the **same origin**. Sanctum cookie-based SPA auth is enabled for `/api` but not used yet.
- **PostgreSQL 18 on Neon** (AWS eu-central-1, Frankfurt), with separate branches:
  - **development:** local Herd, `.env`
  - **test:** automated tests, `.env.testing`
  - **production:** Render later, untouched
- **Local:** Laravel Herd serves `http://eneba-internship-2027.test`. Herd also runs `php artisan dev`, which includes
  Vite, so there's no need to start `npm run dev`. Sessions and cache use files locally and the database in production.
- **Data model** (`docs/ARCHITECTURE.md` §2):
  - A product is one edition (game + platform + region).
  - Offers belong to fictional sellers.
  - Inventory is one row per fictional key; stock = available keys.
  - Orders are only created paid, by one atomic checkout.
  - All money is integer cents.
- **Rules PostgreSQL itself enforces:**
  - CHECK constraints on money and key state;
  - a composite foreign key so a sold key belongs to an order item of the **same offer**;
  - globally unique key codes;
  - RESTRICT deletes that would lose inventory or history;
  - every foreign key indexed;
  - a GIN trigram index for search and a partial index for stock and key allocation.
- **Catalog API** (`docs/API.md`):
  - filters, search, sorting and stable pagination all combine;
  - errors use `{ message, code, errors? }`;
  - **key codes are never returned**.
- **Search:**
  - Titles and queries are normalised (lowercase, no accents or punctuation).
  - A match is either a word-prefix match (partial names) or `pg_trgm word_similarity ≥ 0.55` (typos).
  - The threshold was measured on the catalog: the weakest real typo scores 0.57, the strongest wrong match 0.50.

## Test results

**78 tests, 5,941 assertions, all passing** against the Neon test branch (full run takes about 3.5 minutes).

| Suite | Covers |
|---|---|
| `Unit/TestDatabaseGuardTest` (18) | Tests can't reach the development or production database |
| `Feature/Database/InventoryConsistencyTest` (16) | Every database-enforced rule, each expecting a specific SQLSTATE |
| `Feature/Database/DemoSeederTest` (4) | Data variety, demo-order consistency, re-runs change nothing and keep customer orders |
| `Feature/Api/CatalogApiTest` (14) | Filters, sorting, pagination, product page, 404s, validation, key-code exposure, N+1 guard |
| `Feature/Api/SearchTest` (24) | Partial names, misspellings, accents and case, near misses, search with filters |
| Scaffold examples (2) | App boots, SPA route |

## Important decisions

All are recorded in `docs/REQUIREMENTS.md` (D1–D11) and `docs/ARCHITECTURE.md`. The key ones:

1. **Depth over breadth.** The priorities are checkout reliability, search quality and visual fidelity. The
   architecture stays understandable, with no abstractions added for show.
2. **Single repository, same origin.** This avoids CORS and third-party-cookie problems.
3. **Checkout is one simulated payment action** with no card details. It runs as one atomic transaction with an
   idempotency key, `FOR UPDATE SKIP LOCKED` key allocation, server-side price checks and order ownership checks.
4. **Product `title` is the game or edition name only.** Platform and region are separate fields, so searching `witch`
   doesn't match every "Switch" listing.
5. **Images are placeholders** until the authorised brand assets are reviewed (`cover_image_url` is null; the frontend
   will render a generated cover).
6. **Credentials live only in `.env` / `.env.testing`**, never in code, chat or transcripts. Test output is filtered,
   because Laravel's database errors include the host.

## Remaining assignment requirements

Taken from the checklist in `docs/REQUIREMENTS.md` §4.

- **Eneba styling:**
  - design tokens from the authorised Brand Book;
  - Eneba-like header, search, product card, offer row, filters, buttons and footer;
  - responsive;
  - demo notice and `noindex` (already in the page shell).
- **Store UI:** filter panel driven by `/api/products/filters`, state kept in the URL, empty, loading and error states.
- **Product page UI:** offer comparison, best offer highlighted, add to cart.
- **Search UI:** header search on every page, suggestions as you type, results page.
- **Homepage:**
  - the API: `GET /api/home` plus one endpoint per block (banners, best sellers, deals);
  - the UI;
  - one failing block must not break the page;
  - best sellers must cope with demo order dates ageing out of the 30-day window.
- **Auth:** register, sign in, sign out, current user, protected routes, rate limiting.
- **Cart and checkout:**
  - a cart kept in the browser, with `POST /api/cart/quote`;
  - atomic `POST /api/checkout` with an idempotency key;
  - confirmation page with keys;
  - tests for simultaneous checkouts, idempotency and price changes.
- **Order history:** `GET /api/orders` and `GET /api/orders/{reference}`, ownership enforced, keys revealed only to
  the buyer.
- **Deployment:**
  - Dockerfile;
  - Render web service in Frankfurt;
  - production Neon branch: migrate and seed (the first time production is touched, and only with approval);
  - `/api/health` as the health check;
  - end-to-end check on the public URL.
- **Deliverables:** README (setup, architecture, scope decisions, limitations), public GitHub repository, public URL,
  exported and reviewed transcripts.

## Next step: Brand Book review, then frontend

1. **Review the Eneba Brand Book together.** Confirm what we're allowed to use (open question Q3: colours and type only,
   or logo and wordmark too).
2. **Write the visual design requirements** (for example `docs/DESIGN.md`):
   - colour, typography, spacing, radius and shadow tokens;
   - component inventory: header, search, product card, offer row, filter panel, buttons, badges, footer;
   - breakpoints;
   - placeholder cover style;
   - the demo notice.
3. **Implement the tokens** in Tailwind (`resources/css/app.css` `@theme`).
4. **Build the customer-facing screens in priority order:**
   1. app shell with header search;
   2. store;
   3. product page;
   4. search results.

   All of these use the existing catalog API.
5. Then auth → cart and checkout → order history → homepage → deployment.

## Resuming safely

- Start Claude Code **from the repository root** so the session is saved with the others (`docs/TRANSCRIPTS.md`).
- Herd should already be serving the site. Check with `http://eneba-internship-2027.test/api/health`.
- Run `php artisan test` before changing anything. Expect 78 passing tests.
- Never paste connection strings into chat. Filter database test output (see `docs/TESTING.md`).
- Export transcripts at the end of each day: `node scripts/export-transcripts.mjs`.
