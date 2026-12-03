# Requirements & Delivery Plan

Eneba Intern Assignment 2027: a marketplace web app for digital game keys in Eneba's style.

| | |
|---|---|
| Assignment received | 30 November 2026 |
| Submission deadline | **7 December 2026** (7 days) — internal target: **6 December**, leaving a day of buffer |
| Status | Plan, schema and API approved (see `docs/ARCHITECTURE.md`); scaffolding in progress |

## 1. Guiding principles

1. **A complete purchasing journey first.** A visitor can find a product, compare offers, buy it and receive a key, on the deployed URL.
2. **Depth over breadth.** The assignment states that "a few features done extensively beat many fitting minimal requirements". The three priorities are **checkout reliability**, **search quality** and **visual fidelity**.
3. **Understandable over impressive.** Use conventional Laravel and React patterns, and only add complexity when a requirement needs it. Every part must be explainable by the author.
4. **Honest scope.** Every shortcut is recorded in the README with the reason for it.

## 2. Decisions

| # | Decision | Rationale |
|---|---|---|
| D1 | **One repository** containing a single Laravel application. The React SPA lives in `resources/js` and is built with Vite. | Simplest to submit, run and deploy. One build and one deployable unit. |
| D2 | **React + TypeScript SPA** (React Router, TanStack Query, Tailwind) that talks to a **Laravel REST API** under `/api`. Inertia is not used. | The assignment asks for a REST or GraphQL backend. A plain SPA against a JSON API keeps that boundary explicit. |
| D3 | **Same origin in production**: Laravel serves both the SPA and `/api` from one Render web service. | Sanctum's cookie-based SPA auth then works without CORS or third-party-cookie problems. |
| D4 | **PostgreSQL on Neon**, using `pg_trgm` and `unaccent` for search. **Separate Neon branches (or databases) for development and production.** | Typo-tolerant search inside the database, so no separate search service to host. Separate branches keep development data away from production without a local Postgres install. Confirmed on our Neon project (PostgreSQL 18.7, `pg_trgm` 1.6, `unaccent` 1.1, TLS required). **Region: AWS eu-central-1 (Frankfurt)**; the Render service goes in Frankfurt too, to keep database latency low. |
| D5 | **Local development with Laravel Herd** (PHP 8.5, Composer) against the Neon **development** branch. **Docker for production only** (Render). | Use the environment that is already set up, with no local database or Docker install. The Docker image is tested by deploying it to Render. **Sessions and cache: files locally** (avoids about 190 ms of Neon round-trip per request); **database in production** (Render containers restart, and sessions must survive that). |
| D6 | **Simulated payment as a single action, with no card details collected.** Checkout runs in **one atomic database transaction** protected by an **idempotency key**: check prices, allocate keys, record payment and create the order. Everything succeeds together or nothing is saved. | The simplest flow that is still correct. No payment form or card data means nothing sensitive to handle. The idempotency key and row locking stop duplicate orders and duplicate key allocation. |
| D7 | **Fictional digital keys** stored as inventory rows in the database and allocated per order. | Real inventory behaviour (stock, reservation, no double-selling) without any real keys. |
| D8 | **Seed data: 30–40 products, 3–5 fictional sellers.** Can be expanded later. | Enough to make filters, search and offer comparison meaningful while staying easy to curate. |
| D9 | **Homepage blocks are independently powered.** A layout endpoint lists the blocks, and each block loads from its own endpoint and service. | Matches "each block gets its content from its own backend service"; one failing block cannot break the page. |
| D10 | **Only authorised brand assets and appropriately licensed product imagery. Placeholder images until the authorised brand assets have been reviewed.** | Legal safety on a public URL. Image source and licence are recorded per image. |
| D11 | **Guest cart in the browser; signed-in cart on the server; the server is the authority at checkout.** | Revised on day 4 (owner request): carts and wishlists belong to the account and are restored at login; a guest cart merges into the account (higher quantity wins). Prices and stock are always re-checked by the server (`docs/CHECKOUT.md`). |

## 3. Scope

### In scope: deep (priority areas)
- **Checkout reliability.** Server-side price checks, an atomic checkout transaction, no double-selling when buyers check out at the same time, idempotency protection against duplicate orders, clear handling of stock and price changes, order ownership checks, order history with key reveal.
- **Search quality.** Global search with suggestions as you type, partial-name and typo tolerance, relevance ranking, combinable with Store filters.
- **Visual fidelity.** Design tokens from the authorised design reference, Eneba-like components, responsive layout, and designed empty, loading and error states.

### In scope: solid baseline
- Store catalog with filters, sorting and state kept in the URL.
- Product page with an offer comparison.
- Homepage with at least three independently powered blocks.
- Authentication: register, sign in, sign out, protected routes.

