# Progress

Checkpoint at the end of **day 3 (2 December 2026)**. Deadline: **7 December 2026** (internal target 6 December).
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
| Frontend foundation: tokens, Metropolis, app shell, header, navigation, footer | ✅ Done |
| Global search with suggestions (debounce, keyboard, loading/empty/error states) | ✅ Done |
| Store page: filters, sorting, pagination, search results, URL state, loading/empty/error states | ✅ Done |
| Product page: best offer, seller comparison, platform/region facts, responsive | ✅ Done |
| Authentication: register, log in, log out, account page, header and mobile menu entries | ✅ Done (`docs/AUTH.md`) |
| Cart, atomic checkout (simulated payment), demo key delivery, order history | ✅ Done (`docs/CHECKOUT.md`) |
| **Homepage blocks (API + UI)** | ⏭️ **Next** (tables and seed data exist) |
| Docker image + Render deployment (production) | ⏳ Not started |
| README, final transcript export, submission | ⏳ Day 7 |

## Commits

| Commit | Milestone |
|---|---|
| `e73524c` | Transcript retention and export workflow |
| `4c6e4ce` | Requirements, decisions and approved architecture |
| `91e6b32` | Laravel 13 + React/TypeScript SPA scaffold |
| `6144fb2` | Test isolation on the Neon test branch; search extensions |
| `3105382` | Marketplace schema with database-enforced inventory consistency |
| `e9e7786` | Repeatable demo seed data and catalog API |
| `95848d2` | Day 2 progress checkpoint |
| `b1a6599` | Approved design system (`docs/DESIGN.md`) |
| `565aa95` | Frontend foundation, app shell and global search |
| `4b108c6` | Store and product pages |
| `5c7feb0` | Registration, login, logout and account page |
| *(this commit)* | Cart, checkout and order history |

## Current architecture (summary)

- **One Laravel 13 app** (PHP 8.5) serves the React 19 + TypeScript SPA (`resources/js`, Vite, Tailwind 4) and the REST
  API (`/api`) from the **same origin**.
- **PostgreSQL 18 on Neon** (AWS eu-central-1, Frankfurt), with separate branches:
  - **development:** local Herd, `.env`
  - **test:** automated tests, `.env.testing`
  - **production:** Render later, untouched
- **Local:** Laravel Herd serves `http://eneba-internship-2027.test`. Herd also runs `php artisan dev` (including Vite).
  Sessions and cache use files locally and the database in production.
- **Data model** (`docs/ARCHITECTURE.md` §2):
  - A product is one edition (game + platform + region).
  - Offers belong to fictional sellers.
  - Inventory is one row per fictional key; stock = available keys.
  - Orders are only created paid, by one atomic checkout.
  - All money is integer cents.
- **Rules PostgreSQL itself enforces:**
  - CHECK constraints on money and key state;
  - a composite foreign key (a sold key belongs to an order item of the same offer);
  - unique key codes;
  - RESTRICT deletes;
  - every foreign key indexed.
- **Search:** normalised titles; a word-prefix match or `pg_trgm word_similarity ≥ 0.55`, a threshold measured on the
  catalog.
- **Auth** (`docs/AUTH.md`):
  - Sanctum cookie sessions (`HttpOnly`) with CSRF protection;
  - the session is regenerated on login and invalidated on logout;
  - rate limits and generic login errors.
- **Checkout** (`docs/CHECKOUT.md`):
  - the cart lives in the browser and the server re-prices it;
  - one transaction with `expected_total_cents` (no outdated prices), `FOR UPDATE SKIP LOCKED` (no key sold twice) and
    an idempotency key backed by a unique constraint (no duplicate orders);
  - payment is simulated.
- **Frontend** (`docs/DESIGN.md`):
  - design tokens measured from eneba.com;
  - Metropolis and Lucide;
  - our own components and placeholder covers;
  - an error boundary instead of blank pages.

## Test results

**PHP: 112 tests, 6,093 assertions, all passing** against the Neon test branch (a full run takes about 8 minutes).

