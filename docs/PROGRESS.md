# Progress

Checkpoint at the **end of day 3 (2 December 2026)**, after the first production release. Deadline: **7 December 2026**
(internal target 6 December). Read this first when resuming. Details live in the linked docs.

## Where we are

**The marketplace is live** at <https://eneba-internship-2027.onrender.com> (Render, Frankfurt, free tier), built from
release tag **`v0.1.0`** (commit `2bf8f4c`). The code is on GitHub at `Nikusho/eneba-internship-2027` (private for now).

| Area | Status |
|---|---|
| Transcript workflow | ✅ Done (`docs/TRANSCRIPTS.md`) |
| Requirements, decisions, architecture | ✅ Done (`docs/REQUIREMENTS.md`, `docs/ARCHITECTURE.md`) |
| Laravel 13 + React/TypeScript scaffold (same origin) | ✅ Done |
| Neon PostgreSQL: development, test and production branches, `pg_trgm` + `unaccent` | ✅ Done |
| Test isolation and database safety guard | ✅ Done (`docs/TESTING.md`) |
| Marketplace schema with database-enforced inventory rules | ✅ Done, migrated on development, test **and production** |
| Demo seed data (repeatable) | ✅ Done, seeded on development **and production** |
| Catalog API: listing, filters, product page, search suggestions | ✅ Done (`docs/API.md`) |
| Visual design requirements | ✅ Done: measured from eneba.com, approved (`docs/DESIGN.md`) |
| Frontend foundation, global search, store page, product page | ✅ Done |
| Authentication: register, log in, log out, account page | ✅ Done (`docs/AUTH.md`) |
| Cart, atomic checkout (simulated payment), demo key delivery, order history | ✅ Done (`docs/CHECKOUT.md`) |
| Homepage: banners, platform shortcuts, best sellers, deals; independent blocks; "See all" links from the backend | ✅ Done (`docs/HOMEPAGE.md`) |
| Deployment: Dockerfile, trusted proxies, production settings, GitHub, Render, production database | ✅ **Done and verified** (`docs/DEPLOYMENT.md`) |
| Product artwork: 34 AI-generated covers, manifest, `covers:sync`, lazy loading with placeholder fallback | ✅ **Done locally (day 4)**, not pushed; production still shows placeholders (`docs/ARTWORK.md`) |
| Product card quick actions: "Add to cart" (cheapest offer) and "View offers" on hover, focus and touch | ✅ **Done locally (day 4)**, not pushed (`docs/DESIGN.md` `ProductCard`) |
| Wishlist: hearts on covers and the product page, header counter, `/wishlist` page, saved per account | ✅ **Done locally (day 4)**, not pushed. **Needs a production migration** (`wishlist_items`) with approval (`docs/WISHLIST.md`) |
| Responsive header fix: no logo/search overlap at 1024–1180 px; overflowing nav links hidden whole and listed in Categories | ✅ **Done locally (day 4)**, not pushed (`docs/DESIGN.md` Header) |
| Product page: "Works on:" (verified devices per edition, from `devices` / `product_device`, sources in `docs/COMPATIBILITY.md`); publisher, developer, release date and genres once, in About, with genre links; activation facts stacked beside the cover under the title (like the reference) | ✅ **Done locally (day 4)**, not pushed. Needs a production migration and `compatibility:sync`, with approval |
| Checkout redesign: simplified checkout layout with logo and Cart → Payment → Get your product steps (Cart skipped for Buy now), order summary with artwork, seller, platform, region, quantity and price, confirmation page with the product and its keys | ✅ **Done locally (day 5)**, not pushed. No migration |
| Product details: original descriptions and features with Read more / Read less, System requirements (PC tabs for Windows / macOS / Linux, or console facts), all verified against official store pages and documented | ✅ **Done locally (day 5)**, not pushed. Needs a production migration and `catalog:sync-details`, with approval (`docs/PRODUCT_DETAILS.md`) |
| Favicon and browser branding: our marketplace mark as SVG icon (pixel-grid M, legible at 16 px), ICO (16/32/48) and 180 px Apple touch icon; theme colour | ✅ **Done locally (day 4)**, not pushed. No migration (`docs/DESIGN.md` §7) |
| Buy now on every offer (express checkout of that seller's offer; the cart is untouched), redesigned offer rows, compact seller profile bar | ✅ **Done locally (day 4)**, not pushed. No migration (`docs/CHECKOUT.md` § Buy now) |
| Seller profiles: `/sellers/{slug}` with avatar, rating, verified, member since, about, completed sales (from paid orders), offer counts; the store catalog scoped to the seller (their prices, stock, offers, faceted counts); seller links on product pages | ✅ **Done locally (day 4)**, not pushed. **Needs a production migration** (`sellers` columns) and `db:seed --class=SellerProfileSeeder` for the new seller data (only seller columns), with approval (`docs/SELLERS.md`) |
| Faceted filter counts: each group counts with the other groups' filters (OR within, AND between), zero options disabled unless selected, price range follows other filters, one counts query | ✅ **Done locally (day 4)**, not pushed. No migration (`docs/API.md` § Filter counts) |
| Store discount filter: All products / Any discount / 10% / 25% / 50% or more, server-side, in the URL, with counts; Winter Sale and Top deals link to it | ✅ **Done locally (day 4)**, not pushed. No migration; production needs only the planned `HomepageSeeder` step (`docs/API.md` § Discount) |
| Homepage banners: 4-slide hero carousel (arrows, dots, autoplay with pause, swipe), 2 secondary banners, responsive AI artwork, distinct platform icons with game counts | ✅ **Done locally (day 4)**, not pushed. **Needs a production migration** (`banners` columns) and `db:seed --class=HomepageSeeder`, with approval (`docs/HOMEPAGE.md`) |
| Account cart: signed-in carts on the server, guest cart merged at login, both restored at login, logout flushes then hides; desktop hearts revealed on hover/focus; product page heart beside the title | ✅ **Done locally (day 4)**, not pushed. **Needs a production migration** (`cart_items`) with approval (`docs/CHECKOUT.md`) |
| **Visual and catalog improvements** (planned below) | ⏭️ **In progress (day 4)** |
| README, final transcript export, reviewer access, submission | ⏳ Days 5–6 |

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
| `f09fe46` | Cart, checkout and order history |
| `0ddf3e3` | Homepage, description grammar, transcript personal-term redaction |
| `2bf6426` | Homepage "See all" links served by the backend |
| `2bf8f4c` | Dockerfile and production configuration for Render — **tag `v0.1.0`, first production release** |
| *(this commit)* | Day 3 checkpoint |

## Today (day 3): deployment

**Prepared:**
- **Multi-stage Dockerfile:** Node 24 builds the frontend; a pinned PHP 8.5 + nginx image (`serversideup/php`) runs
  Laravel as `www-data` on port 8080. On start it rebuilds Laravel's caches; it **never migrates automatically**.
- `.dockerignore` keeps `.env` files, Git history, tests, docs and transcripts out of the image.
- **Trusted proxies,** so Laravel sees HTTPS behind Render's load balancer (secure cookies work).
- **Login rate limit keyed per account.** Trusting proxy headers would otherwise have let a spoofed `X-Forwarded-For`
  reset it. A new test fails against the old key and passes with the fix.
- **Homepage "See all" links served by the backend** (block settings, same-site paths only).

**Published, each step with the owner's approval:**
1. **GitHub:** pushed `main` to a private repository after a full history scan (no credentials, `.env` files,
   transcripts or personal terms in any of the 15 commits; every commit uses the GitHub noreply address).
2. **Render:** Docker web service, Frankfurt, Free; environment variables entered only in the Render dashboard;
   health check `/up`.
3. **Production database (Neon production branch):**
   - **Verified first, read-only:** the settings file was `.env.production`; no config cache or overriding environment
     variables; a different host and Neon branch from development and test; TLS required; empty schema; the session
     was read-only.
   - **Migrated:** the schema fingerprint matches development and test exactly (`086ed14c816f1e14`, and a stricter one
     including every column and extension version).
   - **Seeded:** 38 products (37 listed), 5 sellers, 107 offers, 787 keys, 17 demo orders, 5 `@example.test` users,
     homepage blocks and banners.
   - `.env.production` was **deleted** afterwards; the credentials exist only in Render and Neon.

**Production testing:**

| Check | Result |
|---|---|
| `/up`, `/api/health` | ✅ 200; production environment, database ok, both extensions installed |
| Catalog, filters, product page, homepage blocks | ✅ Same behaviour as development |
| Search (exact, typos, accents, no match) | ✅ Identical results to development for every query |
| Error responses | ✅ No stack traces or server paths (`APP_DEBUG=false`) |
| Cookies and transport | ✅ Session cookie `Secure; HttpOnly; SameSite=Lax`; HSTS enabled |
| **Manual end-to-end test by the owner** | ✅ Registration, search, checkout, key delivery and order history all work |

## Current architecture (summary)

- **One Laravel 13 app** (PHP 8.5) serves the React 19 + TypeScript SPA (`resources/js`, Vite, Tailwind 4) and the REST
  API (`/api`) from the **same origin**.
- **PostgreSQL 18 on Neon** (AWS eu-central-1, Frankfurt), with separate branches:

  | Branch | Used by | Settings |
  |---|---|---|
  | development | local Herd | `.env` |
  | test | automated tests | `.env.testing` |
  | production | Render | Render dashboard only |

- **Local:** Laravel Herd serves `http://eneba-internship-2027.test` and runs `php artisan dev` (including Vite).
  Sessions and cache use files locally and the database in production.
- **Production:** one Docker container on Render (Frankfurt, free tier). Pushing to `main` **redeploys automatically**.
- **Data model** (`docs/ARCHITECTURE.md` §2): a product is one edition (game + platform + region); offers belong to
  fictional sellers; inventory is one row per fictional key; orders are only created paid; money is integer cents.
- **Rules PostgreSQL enforces:** CHECK constraints, a composite foreign key (a sold key belongs to an order item of the
  same offer), unique key codes, RESTRICT deletes, every foreign key indexed.
- **Search:** normalised titles; a word-prefix match or `pg_trgm word_similarity ≥ 0.55`.
- **Auth** (`docs/AUTH.md`): Sanctum cookie sessions with CSRF protection, session regeneration, per-account and per-IP
  rate limits, generic login errors.
- **Checkout** (`docs/CHECKOUT.md`): one transaction with `expected_total_cents`, `FOR UPDATE SKIP LOCKED` and an
  idempotency key backed by a unique constraint; payment is simulated.
- **Frontend** (`docs/DESIGN.md`): tokens measured from eneba.com, Metropolis and Lucide, our own components and
  placeholder covers, an error boundary.

## Test results

**PHP: 264 tests.** The last full run (day 5, after the checkout redesign) passed all 264 tests (8,537 assertions) against the
Neon test branch. A full run takes about 15 minutes.

| Suite | Covers |
|---|---|
| `Unit/TestDatabaseGuardTest` (18) | Tests can't reach the development or production database |
| `Feature/Database/InventoryConsistencyTest` (16) | Every database-enforced rule, each expecting a specific SQLSTATE |
| `Feature/Database/DemoSeederTest` (4) | Data variety, demo-order consistency, re-runs change nothing |
| `Feature/Api/CatalogApiTest` (17) | Filters, sorting, pagination, product page, 404s, validation, key-code exposure, N+1 guard, cheapest offer per card (ties, inactive offers, same as the product page) |
| `Feature/Api/SearchTest` (23) | Partial names, misspellings, accents and case, near misses, search with filters |
| `Feature/Api/AuthTest` (15) | Register, validation, login, rate limits (including spoofed IPs), generic errors, current user, logout |
| `Feature/Api/CheckoutTest` (19) | Quote, paid order and key delivery, stale prices, stock, no double sale, idempotency, declined payment, order ownership |
| `Feature/Api/CheckoutConcurrencyTest` (1) | Two real database sessions: SKIP LOCKED never shares or waits for a locked key |
| `Feature/Api/AccountCartTest` (14) | Account cart: guests 401, idempotent set/remove, quantity 1–10 (API and DB), unknown/unavailable offers, no prices stored, separate accounts, 20-line limit, merge (higher wins, idempotent, reports), checkout clears purchased lines (not on replay or failure) |
| `Feature/Api/AccountCartConcurrencyTest` (1) | Two real database sessions: a simultaneous add can't pass the 20-line limit |
| `Feature/Api/WishlistTest` (11) | Guests 401, save/list/remove, card format, idempotency and no duplicate rows, unknown and delisted products, account isolation, the 100-item limit, no N+1, user deletion |
| `Feature/Api/WishlistConcurrencyTest` (1) | Two real database sessions: a simultaneous save waits for the user lock and can't pass the limit |
| `Feature/BrandingTest` (2) | Icon links and theme colour on SPA routes; SVG palette, ICO sizes 16/32/48, Apple icon 180 × 180 |
| `Feature/Api/ProductDetailsTest` (6) | Every product covered with unique descriptions and features, requirements only for PC stores on verified platforms, console details for consoles, API shape, null for unlisted values, Xbox Play Anywhere without PC requirements, targeted sync (dry run, corrections, nothing else touched), fixed queries |
| `Feature/Api/CompatibilityTest` (8) | Compatibility data integrity and store consistency, API order, empty when unverified, sync re-runs and corrections, the targeted command touches only device tables, SellerProfileSeeder touches only seller fields, fixed queries |
| `Feature/Api/BuyNowTest` (8) | Buy now charges the chosen seller's price even when another is cheaper, leaves the cart untouched (also with the same offer in it), a cart checkout still clears lines, exactly one item and a valid quantity, login required, changed price and short stock refused, repeated key → same order |
| `Feature/Api/SellerTest` (11) | Profile and calculated statistics, sales after a checkout, unknown seller, realistic reviews, the seller-scoped listing (their price, discount, stock, offer), exclusions, filters, sort, paging, scoped facets, product page links, one query |
| `Feature/Api/FacetTest` (20) | Every count equals the results of applying it (7 filter combinations), price range ignores its own selection, OR within and AND between groups, no double counting across genres, zero counts listed, a fixed number of queries, validation like the listing |
| `Feature/Api/DiscountFilterTest` (27) | Discount formula edge cases (9.4/9.5/24.5/49.5%, equal price, unavailable), each option against the cards, boundary fixtures, badge and filter agreement, every other filter and sort, paging, validation (6 invalid values), counts, homepage links |
| `Feature/Api/BannersTest` (8) | Hero and side banners with their content, image variants and files, no image fallback, database checks, re-seeding, copy accuracy against the catalog |
| `Feature/Api/HomeTest` (9) | Layout and its endpoints, block order and visibility, banner schedule, best sellers, deals, same-site "See all" links |
| `Feature/Database/CoversTest` (16) | Cover files are 450 × 600 WebP and nothing unlisted ships, manifest validation (8 invalid cases), seeder applies covers (shared covers, delisted product keeps the placeholder), API and cart return covers, `covers:sync` dry run, targeted and idempotent update, refuses unknown slugs and missing files |
| `Unit/SeedDescriptionTest` (6) | Description grammar for every demo product |
| Examples (2) | App boots, SPA route |

**Browser checks** (headless Edge, desktop 1440 px, tablet and mobile 390 px): shell and search, store and product,
auth, cart and checkout, homepage. All pass with no unexpected console errors; the auth, shell and store suites were
re-run after the deployment changes. **Covers (day 4, 16 checks):** lazy loading (nothing more than about 1,300 px below
the fold is fetched early), every card loads its artwork, eager high-priority cover on the product page, placeholder
fallback in the same frame when an image is blocked, search and cart thumbnails, mobile rows, CLS 0.0007, no console
errors. **Card actions (day 4, 36 checks):** hover and keyboard reveal (Tab order title → Add to cart → View offers, focus ring,
the card never scrolls), text stays visible, no size or position change, animated 300 ms slide, instant under reduced
motion, Add to cart adds the product page's best offer with no API request, View offers, cover and price clicks, out
of stock, search results, homepage rails, no nested controls, phone icon button and row taps, touch tablet. The scripts
live outside the repository (session scratchpad). **Wishlist (day 4, 51 checks):** see `docs/WISHLIST.md` § Tests. **Account cart (day 4, 31 checks):** see `docs/CHECKOUT.md` § Verification. **Homepage banners (day 4, 40 checks):** see `docs/HOMEPAGE.md` § Verification. **Checkout layout (day 5, 18 checks):** see `docs/CHECKOUT.md` § Verification. **Product details (day 5, 15 checks):** see `docs/PRODUCT_DETAILS.md` § Tests. **Favicon (day 4, 14 checks):** head tags on five routes (incl. an unknown URL), files served as images, decoded sizes, ICO entries, rendered 16 px pixels (dark M with an open V, bright diamond, transparent corners). **Product page layout, "Works on" and About (day 4, 47 checks):** see `docs/COMPATIBILITY.md` § Tests. **Buy now (day 4, 25 checks):** see `docs/CHECKOUT.md` § Buy now. **Seller profiles (day 4, 20 checks):** see `docs/SELLERS.md` § Tests. **Faceted counts (day 4, 18 checks):** every count matches the API with no filters, Steam, genres, a price range; own-group counts unchanged; zero options disabled; a count equals the results of clicking it; OR within a group; no duplicates; selected zero options stay usable and removable; stale counts never disable options while loading; price hint; native disabled inputs; phone drawer. **Header (day 4):** every 20 px from 320 to 1920 px, guest and signed in. **Discount filter (day 4, 28 checks):** options and counts match the API, each option against the URL, results and cards, back button, keyboard, "All products", chip, a shared URL with search, platform, sort and page, other filters, invalid and valid values on both sides, homepage links, the phone drawer.

## Important decisions

All are recorded in `docs/REQUIREMENTS.md` (D1–D11), `docs/ARCHITECTURE.md`, `docs/DESIGN.md`, `docs/AUTH.md`,
`docs/CHECKOUT.md` and `docs/DEPLOYMENT.md`. The key ones:

1. **Depth over breadth.** Checkout reliability, search quality and visual fidelity; an understandable architecture.
2. **Single repository, same origin.** No CORS, and secure cookie sessions.
3. **Checkout is one simulated payment action** inside one transaction.
4. **Placeholder images.** No Eneba or third-party assets; our own wordmark, "demo" tags and a notice.
5. **Credentials never in Git or chat.** Test output is filtered, because Laravel's database errors include the host.
6. **Production changes need explicit approval:** pushing, deploying, migrating and seeding. The container never
   migrates on its own.

## Plan for day 4: visual and catalog improvements

Agreed scope. **Each item must work end to end:** no placeholder buttons or decorative features without a function.

| Item | Scope | Notes |
|---|---|---|
| **Seller profiles** ✅ | A seller page (`/sellers/{slug}`): name, rating, sales count, member since, their offers; seller names on product pages link to it | Done locally (`docs/SELLERS.md`) |
| **Product images** ✅ | Original AI-generated covers (ChatGPT image generation) for all 34 games, served as WebP from `public/covers` | Done locally (`docs/ARTWORK.md`). **Before the public release:** review the flagged artwork (below). **To go live (with approval):** push, then `covers:sync` on production |
| **Promotional banners** ✅ | Richer homepage banners closer to Eneba's hero carousel (artwork, call to action, slide controls, autoplay that pauses on hover/focus and respects reduced motion) | Done locally (`docs/HOMEPAGE.md` § Banners). The Winter Sale banner opens the discount filter |
| **Product card hover actions** ✅ | On hover/focus: quick "Add to cart" (cheapest offer) and "View offers" | Done locally: Eneba-style slide-up panel, keyboard focus reveals it, touch shows it always, phones get an icon button; `cheapest_offer_id` in list items, so no extra requests |
| **Favicon and app icons** | Our own icon (not Eneba's), `apple-touch-icon`, theme colour | |
| **Other UI polish** | Spacing and typography review against `docs/DESIGN.md`, loading skeletons, empty states, mobile details | Re-run the browser suites after each change |

**Also done on day 4:** the wishlist (owner request; `docs/WISHLIST.md`).

**Order:** decide the image licensing approach → product images → product card hover actions → banners → seller
profiles → favicon and polish. Commit after each item; push and redeploy only with approval.

## Remaining assignment requirements

- **README:** setup, architecture, scope decisions and limitations, AI usage, how to run the tests.
- **Reviewer access:** make the GitHub repository public or invite reviewers.
- **Transcripts:** final export, owner review, then decide how to submit them (they stay private until then).
- **Submission** before 7 December, after waking the Render service so reviewers don't wait.

**Flagged artwork (review before the public release):** 13 covers show real logos, brand names, text or clearly
official characters, and 6 more are recognisable. The full list, and the options (regenerate, or fall back to the
placeholder), are in `docs/ARTWORK.md` § "Flagged artwork". The owner decided on 2 December 2026 to integrate them
for development now and review them before release.

- **Replace (logos, brand names or text):** `gran-turismo-7`, `the-legend-of-zelda-tears-of-the-kingdom`,
  `pokemon-scarlet`, `pokemon-violet`, `hogwarts-legacy`, `ea-sports-fc-25`.
- **Replace (official characters or designs):** `hollow-knight`, `okami-hd`, `halo-infinite`, `god-of-war-ragnarok`,
  `horizon-forbidden-west`, `super-mario-bros-wonder`, `mario-kart-8-deluxe`.
- **Owner's call:** `the-witcher-3-wild-hunt`, `assassins-creed-mirage`, `hades`, `resident-evil-4`, and mildly
  `sekiro-shadows-die-twice` and `elden-ring`.
- **README:** include the AI-generated artwork disclosure drafted in `docs/ARTWORK.md`.

**Small open items:**
- Leftover check data in development (safe to leave): inactive "Checkout Race Check" fixture products and
  `e2e-…@example.test` users with orders.
- Free tier: Render sleeps after about 15 minutes idle (first request 30–60 s); Neon pauses idle compute.

## Next production deploy (each step needs approval)

Targeted steps only. **CatalogSeeder is not run on production**, so existing orders, offers, inventory and sold keys
stay untouched.

1. Push. Render rebuilds the image, including `public/covers` and `public/banners`.
2. `php artisan migrate`: wishlist_items, cart_items, the banner columns, the seller columns, devices,
   product_device, the product detail columns and system_requirements.
3. `php artisan covers:sync`: product image columns only (`docs/ARTWORK.md`).
4. `php artisan db:seed --class=HomepageSeeder`: only `home_blocks` and `banners` (`docs/HOMEPAGE.md`).
5. `php artisan db:seed --class=SellerProfileSeeder`: only seller rating, review count, verified, member since and
   about (`docs/SELLERS.md`).
6. `php artisan compatibility:sync`: only `devices` and `product_device` (`docs/COMPATIBILITY.md`).
7. `php artisan catalog:sync-details`: only `products.description`, `features`, `console_details` and
   `system_requirements` (`docs/PRODUCT_DETAILS.md`).

Each step that writes has a dry run or is idempotent. Follow the `.env.production` procedure in `docs/DEPLOYMENT.md`
and delete the file afterwards.

## Resuming safely

- Start Claude Code **from the repository root** so the session is saved with the others (`docs/TRANSCRIPTS.md`).
- Herd must be running: check `http://eneba-internship-2027.test/api/health`.
- Run `php artisan test` before changing anything. Expect **247** passing tests.
- Check the live site: `https://eneba-internship-2027.onrender.com/api/health`.
- Never paste connection strings into chat. Filter database test output (see `docs/TESTING.md`).
- **Production database:** only with explicit approval. Recreate `.env.production` (gitignored) for the approved step,
  verify the branch read-only first (`docs/DEPLOYMENT.md`), and delete it afterwards.
- Export transcripts at the end of each day: `node scripts/export-transcripts.mjs`.