### Optional (only if time allows, in this order)
1. Filter options showing result counts.
2. A "New releases" homepage block.
3. Encrypting key codes at rest.
4. A server-side cart that persists across devices.
5. Stripe test mode in place of the simulated gateway.

### Out of scope (stated in the README)
Real payments, seller dashboards or admin UI (content comes from seeders and targeted commands), account balance or wallet, reviews, multiple currencies or languages, email delivery of keys, SSR/SEO. (A wishlist was added later at the owner's request.) See `docs/TRACEABILITY.md` for how each assignment requirement maps to the implementation.

## 4. Requirements checklist & acceptance criteria

### Deliverables (gates: "no evaluation without")
- [ ] **G1** Public GitHub repository with a README covering setup, architecture, scope decisions with reasons, and known limitations.
- [ ] **G2** Public URL on a free-tier host. The full purchase journey has been checked end to end **on the deployed URL**.
- [ ] **G3** Full agent chat history, exported and checked with `scripts/export-transcripts.mjs`, then reviewed (see `docs/TRANSCRIPTS.md`).
- [ ] **G4** Submitted by 7 December 2026.

### Store
- [ ] Lists every active product with pagination and a total count.
- [ ] Filters for platform, region, genre, price range and in stock. They combine, and results match all active filters.
- [ ] Sorting by relevance (when searching), price (low to high and high to low), newest and best-selling.
- [ ] Searching inside the Store combines with filters.
- [ ] Filter, sort, search and page state is kept in the URL: reload, sharing and back/forward all work.
- [ ] Designed empty, loading and error states.

### Homepage
- [ ] The frontend fetches the block layout from `GET /api/home` and renders blocks by `type` only.
- [ ] Each block (banner, best sellers, deals) loads from **its own endpoint and backend service**.
- [ ] Changing block order, titles or content in the database changes the page without any frontend change. The frontend contains no product names, prices or banner text (checked with grep).
- [ ] A failing block endpoint hides that block (or shows a fallback); the rest of the page still renders.

### Search
- [ ] Search bar in the header on every page, with debounced suggestions and Enter opening the results page.
- [ ] Partial names work: `witch` finds *The Witcher 3*.
- [ ] Typos work: `cyberpnk` finds *Cyberpunk 2077*, and `elden rign` finds *Elden Ring*.
- [ ] Accents are ignored (`pokemon` finds *Pokémon*), as is letter case.
- [ ] Ranking: exact matches first, then prefix matches, then fuzzy matches.
- [ ] Queries with no results show a helpful empty state.
- [ ] Suggestions respond in under ~200 ms (server time) on the seeded data.
- [ ] Automated tests cover a fixed list of partial-name and typo queries.

### Product page
- [ ] Shows the product details: cover, title, platform, region, genres, description, release date and publisher.
- [ ] Shows offers from several sellers with the seller name, rating, price and stock. Sorted cheapest first, with the best offer highlighted. Out-of-stock offers are shown but disabled.
- [ ] "Add to cart" on each offer.
- [ ] Readable slug URLs; an unknown slug shows a 404 page.

### Checkout
- [ ] Cart: add, remove and change quantity (limited by available stock). Kept across reloads.
- [ ] The cart's prices and availability are re-checked by the server (`/api/cart/quote`).
- [ ] Checkout requires sign-in and returns the user to checkout afterwards.
- [ ] Checkout is **one simulated payment action** ("Pay now"). No card details are collected.
- [ ] The whole checkout runs in **one database transaction**: check prices, lock and allocate keys, record the simulated payment, create the paid order. If any step fails, nothing is saved.
- [ ] **Server-side price check:** if the server's total differs from the total the buyer saw, or stock is short, the buyer sees what changed and no order is created.
- [ ] **No key is ever sold twice.** An automated test runs two checkouts for the last key at the same time.
- [ ] **No duplicate orders.** Repeating a checkout request with the same idempotency key returns the original order and doesn't create or allocate anything new. Reusing the key with a different cart is rejected (tested).
- [ ] The confirmation page shows the keys with copy-to-clipboard.
- [ ] Order history lists the user's orders, and each order's keys can be revealed again.
- [ ] Amounts are stored as integer cents in one currency (EUR).

### Authentication
- [ ] Register (name, email, password) with validation messages.
- [ ] Sign in and sign out; the session survives a reload.
- [ ] Checkout and order pages are protected: the API returns 401 and the SPA redirects to sign-in.
- [ ] **Order ownership:** users can only access their own orders and keys; another user's order returns 404 (tested).
- [ ] Passwords are hashed, and sign-in and registration are rate-limited.

### Eneba styling
- [ ] Colours, typography, spacing, radii and shadows are defined once as design tokens taken from the **authorised** design reference.
- [ ] Header, search bar, product card, offer row, filter panel, buttons, badges and footer resemble Eneba.
- [ ] Responsive from 360 px to desktop width.
- [ ] Only authorised brand assets are used. **Placeholder images** until the authorised assets are reviewed; any later imagery is licensed, with its source recorded.
- [ ] A visible notice: "Demo project for an internship assignment. Not affiliated with Eneba. No real payments." The site is marked `noindex`.

## 5. Technical risks

| # | Risk | L / I | Mitigation |
|---|---|---|---|
| R1 | Deadline: seven feature areas in about 6 remaining days | H / H | Prove deployment on day 2. Cut from the optional list, never from the gates. Checkpoint at the end of day 5. |
| R2 | Render free tier: services sleep when idle, causing cold starts, and builds are slow | H / M | A "starting up" state in the SPA. Keep the Docker image small. Store sessions in the database so a restart doesn't sign users out. Check the free-tier terms when setting up. |
| R3 | Dockerfile can't be tested locally (Docker isn't installed; decision D5) | M / M | Render builds are the test. Deploy a minimal image early and change the Dockerfile in small steps. |
| R4 | Development and tests run against a remote Neon branch: network latency, the need to be online, and the risk of touching production data | M / M | A dedicated Neon development branch and a separate test branch or database, never the production branch. Credentials live only in `.env`, never in code, chat or transcripts. No SQLite fallback, since it can't run the search or locking queries. |
| R5 | Selling the same key twice | M / H | Allocate keys in a transaction with `SELECT … FOR UPDATE SKIP LOCKED`, plus a test with two buyers at once. |
| R6 | Duplicate orders from retries or double-clicks | M / H | An idempotency key with a unique database constraint. A repeated request returns the original order. |
| R7 | Fuzzy search ranks results poorly (short words, partial matches) | M / M | Store a normalised `search_text` column, use `word_similarity` with a tuned threshold, and run a fixed set of test queries. |
| R8 | Homepage content leaks into the frontend | M / M | The layout comes from the backend, and the frontend is checked with grep. |
| R9 | Brand or impersonation concerns on a public URL | M / H | Use only authorised assets, show the demo notice, set `noindex`, keep the payment obviously simulated, and never accept real card details. |
| R10 | Image licensing | M / M | Licensed or self-made images, with source and licence stored per image. |
| R11 | Incomplete transcripts | M / H | Start every session from the repo root, run the export daily, and avoid subagents (or export their logs too). |
| R12 | AI-generated code the author can't explain | M / H | Conventional patterns, review after each step, and the README architecture section written by the author. |

