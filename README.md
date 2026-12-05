# Nevio: a digital game key marketplace (Eneba Internship Assignment 2027)

**Nevio** ("Unlock your next adventure.") is a full-stack marketplace for digital game keys, built as the Eneba
Internship Assignment 2027. Customers browse and
search a catalogue, compare offers from several sellers, check out with a simulated payment and receive fictional
digital keys.

**Live demo:** <https://nevio-marketplace.onrender.com>. It runs on Render's free tier, so the first request after
a quiet period can take 30–60 seconds while the service wakes up.

> **This is a demo.** Payments are simulated, the sellers are fictional, and every key is a fictional
> `DEMO-XXXX-XXXX-XXXX` code that can't be redeemed anywhere. Game titles are used only to identify products. This
> project isn't affiliated with Eneba or with any publisher or platform. **Nevio is a fictional brand** created for this
> assignment; it is not Eneba and not a real shop.

## Contents

- [Features](#features)
- [Technology stack](#technology-stack)
- [Architecture](#architecture)
- [Local installation](#local-installation)
- [Database setup and isolation](#database-setup-and-isolation)
- [Testing](#testing)
- [Architectural decisions and scope](#architectural-decisions-and-scope)
- [Security](#security)
- [Known limitations](#known-limitations)
- [AI usage](#ai-usage)
- [Artwork and intellectual property](#artwork-and-intellectual-property)
- [Further documentation](#further-documentation)

## Features

**Assignment requirements**

| Area | What's implemented |
|---|---|
| **Store** | Every product with filters (platform, region, genre, price range, in stock, discount) and faceted counts, five sort orders, pagination; the whole state lives in the URL |
| **Homepage** | A layout endpoint lists the blocks (hero carousel, secondary banners, platform shortcuts, best sellers, deals). Each block loads from its own backend endpoint and service; a failing block is hidden without breaking the page |
| **Search** | Header search with live suggestions on every page. Tolerates typos, partial words, accents and case, using the PostgreSQL extensions `pg_trgm` (trigram similarity) and `unaccent`; ranked exact → prefix → fuzzy |
| **Product page** | Product facts, verified "Works on" devices, an original description, system requirements (Windows / macOS / Linux tabs for PC, compatibility facts for consoles) and offers from several sellers, cheapest first |
| **Checkout** | Guest and account cart, server-side quote, "Buy now" express checkout, a three-step checkout (Cart → Payment → Get your product), simulated payment in one database transaction, key delivery |
| **Authentication** | Registration, login and logout with Sanctum cookie sessions. Checkout, orders, account cart and wishlist require sign-in |
| **Styling** | Design tokens measured from the reference site, our own components and branding, responsive from 320 px |

**Beyond the assignment:** order history with keys hidden until "Display key" (with platform activation steps and a
reliable Copy button), wishlist, a server-side account cart that merges the guest cart at login, public seller
profiles, a discount filter and our own favicon.

**Screenshots** (local build with demo data; the key shown is a fictional demo code):

| Homepage | Product page | Completed checkout |
|---|---|---|
| [![Homepage with banners, platform shortcuts and best sellers](docs/screenshots/homepage.webp)](docs/screenshots/homepage.webp) | [![Product page with offers from three sellers](docs/screenshots/product.webp)](docs/screenshots/product.webp) | [![Order confirmation with the displayed demo key and activation steps](docs/screenshots/checkout-complete.webp)](docs/screenshots/checkout-complete.webp) |

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript (strict), React Router, TanStack Query, Tailwind CSS 4, built with Vite |
| Backend | Laravel 13 (PHP 8.4.1+, developed and deployed on 8.5), REST API under `/api`, Laravel Sanctum (SPA cookie authentication) |
| Database | PostgreSQL (Neon, PostgreSQL 18) with the `pg_trgm` and `unaccent` extensions |
| Hosting | One Docker image on Render (free tier, Frankfurt) |
| Tests | PHPUnit (feature, unit and concurrency tests), Chromium browser suites over the DevTools protocol, GitHub Actions |

## Architecture

```
Browser ──► Render web service (Docker, one origin)
            ├── /            Laravel serves the React SPA (resources/js, built by Vite)
            ├── /api/*       Laravel REST API (JSON)
            └── /sanctum/*   CSRF cookie for cookie-based SPA authentication
                    │
                    ▼
            PostgreSQL (Neon): separate development, test and production branches
```

- **One Laravel application** serves both the SPA and the API from the same origin, so Sanctum's cookie sessions work
  without CORS and without tokens in the browser.
- **Backend:** thin controllers call small service classes (`CheckoutService`, `ProductSearch`, one service per
  homepage block). API Resources shape the JSON, and Form Requests validate input.
- **Frontend:** pages under `resources/js/pages`, shared components under `resources/js/components`, and TanStack
  Query for server state (caching, loading and error states).
- **Data model:** a product is one edition of a game (game + platform + region). Sellers make offers on products, and
  every offer's stock is the number of its available key rows. Database constraints back up the inventory rules: a key
  is either available or sold (a sold key always has its order item and sale time), it can only point to an order item
  for its own offer, and key codes are unique.
- **Checkout** runs in one database transaction: re-price the cart on the server, lock the needed key rows with
  `FOR UPDATE SKIP LOCKED`, take the simulated payment, create the order and mark the keys sold. If any step fails,
  the transaction is rolled back. The flow only selects keys that are still available, locks them, and skips rows
  that another checkout is holding, so two concurrent buyers don't receive the same key. Concurrency tests cover two
  buyers competing for the last key. An idempotency key (with a unique database constraint) makes a retried request
  return the original order instead of creating a second one.

Details: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) (data model, checkout transaction, API overview),
[`docs/API.md`](docs/API.md) and [`docs/CHECKOUT.md`](docs/CHECKOUT.md).

## Local installation

**Requirements:** PHP 8.4.1+ with Composer (the locked Symfony 8 components need it), Node.js 22.22+ (needed by React
Router; CI uses Node 24), and a PostgreSQL 16+ database with the `pg_trgm` and `unaccent` extensions (a local server
or a free Neon branch).

```sh
git clone https://github.com/Nikusho/eneba-internship-2027.git
cd eneba-internship-2027
composer install
npm ci
cp .env.example .env
php artisan key:generate
```

Edit `.env` (directly in the file; never commit it):

| Variable | Value |
|---|---|
| `DB_URL` | Your **development** database URL, e.g. `postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require` |
| `DB_DEV_ENDPOINT` | That database's Neon endpoint ID (the `ep-…` part of the host), or its host for a local server. Only needed for the browser tests' stock fixture |
| `APP_URL` | Where you serve the app, e.g. `http://localhost:8000` |

Then create the schema and the demo data, build the frontend and start the app:

```sh
php artisan migrate --seed   # 38 products (37 active), 5 fictional sellers, their offers and fictional keys
npm run build
php artisan serve            # or Laravel Herd / Valet
```

For frontend development with hot reloading, run `npm run dev` alongside the server.

Demo data is repeatable: running the seeder again only adds what's missing and never resets sold keys or orders.

## Database setup and isolation

The development, test and production databases are separate (separate Neon branches), and each environment is
guarded against using the wrong one:

- **Tests** run only against a dedicated, disposable test database. A guard in `tests/TestCase.php` checks the
  configuration before any test connects and refuses to run if the settings didn't come from `.env.testing`, the
  config is cached, the test host matches the development database, or the host doesn't belong to the declared test
  endpoint (`DB_TEST_ENDPOINT`).
- **Browser tests** write test data (users, purchases, stock top-ups) only to the declared development database
  (`DB_DEV_ENDPOINT`). The runner refuses every writing suite against any non-local URL.
- **Production** credentials exist only in Render's environment settings. Production data is changed only through
  migrations and targeted commands (`covers:sync`, `catalog:sync-details`, `compatibility:sync`), each with a dry run
  and a confirmation prompt; the full catalogue seeder is never run there.

Details: [`docs/TESTING.md`](docs/TESTING.md) and [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Testing

| Level | What it covers | Command |
|---|---|---|
| **CI checks** (GitHub Actions, no database needed) | Type checking, production build, Pint formatting, npm and Composer audits | `npm run typecheck && npm run build && npm audit --audit-level=high`, `vendor/bin/pint --test && composer audit` |
| **PHP tests** (319 tests, 9,221 assertions, all passing) | API, search, checkout, concurrency (two buyers, last key), idempotency, database rules, auth, logout revocation, rate limits, security headers | `php artisan test` |
| **Browser tests** (17 suites, about 450 checks; all passing in the last full run on 5 December 2026, and the six sign-in suites again after the final security fix) | Real Chromium against the running app: layouts from 320 to 1920 px, cart, checkout, Buy now, Display key and Copy, logout across tabs, CSP | `npm run test:browser` |

**PHP tests** need their own empty PostgreSQL database:

```sh
cp .env.testing.example .env.testing
php artisan key:generate --env=testing
# In .env.testing: DB_URL = the test database URL, DB_TEST_ENDPOINT = its endpoint ID (or host)
php artisan test
```

The suite migrates and seeds the test database itself. Against a remote database it takes several minutes; a local
PostgreSQL is much faster.

**Browser tests** need the app running locally on a development database and a Chromium-based browser (Chrome, Edge
or Chromium; set `BROWSER_PATH` if it isn't found):

```sh
npm run test:browser                     # all suites
npm run test:browser -- checkout logout  # selected suites
```

Step-by-step reproduction, including the safety rules: [`docs/TESTING.md`](docs/TESTING.md).

## Architectural decisions and scope

The assignment leaves architecture and scope open and values depth over breadth. This project concentrates on
**checkout correctness, search quality and visual fidelity**.

| Decision | Reason |
|---|---|
| One Laravel app serving the SPA and a REST API on one origin | Simplest to run and deploy; cookie authentication without CORS or tokens in the browser |
| PostgreSQL search extensions (`pg_trgm` trigram similarity, `unaccent`) | Typo tolerance inside the database, with no separate search service to host |
| Keys as inventory rows with database constraints | Real stock behaviour; the constraints reject inconsistent key states (for example a sold key without an order item, or one linked to another offer's order) |
| Simulated payment inside one database transaction, with an idempotency key | No card data to handle, while still exercising order and stock handling |
| Each homepage block served by its own endpoint and service | Content comes from the backend, and a failing block is hidden instead of breaking the page |
| Content changes through reviewed data files and targeted commands | Product details, compatibility and artwork are versioned and reviewable, and production updates never touch offers, keys or orders |

**Deliberately out of scope** (not requested by the assignment):

- **Admin or seller back office:** it would need roles and permissions and would dilute the focus areas. Sellers are
  fictional seed data with read-only public profiles.
- **Inventory management UI:** the inventory itself is real (one row per key); changes go through data files and
  commands.
- **Account balance or wallet:** a wallet means a financial ledger; payment is a single simulated action instead.
- **Email verification, password reset, "remember me".**

Every requirement is traced to its implementation and tests in [`docs/TRACEABILITY.md`](docs/TRACEABILITY.md); the
decision log is in [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md).

## Security

- **Sessions:** HttpOnly cookie sessions, no tokens in JavaScript or browser storage; session ID regenerated at login.
- **CSRF:** Laravel 13's request forgery middleware accepts a state-changing request when the browser marks it as
  same-origin (`Sec-Fetch-Site: same-origin`, sent over HTTPS), or when it carries a valid XSRF token; the SPA always
  sends the token, which also covers plain-HTTP local development. Session cookies are `SameSite=Lax`. Register and
  login refuse requests that don't come from our own frontend (419) before checking a password or creating an account.
- **Logout:** the session is invalidated server-side and its ID recorded as revoked, so a delayed request or a copied
  old cookie is rejected (tested with concurrent requests); other open tabs are signed out too.
- **Authorisation:** every order query is scoped to its owner (another user's order returns 404). Keys are never
  included in order responses; they're returned only by an explicit, owner-only "Display key" request with
  `Cache-Control: no-store`.
- **Checkout integrity:** prices and stock are re-checked on the server at checkout; key rows are locked inside the
  checkout transaction.
- **Rate limits:** a general API limit (240 per minute per user or IP) plus stricter per-endpoint limits (login 5 per
  account per minute, registration, checkout, search, Display key), each with its own counter.
- **Headers:** a strict Content-Security-Policy (scripts only from our origin), Permissions-Policy, `nosniff`,
  `Referrer-Policy`, frame protection and HSTS in production.
- **Passwords:** bcrypt, length and complexity rules; login doesn't reveal whether an email exists.
- **Secrets:** no credentials in the repository or in CI; `.env` files are ignored. The health endpoint returns only
  a status.

Details: [`docs/AUTH.md`](docs/AUTH.md) and [`docs/CHECKOUT.md`](docs/CHECKOUT.md).

## Known limitations

- **Payments are simulated** and keys are fictional. A real payment provider could replace the `PaymentGateway`
  interface without changing the checkout logic.
- **Keys are stored in plain text.** They're fictional demo codes; real keys would need encryption at rest.
- **Free-tier hosting:** Render sleeps after about 15 minutes idle, and the Neon database pauses idle compute, so the
  first request can be slow.
- **Product information** (descriptions, compatibility, system requirements) was checked against official store and
  publisher pages in December 2026 and may go out of date. Unverified data is omitted rather than guessed.
- **17 products show a generated placeholder** instead of cover artwork (see below).
- **No email features:** no verification, password reset or order emails.
- **Order history** shows each item's title, seller and price as purchased, but its artwork, platform and region
  from the current product.
- **A second Render service:** Render's `onrender.com` address can't be renamed, so Nevio runs as a new free service
  (`nevio-marketplace`) on the same production database. The original `eneba-internship-2027.onrender.com` service
  (v0.1.0 and the first v0.2.0 deploy, without the Nevio branding) is **suspended** and answers 503.

## AI usage

This project was built with **Claude Code** (Anthropic) as an AI pair programmer, which the assignment encourages.

- **How it was used:** requirements analysis, architecture proposals, implementation, tests, documentation, research
  of official product information, and code and security reviews.
- **How it was controlled:** the developer approved every design proposal before implementation, reviewed the
  results, and approved every push and production change explicitly. Each feature was tested (PHP and browser
  suites) and committed separately, so the history shows the step-by-step process.
- **Transcripts:** the complete Claude Code session history, including all 16 subagent sessions, is submitted
  alongside the code, with personal and sensitive details redacted. How it's captured and exported:
  [`docs/TRANSCRIPTS.md`](docs/TRANSCRIPTS.md).
- **ChatGPT** (OpenAI) was also used, for planning, reviewing proposals and results, and generating the artwork
  (§ Artwork and intellectual property). Those conversations are private and contain confidential information
  unrelated to the project, so they aren't submitted; relevant redacted excerpts can be provided on request. All code,
  tests and documentation were written in the Claude Code sessions.

## Artwork and intellectual property

- **Cover images** for 18 games (used by 20 products) are original images generated with ChatGPT image generation
  (OpenAI) for this demo. They aren't official game art, and no publisher, platform or Eneba assets are used. AI
  output can still resemble existing works, so no claim of ownership or intellectual property clearance is made for
  them.
- **Review:** all covers were reviewed visually before release. **16 covers were withdrawn** because they resembled
  official characters, emblems, brand marks or game-specific designs too closely. Instead of regenerating them, these
  products deliberately use our generated placeholder (a gradient in the marketplace colours with the game title).
  This was a scope decision to focus the remaining time on release quality.
- **Homepage banners** were generated the same way and show scenes without text, logos or recognisable characters.
- **Branding:** the Nevio name, logo (a gradient diamond with a geometric N) and favicon are our own; the Eneba logo
  isn't used. The icons are rebuilt from their SVG sources with `npm run icons`.
- **Game titles and platform names** are used only to identify products. They belong to their respective owners.

Details and the review record: [`docs/ARTWORK.md`](docs/ARTWORK.md).

## Further documentation

| Document | Contents |
|---|---|
| [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md) | Requirements and the decision log (D1–D11) |
| [`docs/TRACEABILITY.md`](docs/TRACEABILITY.md) | Each assignment requirement mapped to implementation and tests; scope decisions |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Data model, checkout transaction, API overview |
| [`docs/API.md`](docs/API.md) | REST API reference, search and filters |
| [`docs/CHECKOUT.md`](docs/CHECKOUT.md) | Cart, checkout, idempotency, key reveal |
| [`docs/AUTH.md`](docs/AUTH.md) | Authentication, logout revocation, security headers, rate limits |
| [`docs/TESTING.md`](docs/TESTING.md) | Test isolation, reproducing the tests, browser suites, CI |
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) | Render and Neon deployment, credential rotation |
| [`docs/RELEASE.md`](docs/RELEASE.md) | v0.2.0 runbook: Neon Free-plan backups, migration review, deployment sequence, rollback, credential rotation |
| [`docs/DESIGN.md`](docs/DESIGN.md) | Design tokens and components |
| [`docs/HOMEPAGE.md`](docs/HOMEPAGE.md), [`docs/SELLERS.md`](docs/SELLERS.md), [`docs/WISHLIST.md`](docs/WISHLIST.md) | Feature details |
| [`docs/PRODUCT_DETAILS.md`](docs/PRODUCT_DETAILS.md), [`docs/COMPATIBILITY.md`](docs/COMPATIBILITY.md) | Product information and its official sources |
| [`docs/ARTWORK.md`](docs/ARTWORK.md) | Artwork pipeline and review |
| [`docs/PROGRESS.md`](docs/PROGRESS.md) | Development log and release checklist |
| [`docs/HISTORY.md`](docs/HISTORY.md) | One-time cleanup of unpublished commits (withdrawn artwork) and old-to-new commit IDs |