| Suite | Covers |
|---|---|
| `Unit/TestDatabaseGuardTest` (18) | Tests can't reach the development or production database |
| `Feature/Database/InventoryConsistencyTest` (16) | Every database-enforced rule, each expecting a specific SQLSTATE |
| `Feature/Database/DemoSeederTest` (4) | Data variety, demo-order consistency, re-runs change nothing |
| `Feature/Api/CatalogApiTest` (15) | Filters, sorting, pagination, product page, 404s, validation, key-code exposure, N+1 guard |
| `Feature/Api/SearchTest` (23) | Partial names, misspellings, accents and case, near misses, search with filters |
| `Feature/Api/AuthTest` (14) | Register, validation, login, rate limit, generic errors, current user, logout |
| `Feature/Api/CheckoutTest` (19) | Quote, paid order and key delivery, stale prices, stock, no double sale, idempotency, declined payment, order ownership |
| `Feature/Api/CheckoutConcurrencyTest` (1) | Two real database sessions: SKIP LOCKED never shares or waits for a locked key |
| Examples (2) | App boots, SPA route |

**Browser checks** (headless Edge, real keyboard and mouse, desktop 1440 px and mobile 390 px):

| Area | Checks |
|---|---|
| Shell and search | 30 + 21 |
| Store and product | 40 + 27 |
| Auth | 22 + 24 |
| Cart and checkout | 25 + 26 |

All pass with no unexpected console errors. Layout shift is ≤ 0.03 on every page. The header's touch targets are
44 px from 320 to 430 px wide.

**Live parallel HTTP checks** against the running app: double click → 1 order; stale price → 409; 8 simultaneous
checkouts for 3 keys → exactly 3 sales. The browser check scripts live outside the repository (in the session
scratchpad).

## Important decisions

All are recorded in `docs/REQUIREMENTS.md` (D1–D11), `docs/ARCHITECTURE.md`, `docs/DESIGN.md`, `docs/AUTH.md` and
`docs/CHECKOUT.md`. The key ones:

1. **Depth over breadth.** The priorities are checkout reliability, search quality and visual fidelity. The
   architecture stays understandable.
2. **Single repository, same origin.** No CORS, and secure cookie sessions.
3. **Checkout is one simulated payment action** inside one transaction, with server pricing, key locking and an
   idempotency key.
4. **Product `title` is the game or edition name only.** Platform and region are separate fields.
5. **Placeholder images.** No Eneba or third-party assets. Our own wordmark, with "demo" tags and a notice.
6. **Credentials live only in `.env` / `.env.testing`.** Test output is filtered, because Laravel's database errors
   include the host.

## Remaining assignment requirements

- **Homepage** (the landing page is a placeholder today):
  - `GET /api/home` (layout from `home_blocks`) plus one endpoint per block: banners, best sellers, deals;
  - the UI, built from the existing design system;
  - one failing block must not break the page;
  - best sellers must cope with demo order dates ageing out of the 30-day window.
- **Deployment:**
  - Dockerfile;
  - Render web service in Frankfurt;
  - production Neon branch: migrate and seed (**the first time production is touched, and only with approval**);
  - `SESSION_SECURE_COOKIE=true`, database sessions and `APP_DEBUG=false` in production;
  - `/api/health` as the health check;
  - end-to-end check on the public URL.
- **Deliverables:** README (setup, architecture, scope decisions, limitations), public GitHub repository, public URL,
  exported and reviewed transcripts.

**Small open items:**
- **Seed descriptions say "a action…"** (grammar). Fixing it needs a seeder change and a re-seed of development.
- **Leftover check data in development** (safe to leave; it's demo data):
  - inactive "Checkout Race Check" fixture products;
  - `e2e-…@example.test` users with orders. The database correctly refuses to delete delivered keys and order history.

## Next step: homepage

1. Homepage API: `GET /api/home` and the three block endpoints, with tests, including best sellers when no recent
   sales exist.
2. Homepage UI: banner carousel, best-seller and deal rails (reusing `ProductCard`), each block loaded independently.
3. Then Docker + Render, the README, the final transcript export and submission.

## Resuming safely

- Start Claude Code **from the repository root** so the session is saved with the others (`docs/TRANSCRIPTS.md`).
- Herd must be running: check `http://eneba-internship-2027.test/api/health`.
- Run `php artisan test` before changing anything. Expect 112 passing tests.
- Never paste connection strings into chat. Filter database test output (see `docs/TESTING.md`).
- Export transcripts at the end of each day: `node scripts/export-transcripts.mjs`.