## 6. Schedule

| Day | Date | Work |
|---|---|---|
| 1 | Mon 30 Nov | ✅ Transcript workflow, repository setup, requirements analysis |
| 2 | Tue 1 Dec | ✅ Schema and API sign-off. Laravel and React scaffold, checked locally. Then: Neon branches with the `CREATE EXTENSION` check, migrations and seeders, design tokens, and a **minimal Docker deployment to Render that proves same-origin serving and the Neon connection**. |
| 3 | Wed 2 Dec | Store (catalog API, filters, sort, URL state, product cards) and the product page with offers |
| 4 | Thu 3 Dec | Search (normalised text, trigram index, suggestions, results page, query tests). Auth (Sanctum SPA, register, sign-in, protected routes) |
| 5 | Fri 4 Dec | **Checkout**: cart and quote, atomic checkout with simulated payment, confirmation, order history, tests for simultaneous checkouts, idempotency and ownership. **Checkpoint: the full purchase flow works on the deployed URL.** |
| 6 | Sat 5 Dec | Homepage blocks (layout, banner, best sellers, deals). Visual-fidelity pass and responsive fixes |
| 7 | Sun 6 Dec | Bug fixes only. README. End-to-end check on production. Final transcript export and review. **Submit.** |
| — | Mon 7 Dec | Buffer / deadline |

Transcripts are exported at the end of every day.

## 7. Open questions

| # | Question | Recommendation |
|---|---|---|
| Q1 | ~~Docker locally?~~ | **Resolved:** no; Docker for deployment only (D5). |
| Q2 | ~~Local database?~~ | **Resolved:** Neon development and production branches (D4). |
| Q3 | Which Brand Book elements are authorised (colours and type only, or logo and wordmark too)? | Open, to be reviewed before the styling work. Until then: colours, typography and layout only, no logo or wordmark. |
| Q4 | ~~Product imagery?~~ | **Resolved:** original AI-generated artwork (no publisher or Eneba assets), with its provenance recorded per product in `image_license`. Flagged images are reviewed before the public release (`docs/ARTWORK.md`). |
