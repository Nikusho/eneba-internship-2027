# Progress

Checkpoint on **6 December 2026**. **The submission website is Nevio** at <https://nevio-marketplace.onrender.com> (Render service
`nevio-marketplace`, final application version **`88e5890`**, Auto-Deploy **Off**), on the Neon production database.
Every migration and data step is applied and verified, the final security review is done and its one finding fixed and
deployed, and the owner has checked the site by hand. The original `eneba-internship-2027.onrender.com` service is
**suspended**. **Not yet tagged**; the repository is still private and the transcript export is pending. Deadline:
**7 December 2026**. Read this first when resuming. Details live in the linked docs.

## Release checkpoint (5 December 2026)

**Done, in order** (each step approved by the owner, verified read-only before and after; runbook `docs/RELEASE.md`):

| # | Step | Result |
|---|---|---|
| 1 | Version constraints aligned with the lock files | PHP `^8.4.1`, Node `>=22.22.0`; no package changed |
| 2 | Unpublished history cleanup (withdrawn artwork) | Rehearsed in a separate copy, then applied; mapping in `docs/HISTORY.md`; private backup ref and bundle kept |
| 3 | Render Auto-Deploy | **Off** (stays off until the release is tagged) |
| 4 | Credential rotation on v0.1.0 | Production database role password reset and new `APP_KEY` (option B: everyone signed out), applied with Save and deploy; v0.1.0 verified healthy afterwards |
| 5 | Production identity and backups | Read-only identity check passed; Neon snapshot `pre-v0.2.0` and branch `backup-pre-v0.2.0` (owner); restore point 2026-12-04 20:27:48 UTC |
| 6 | 8 additive migrations | All applied (18/18); existing data and checksums identical; v0.1.0 kept working |
| 7 | Push `main` | Fast-forward `6fc748a..a014acd`, pre-push guard passed; repository still **private**; CI green (27 s) with two Node.js 20 deprecation warnings |
| 8 | Manual Deploy of `a014acd` | Live in 55 s; status-only health, CSP, Permissions-Policy and HSTS verified; read-only CSP browser check with a control |
| 9 | `covers:sync` | 20 products get the 18 kept covers; 17 keep the placeholder (ran twice by mistake; the second run was a no-op) |
| 10 | `HomepageSeeder` | 3 blocks, 6 banners (4 hero, 2 side) with artwork; all links lead to results |
| 11 | `SellerProfileSeeder` | 5 sellers: member since, about, realistic review counts |
| 12 | `compatibility:sync` | 8 devices, 61 links, 38 products; "Works on" correct for all 37 active products |
| 13 | `catalog:sync-details` | 38 descriptions, 145 features, console details for 16 products, 58 requirement rows for 22 PC products |
| 14 | Device position fix (`b6be8a9`) | Plain loop in `Compatibility::sync()`, a device check in the dry run independent of links, 5 regression tests (reproduced first) |
| 15 | Nevio branding (`aaf3fb1`, docs `b6c1848`) | Variant A (yellow → teal diamond, geometric N), "nevio" wordmark without a tag, icons via `npm run icons`, titles and metadata, tagline, Nevio disclaimer; README screenshots retaken |
| 16 | Final regression (local) | **PHP 308 tests, 9,124 assertions; 17 browser suites passing** (order-keys in both modes; CSP 8/8 on the built app with `public/hot` moved aside and restored) |
| 17 | Push `main` | Fast-forward `a014acd..b6c1848` after a pre-push review (no secrets, private data or withdrawn artwork; guard active); CI green (23 s) |
| 18 | New Render service `nevio-marketplace` | Created by the owner (fresh `APP_KEY`, same production `DB_URL`, Auto-Deploy Off, build context `.`); `b6c1848` live; read-only checks: health, branding, headers, cookies, catalogue identical to the old service; favicon 20/20, covers-browser 16/16, home-banners 40/40, seller 20/20, details 15/15, product-page 47/47, CSP check of 12 pages with a control |
| 19 | Device position correction on production | Dry run "7 devices, 0 products"; `compatibility:sync` once: "Updated 7 devices."; positions 1–8, 61 links unchanged, dry run afterwards 0/0, integrity identical, "Works on" 37/37 in order on both services, product-page 47/47 |
| 20 | Manual production verification on Nevio (owner) | All nine checks passed: login, wishlist, cart, simulated checkout, Display key, Copy, order history, logout and login again |
| 21 | Cross-origin register/login fix (`88e5890`, found in the security review) | `RequireFrontendSession` on register and login: requests without our frontend's session get 419 before any password check, account creation or rate-limit count (`docs/AUTH.md` § Cross-origin requests). 11 regression cases written first (10 failed: account created then 500, password checked, 422 instead of 419). PHP **319 tests, 9,221 assertions**; wishlist, account-cart, checkout, buynow, order-keys (both modes) and logout browser suites passing |
| 22 | Push, CI and deploy of `88e5890` | Fast-forward `78d1729..88e5890`; CI green (22 s); Manual Deploy of `nevio-marketplace` (live in 36 s) |
| 23 | Production security verification (read-only) | Health ok; login from a foreign origin, a foreign Referer, a lookalike host, `Origin: null` or with no headers → 419 `session_expired` without a session cookie; same-origin login without a CSRF token → 419; signed-out orders, cart, wishlist, checkout → 401; security headers, `nevio-session` cookie flags, Nevio title and favicon, 37 products (20 covers, 17 placeholders), search, 6 banners unchanged |
| 24 | Original service suspended (owner) | `eneba-internship-2027.onrender.com` answers 503 "Service Suspended" (not deleted); Nevio healthy |
| 25 | Final production baseline (read-only, 6 December) | Production branch, read-only session, write refused, 18/0 migrations. Users 7, products 38, sellers 5, offers 107, **orders 21, order items 25, keys 760 / 27 / 787**, banners 6, home blocks 3; key signature `0a0b641ff392`, price signature `575a5794b0e7` unchanged. The only change since row 19 is the owner's manual test order (one item, one key). `.env.production` deleted |

- **Integrity:** after every step, the order, order item and key counts and the key-assignment and offer-price
  checksums were compared with the baseline. The only change was the owner's own manual test purchase (2 items,
  keys displayed), confirmed and adopted as the new baseline: 20 orders, 24 order items, keys 761 available / 26 sold.
- **Browser suites run read-only against production:** favicon 14/14, covers-browser 16/16, home-banners 40/40,
  seller 20/20, details 15/15, product-page 47/47, plus a read-only CSP check of 12 pages. Writing suites never run
  against production.
- **Inactive product** (Halo: The Master Chief Collection) stays hidden: 404, not listed, not searchable.
- **`.env.production` was deleted** at the end of the day; recreate it only for an approved production step.
- **Device positions, fixed:** `compatibility:sync` used to store every device with display position 1 (an arrow
  function incremented a copy of the counter). Fixed in `b6be8a9` and corrected on production on 5 December
  (`docs/COMPATIBILITY.md`).
- **Final baseline (6 December):** 21 orders, 25 order items, keys 760 / 27 / 787 (row 25). The owner's manual
  verification added exactly one order; offers and prices are unchanged.

## Remaining tasks (6 December 2026, in order; each production step needs the owner's approval)

1. ✅ **Device position fix** (done locally, 5 December): one isolated commit (plain loop in `Compatibility::sync()`), a dry run that reports
   devices whose name or position differs, regression tests (positions 1–8, corruption detected and repaired, API
   order follows position, device tables only).
2. ✅ **Nevio branding with the geometric N logo** (done locally, 5 December; variant A, no DEMO tag): replace the marketplace name and mark (header, checkout header,
   favicon, Apple touch icon, page titles, README); scope to be proposed before implementing.
3. ✅ **Final regression testing:** PHP 308 tests, 9,124 assertions; 17 browser suites passing. After the security
   fix: PHP **319 tests, 9,221 assertions**, and the six sign-in browser suites passing again.
4. ✅ **GitHub push and CI verification:** `b6c1848`, then the security fix `88e5890`, both CI green.
5. ✅ **Final Render deployment and device position correction:** the new `nevio-marketplace` service, then
   `compatibility:sync` on production (7 devices).
6. ✅ **Production verification and security review:** read-only checks and the owner's nine manual checks on Nevio;
   the security review (history scan, headers, audits) and its one finding fixed and deployed (`88e5890`, rows 21–23);
   the original service **suspended** (row 24); the final baseline recorded (row 25). Optional, after submission:
   re-enabling Auto-Deploy, deleting the Neon backup branch and snapshot.
7. **Release tagging:** `v0.2.0` on the deployed commit, pushed on purpose.
8. **Complete AI conversation export and submission:** ✅ exporter extended to every subagent transcript; redacted
   export with images omitted and a redaction report in `export-2026-12-06/submission/` (outside the repository),
   all 17 transcripts verified. The ChatGPT conversations are not submitted (owner's decision: private and
   confidential; their use is disclosed in the README). Still open: a final re-export just before submission; then the final pre-publication check,
   the owner makes the repository public, and the submission (GitHub link, live URL, conversation history) before
   7 December.

**Maintenance, not blocking:** GitHub Actions Node.js 20 deprecation warnings; duplicate security headers (nginx and
Laravel); `product-page` browser suite should report a missing "Works on" section instead of crashing.

## Where we are

**Since 5 December 2026 every row below marked "Done locally, not pushed" is deployed to production (v0.2.0 code,
commit `a014acd`), with its migration and data step applied.** The table is kept as the feature history.

**The marketplace is live as Nevio** at <https://nevio-marketplace.onrender.com> (Render, Frankfurt, free tier, commit `88e5890`). Until
5 December it ran at `https://eneba-internship-2027.onrender.com`, first from release tag **`v0.1.0`** (commit
`2bf8f4c`) and then the v0.2.0 code (`a014acd`); that service is now suspended. The code is on GitHub at `Nikusho/eneba-internship-2027` (private for now).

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
| Product artwork: AI-generated covers, manifest, `covers:sync`, lazy loading with placeholder fallback. After the IP review (day 7), 18 covers kept and 16 withdrawn (17 products use the placeholder) | ✅ **Done locally (days 4 and 7)**, not pushed; production still shows placeholders (`docs/ARTWORK.md`) |
| Product card quick actions: "Add to cart" (cheapest offer) and "View offers" on hover, focus and touch | ✅ **Done locally (day 4)**, not pushed (`docs/DESIGN.md` `ProductCard`) |
| Wishlist: hearts on covers and the product page, header counter, `/wishlist` page, saved per account | ✅ **Done locally (day 4)**, not pushed. **Needs a production migration** (`wishlist_items`) with approval (`docs/WISHLIST.md`) |
| Responsive header fix: no logo/search overlap at 1024–1180 px; overflowing nav links hidden whole and listed in Categories | ✅ **Done locally (day 4)**, not pushed (`docs/DESIGN.md` Header) |
| Product page: "Works on:" (verified devices per edition, from `devices` / `product_device`, sources in `docs/COMPATIBILITY.md`); publisher, developer, release date and genres once, in About, with genre links; activation facts stacked beside the cover under the title (like the reference) | ✅ **Done locally (day 4)**, not pushed. Needs a production migration and `compatibility:sync`, with approval |
| Reproducible tests: all 17 browser suites in `tests/Browser` with a shared helper (configurable URL and browser, no machine paths, navigation waits instead of fixed sleeps), `npm run test:browser`, a stock fixture guarded to the declared development database, lightweight GitHub Actions (types, build, Pint, audits; no database credentials), Pint applied to the whole codebase | ✅ **Done locally (day 6)**, not pushed (`docs/TESTING.md`) |
| Security hardening: logout revocation (separate commit), CSP and Permissions-Policy (browser-verified), a general 240/min API limit on top of the per-endpoint limits, a status-only public health endpoint, patched `sharp` (0.35.6, byte-identical image output), a credential rotation plan | ✅ **Done locally (day 5)**, not pushed. Needs the `revoked_sessions` migration (`docs/AUTH.md`, `docs/DEPLOYMENT.md` § Credential rotation plan) |
| Order keys: hidden until "Display key" (owner-only POST endpoint, first reveal recorded per key, no-store), reliable Copy (fallback for plain HTTP, visible success/failure), platform activation steps, one shared order line on the confirmation and the order page, history thumbnails; rate limits isolated per endpoint | ✅ **Done locally (day 5)**, not pushed. **Needs a production migration** (`product_keys.revealed_at`) (`docs/CHECKOUT.md` § Key reveal) |
| Checkout redesign: simplified checkout layout with logo and Cart → Payment → Get your product steps (Cart skipped for Buy now), order summary with artwork, seller, platform, region, quantity and price, confirmation page with the product and its keys | ✅ **Done locally (day 5)**, not pushed. No migration |
| Product details: original descriptions and features with Read more / Read less, System requirements (PC tabs for Windows / macOS / Linux, or console facts), all verified against official store pages and documented | ✅ **Done locally (day 5)**, not pushed. Needs a production migration and `catalog:sync-details`, with approval (`docs/PRODUCT_DETAILS.md`) |
| Favicon and browser branding: the Nevio mark (since 5 December; before that an M) as SVG icon (pixel-grid N, legible at 16 px), ICO (16/32/48) and 180 px Apple touch icon; theme colour | ✅ **Done locally (day 4)**, not pushed. No migration (`docs/DESIGN.md` §7) |
| Buy now on every offer (express checkout of that seller's offer; the cart is untouched), redesigned offer rows, compact seller profile bar | ✅ **Done locally (day 4)**, not pushed. No migration (`docs/CHECKOUT.md` § Buy now) |
| Seller profiles: `/sellers/{slug}` with avatar, rating, verified, member since, about, completed sales (from paid orders), offer counts; the store catalog scoped to the seller (their prices, stock, offers, faceted counts); seller links on product pages | ✅ **Done locally (day 4)**, not pushed. **Needs a production migration** (`sellers` columns) and `db:seed --class=SellerProfileSeeder` for the new seller data (only seller columns), with approval (`docs/SELLERS.md`) |
| Faceted filter counts: each group counts with the other groups' filters (OR within, AND between), zero options disabled unless selected, price range follows other filters, one counts query | ✅ **Done locally (day 4)**, not pushed. No migration (`docs/API.md` § Filter counts) |
| Store discount filter: All products / Any discount / 10% / 25% / 50% or more, server-side, in the URL, with counts; Winter Sale and Top deals link to it | ✅ **Done locally (day 4)**, not pushed. No migration; production needs only the planned `HomepageSeeder` step (`docs/API.md` § Discount) |
| Homepage banners: 4-slide hero carousel (arrows, dots, autoplay with pause, swipe), 2 secondary banners, responsive AI artwork, distinct platform icons with game counts | ✅ **Done locally (day 4)**, not pushed. **Needs a production migration** (`banners` columns) and `db:seed --class=HomepageSeeder`, with approval (`docs/HOMEPAGE.md`) |
| Account cart: signed-in carts on the server, guest cart merged at login, both restored at login, logout flushes then hides; desktop hearts revealed on hover/focus; product page heart beside the title | ✅ **Done locally (day 4)**, not pushed. **Needs a production migration** (`cart_items`) with approval (`docs/CHECKOUT.md`) |
| **Visual and catalog improvements** (planned below) | ✅ Done (days 4–5) and deployed |
| README | ✅ **Done locally (day 7)** (`README.md`) |
| Final transcript export, reviewer access, submission | ⏳ 5 December (§ Remaining tasks) |

## Day 6 checkpoint (4 December 2026)

**State:** working tree clean; 28 local commits not pushed; production unchanged (`v0.1.0`, untouched since day 3).

**Done on days 5–6, after the day 5 checkpoint** (all local, tested, documented):

| Work | Commit(s) |
|---|---|
| Assignment audit, requirements traceability (`docs/TRACEABILITY.md`; original text kept privately) | `c060b6a` |
| Display key (no codes before an explicit reveal, first reveal recorded), reliable Copy, activation steps, shared order line; isolated rate-limit counters | `c060b6a` |
| Logout can't be undone by in-flight requests (server-side session revocation; cleared private data; other tabs signed out) | `d8dbd1d` |
| Security hardening: CSP, Permissions-Policy, 240/min API limit, status-only health, patched `sharp`, credential rotation plan | `619da79` |
| Browser-test stock fixture keeping designed out/low stock; guarded to the declared development database | `3deef96`, `f45877f` |
| Pint formatting (separate commit) | `a8a1eab` |
| Reproducible browser suites in `tests/Browser`, `npm run test:browser`; lightweight GitHub Actions without database credentials | `f45877f`, `00bffb5` |
| Browser runner can't run writing suites against production | *(this commit)* |

**Test results (4 December 2026):**
- **PHP:** 301 tests, 9,051 assertions, all passing.
- **Browser:** `npm run test:browser` passed all 17 suite runs (order-keys in both modes, about 450 checks). The CSP
  suite passed 8/8 on the built app.
- **CI checks run locally:** type check, build, Pint, npm and composer audits, all clean. The workflow itself runs
  only after a push.

**History preserved:** the raw session, including all subagent transcripts, is snapshotted in
`~/eneba-internship-transcripts/raw/snapshots/2026-12-04-day6/` (checksums; notes in `SNAPSHOTS.md`).

## Day 7: release preparation (4 December 2026)

| Work | Status |
|---|---|
| Artwork IP review: 16 covers withdrawn (placeholders instead of regenerated art, a deliberate scope decision), 18 kept byte-identical; `covers:sync` resets withdrawn covers; dev database synced (17 products) | Done locally |
| README: overview, features, stack, architecture, installation, database isolation, testing, decisions and scope, security, limitations, AI usage, artwork disclosure, live URL | Done locally |
| README refinements: no absolute guarantees (how constraints, the transaction and row locking prevent double-selling), Laravel 13's same-origin request forgery check, search extensions wording, verified minimums (PHP 8.4.1+ from the locked Symfony 8 packages, Node 22.22+ from React Router), three screenshots in `docs/screenshots/` (local build, throwaway account, fictional key, no personal data) | Done locally |
| Browser suites updated: `covers-browser` checks listed products show artwork and the others the placeholder; `card-actions` waits for the cards instead of a fixed 2.5 s after clearing the cart (failed while the Vite dev server was running) | Done locally |
| Version metadata aligned with the locked dependencies: `composer.json` requires PHP `^8.4.1` (was `^8.3`; lock `platform` and `content-hash` refreshed, all 111 package versions unchanged); `package.json` declares `engines.node >=22.22.0` (lock root entry only) | Done locally |
| Unpublished history cleanup (withdrawn images out of every published commit): commits after `6fc748a` rewritten once, covers only; authors, dates and messages kept; mapping in `docs/HISTORY.md` | Done (rehearsed and verified in a separate repository copy first) |

**Test results (day 7):** PHP 303 tests, 9,079 assertions, all passing. Browser: favicon 14/14, covers-browser 16/16,
home-banners 40/40, card-actions 38/38, product-page 47/47, details 15/15, facet 18/18, seller 20/20, checkout 18/18, buynow 25/25, order-keys 18/18 in both modes, csp 8/8 (built
app, `public/hot` moved aside and restored byte-identical). All links in the README and `docs/` resolve.

## Release preparation (priority order; each step needs the owner's approval)

**Status 5 December 2026:** steps 1–5 below are done (see § Release checkpoint); the rest continues as § Remaining
tasks.

1. **Artwork review:** ✅ done locally on day 7. 16 covers withdrawn (placeholders), 18 kept byte-identical,
   `covers:sync` resets withdrawn covers (`docs/ARTWORK.md` § Artwork review). The one-time cleanup of the unpublished
   history is done too, so no commit we publish contains a withdrawn image (`docs/HISTORY.md`, old-to-new commit IDs).
2. **README:** ✅ done locally on day 7 (`README.md`). Originally planned contents:
   - setup and how to run the tests (link `docs/TESTING.md`);
   - architecture, scope decisions and justifications (link `docs/TRACEABILITY.md`);
   - known limitations (simulated payment, fictional plaintext keys, free-tier cold starts);
   - AI usage, and the AI artwork disclosure from `docs/ARTWORK.md`.

   It must not quote the original assignment text.
3. **Database backup verification:** procedure prepared (`docs/RELEASE.md` § 1): Free plan gives a 6-hour instant
   restore window and 1 snapshot (root branch only); plus a `backup-pre-v0.2.0` branch right before migrating. The
   owner confirms the branch layout in the Neon console.
4. **Production deployment** (`§ Next production deploy` below):
   1. turn Auto-Deploy off;
   2. `.env.production` for this step only, with read-only checks and `migrate:status`;
   3. the 8 additive migrations;
   4. push;
   5. Manual Deploy;
   6. the targeted data commands (dry runs first);
   7. delete `.env.production`;
   8. tag `v0.2.0`.
5. **Production verification:** read-only checks (health, catalogue, search, product pages, headers). Then, only
   with approval, one throwaway purchase in the browser (never with the test runner, which refuses production).
6. **Credential rotation** (`docs/DEPLOYMENT.md` § Credential rotation plan): the production database role and
   `APP_KEY` (option B: no previous key, everyone signed out); the owner changes the values. **Decided 4 December:
   before deploying v0.2.0**, on v0.1.0, then verify v0.1.0 still works (`docs/RELEASE.md` § 5, step 3).
7. **Final security review before going public:**
   - a whole-history secret scan;
   - `.env*` untracked;
   - a review of the CI workflow;
   - re-enable Auto-Deploy if wanted.
8. **Final transcript export:**
   - main conversation and every subagent transcript, as Markdown, with redacted submission copies;
   - verify the redaction (`docs/TRANSCRIPTS.md`; the exporter still needs subagent support);
   - keep the raw originals private.
9. **Reviewer access and submission:**
   - make the repository public (or invite reviewers);
   - wake the Render service;
   - send the GitHub link, the URL and the transcripts before 7 December.

**Maintenance (after the release, not blocking):** the first CI run on GitHub (`a014acd`, 5 December 2026) passed
both jobs in 27 s, with two Node.js 20 deprecation warnings from the GitHub Actions used (`actions/checkout@v4`,
`actions/setup-node@v4`, `shivammathur/setup-php@v2`). Update them to releases that run on a newer Node.js runtime,
then confirm CI is still green.

**Maintenance (found during the v0.2.0 deploy checks, not blocking):**
- Production sends `X-Frame-Options`, `X-Content-Type-Options` and `Referrer-Policy` twice with identical values:
  once from the `serversideup/php` image (nginx) and once from our Laravel middleware. Harmless, but one source
  should be dropped.
- `tests/Browser/product-page.test.mjs` crashes (instead of reporting a failure) when a product has no "Works on"
  section, as on production before `compatibility:sync`. Make the layout check report a missing section clearly.

## Day 4–5 checkpoint (3 December 2026)

**State:** working tree clean; 19 local commits not pushed; production unchanged (`v0.1.0`). Nothing is deployed and
the production database has not been touched since day 3.

**Completed since `v0.1.0`** (all local, each tested and documented):

| Feature | Commit(s) | Doc |
|---|---|---|
| Transcript personal-term redaction fix | `831f205` | `docs/TRANSCRIPTS.md` |
| Original AI-generated covers (WebP), `covers:sync` | `052e999` | `docs/ARTWORK.md` |
| Product card quick actions (Add to cart, View offers) | `078e269`, `7b7b22f` | `docs/DESIGN.md` |
| Wishlist (hearts, page, counter, per account) | `b18943f` | `docs/WISHLIST.md` |
| Account cart (saved per account, guest merge) | `01ee709` | `docs/CHECKOUT.md` |
| Homepage banners with artwork | `9081368` | `docs/HOMEPAGE.md` |
| Discount filter | `0a3865d` | `docs/API.md` |
| Header fix (1024–1180 px) and faceted filter counts | `4419a19`, `fdc01a4` | `docs/DESIGN.md`, `docs/API.md` |
| Seller profiles and seller-scoped catalogue | `b53428c`, `040976d` | `docs/SELLERS.md` |
| Buy now on every offer (express checkout), new offer rows | `a2b5e47` | `docs/CHECKOUT.md` |
| Verified "Works on" device compatibility; details in About | `7b31d17` | `docs/COMPATIBILITY.md` |
| Product facts and "Works on" beside the cover | `b44f1fc` | `docs/DESIGN.md` |
| Favicon, SVG icon, Apple touch icon | `c57d005` | `docs/DESIGN.md` §7 |
| Original descriptions and verified system requirements | `f5f0097` | `docs/PRODUCT_DETAILS.md` |
| Checkout layout with steps, richer summary and confirmation | `a2701c7` | `docs/CHECKOUT.md` § Layout |

**Test results (last full runs, 3 December 2026):**

- **PHP:** 264 tests, 8,537 assertions, all passing (Neon test branch, about 16 minutes).
- **Browser suites:** all passing on their latest runs:
  - product page 47, product details 15, checkout 18, Buy now 25, account cart 31, wishlist 51, sellers 20,
    facets 18, discount 28, homepage banners 40, card actions 38, covers 16, favicon 14;
  - header: every 20 px from 320 to 1920 px, passing on day 4 (the site header hasn't changed since).
- **Repeatable since day 6:** the browser suites are in `tests/Browser` (`npm run test:browser`); the original
  scratchpad versions stay archived in `~/eneba-internship-browser-tests/`.
- **Not checked:** the favicon in a real (non-headless) browser tab.

**Known limitations:**

- **Payments** are simulated, and keys are fictional demo codes (by design, decision D6).
- **The order confirmation** shows artwork, platform and region from the *current* product. Title, seller and prices
  are the snapshot taken at purchase.
- **Product data** was checked on 2–3 December 2026 against official pages; stores change their listings over time.
  - Xbox editions show no PC requirements, because xbox.com doesn't publish them.
  - Halo: The Master Chief Collection is inactive in the demo catalogue.
- **Browser scripts:** resolved on day 6 (repository suites, configurable URL and browser, controlled stock).
- **Free tier:** Render sleeps after about 15 minutes idle, and Neon pauses idle compute.
- **Flagged artwork:** resolved on day 7. 16 covers withdrawn, their 17 products show the placeholder (`docs/ARTWORK.md`).

**History preserved:**

- **Transcripts:** the full session JSONL and session files are snapshotted, unredacted and private, in
  `~/eneba-internship-transcripts/raw/snapshots/2026-12-03/` (checksums in `SHA256SUMS`, notes in `SNAPSHOTS.md`).
  The 1 December export is unchanged.
- **Browser scripts:** together with the Steam research data, in `~/eneba-internship-browser-tests/`.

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
| `6fc748a` | Day 3 checkpoint (last commit on GitHub) |
| `831f205` … `a2701c7` | Days 4–5, local only: see the checkpoint table above |
| *(this commit)* | Day 5 checkpoint |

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
| `/up`, `/api/health` | ✅ 200; production environment, database ok, both extensions installed (on v0.1.0; the next release answers only `{"status":"ok"}` publicly) |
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

**PHP: 301 tests.** The last full run (day 6, after the browser tests moved into the repository) passed all 301 tests (9,051 assertions) against the
Neon test branch. A full run takes about 15 minutes.

| Suite | Covers |
|---|---|
| `Unit/TestDatabaseGuardTest` (18) | Tests can't reach the development or production database |
| `Feature/Database/InventoryConsistencyTest` (16) | Every database-enforced rule, each expecting a specific SQLSTATE |
| `Feature/Database/DemoSeederTest` (4) | Data variety, demo-order consistency, re-runs change nothing |
| `Feature/Api/CatalogApiTest` (17) | Filters, sorting, pagination, product page, 404s, validation, key-code exposure, N+1 guard, cheapest offer per card (ties, inactive offers, same as the product page) |
| `Feature/Api/SearchTest` (23) | Partial names, misspellings, accents and case, near misses, search with filters |
| `Feature/Api/AuthTest` (15) | Register, validation, login, rate limits (including spoofed IPs), generic errors, current user, logout |
| `Feature/Api/CheckoutTest` (20) | Quote, paid order and key delivery, stale prices, stock, no double sale, idempotency, declined payment, order ownership |
| `Feature/Api/CheckoutConcurrencyTest` (1) | Two real database sessions: SKIP LOCKED never shares or waits for a locked key |
| `Feature/Api/AccountCartTest` (14) | Account cart: guests 401, idempotent set/remove, quantity 1–10 (API and DB), unknown/unavailable offers, no prices stored, separate accounts, 20-line limit, merge (higher wins, idempotent, reports), checkout clears purchased lines (not on replay or failure) |
| `Feature/Api/AccountCartConcurrencyTest` (1) | Two real database sessions: a simultaneous add can't pass the 20-line limit |
| `Feature/Api/WishlistTest` (11) | Guests 401, save/list/remove, card format, idempotency and no duplicate rows, unknown and delisted products, account isolation, the 100-item limit, no N+1, user deletion |
| `Feature/Api/WishlistConcurrencyTest` (1) | Two real database sessions: a simultaneous save waits for the user lock and can't pass the limit |
| `Feature/BrandingTest` (2) | Icon links and theme colour on SPA routes; SVG palette, ICO sizes 16/32/48, Apple icon 180 × 180 |
| `Feature/Api/ProductDetailsTest` (6) | Every product covered with unique descriptions and features, requirements only for PC stores on verified platforms, console details for consoles, API shape, null for unlisted values, Xbox Play Anywhere without PC requirements, targeted sync (dry run, corrections, nothing else touched), fixed queries |
| `Feature/Api/CompatibilityTest` (8) | Compatibility data integrity and store consistency, API order, empty when unverified, sync re-runs and corrections, the targeted command touches only device tables, SellerProfileSeeder touches only seller fields, fixed queries |
| `Feature/Api/LogoutRevocationTest` (6) | Real database sessions and cookies: a restored logged-out session gets 401 everywhere, other sessions of the user keep working, logging in again works, guests unaffected, expiry and pruning, hashes only |
| `Feature/SecurityHardeningTest` (6) | CSP and Permissions-Policy on pages and API, strict directives, upgrade-insecure-requests over HTTPS, the 240/min API limit, status-only public health, local details |
| `Feature/Database/EnsureTestStockTest` (3) | The browser-test stock fixture: local only, designed out/low stock kept, only adds available keys, idempotent, nothing else touched |
| `Feature/Api/OrderKeysTest` (7) | No codes before an explicit reveal, owner-only reveal with no-store, first reveal recorded once per key (also when already marked), 404/401/405 refusals record nothing, rate limit, DB check on unsold keys |
| `Feature/Api/RateLimitIsolationTest` (3) | Each throttle has its own counter (cart edits vs checkout, search vs registration) |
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
| **Product images** ✅ | Original AI-generated covers (ChatGPT image generation), served as WebP from `public/covers` | Done locally (`docs/ARTWORK.md`). Reviewed on day 7: 18 kept, 16 withdrawn. **To go live (with approval):** push, then `covers:sync` on production |
| **Promotional banners** ✅ | Richer homepage banners closer to Eneba's hero carousel (artwork, call to action, slide controls, autoplay that pauses on hover/focus and respects reduced motion) | Done locally (`docs/HOMEPAGE.md` § Banners). The Winter Sale banner opens the discount filter |
| **Product card hover actions** ✅ | On hover/focus: quick "Add to cart" (cheapest offer) and "View offers" | Done locally: Eneba-style slide-up panel, keyboard focus reveals it, touch shows it always, phones get an icon button; `cheapest_offer_id` in list items, so no extra requests |
| **Favicon and app icons** | Our own icon (not Eneba's), `apple-touch-icon`, theme colour | |
| **Other UI polish** | Spacing and typography review against `docs/DESIGN.md`, loading skeletons, empty states, mobile details | Re-run the browser suites after each change |

**Also done on day 4:** the wishlist (owner request; `docs/WISHLIST.md`).

**Order:** decide the image licensing approach → product images → product card hover actions → banners → seller
profiles → favicon and polish. Commit after each item; push and redeploy only with approval.

## Remaining assignment requirements

- **Logout race fixed (day 5):** a logged-out session is revoked server-side and can never authenticate again
  (`docs/AUTH.md` § Logout).
- **Dev data:** the purchasing browser suites now top up stock with `php artisan e2e:stock` (local only), so they
  no longer depend on earlier purchases (`docs/TESTING.md`).

- **Production deploy** of days 4–5, with approval, in the order below.
- ~~Browser tests reproducible~~ **Done (day 6):** `npm run test:browser`, `docs/TESTING.md` § Reproducing the tests.
- **Flagged artwork** decision and replacements (below).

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

**Superseded by `docs/RELEASE.md`** (4 December 2026), which adds the Neon Free-plan backup procedure, the
read-only before/after checks, health checks, rollback options and the rotation impact. The notes below are kept for
history.

**Why the order matters:** Render auto-deploys on every push to `main` (`docs/DEPLOYMENT.md`, "On commit"), and the
image **never migrates automatically** (`AUTORUN_LARAVEL_MIGRATION=false`). If we pushed first, the new code would go
live while the database still lacks `cart_items`, `wishlist_items`, `devices`, `system_requirements` and the new
columns, and the product, cart, wishlist, seller and homepage endpoints would fail. So the schema goes first.

**Why that's safe:** all eight migrations since `v0.1.0` are additive and backward compatible with the running v0.1.0
code (checked 3 December 2026).

- They create new tables (`wishlist_items`, `cart_items`, `devices`, `product_device`, `system_requirements`) and
  add **nullable or defaulted** columns (seller `member_since` and `about`; banner `placement`, `eyebrow` and
  `image_variants`; product `features` and `console_details`; key `revealed_at`, whose CHECK only constrains non-null
  values, so every existing key passes it; and the new `revoked_sessions` table). v0.1.0 still returns codes on its order page; after the deploy, codes come
  only from "Display key".
- The banner `slug` becomes NOT NULL only after every existing row is backfilled, and v0.1.0 never writes banners at
  runtime.
- Nothing is dropped or renamed. v0.1.0 simply ignores the new tables and columns.

**Order:**

1. **Turn off Auto-Deploy** for the Render service (Settings → Build & Deploy) so a push can't deploy early. *(owner,
   in the Render dashboard)*
2. **Prepare and check, read-only:** recreate `.env.production` for this step only (`docs/DEPLOYMENT.md`), confirm it
   points at the production branch, then run `php artisan migrate:status --env=production`. Expect the eight new
   migrations pending and nothing else. Never `migrate --pretend`.
3. **Migrate:** `php artisan migrate --env=production --force` from the local `main` (wishlist_items, cart_items, the
   banner and seller columns, devices, product_device, the product detail columns, system_requirements,
   `product_keys.revealed_at` and `revoked_sessions`). Check `migrate:status` again,
   and check that the live v0.1.0 site still works (`/api/health`, a product page, the store). Before migrating,
   confirm the Neon backup and restore options (point-in-time restore window or a branch snapshot of production).
4. **Push** `main` to GitHub. With auto-deploy off, nothing deploys yet.
5. **Manual Deploy** of the latest commit in Render. Wait for the health check (`/up`), then check `/api/health`, the
   homepage, a product page, the cart and checkout.
   - Until the data steps run, the new code shows its fallbacks: placeholder covers, gradient banners, the old
     one-line descriptions, and no "Works on" or requirements sections. These were checked in the browser suites.
6. **Data, targeted, each with its own approval and a dry run first where available:**
   1. `php artisan covers:sync`: product image columns only (`docs/ARTWORK.md`). The image files ship in the new build,
      so this has to come after the deploy.
   2. `php artisan db:seed --class=HomepageSeeder`: only `home_blocks` and `banners` (`docs/HOMEPAGE.md`).
   3. `php artisan db:seed --class=SellerProfileSeeder`: only the seller profile fields (`docs/SELLERS.md`).
   4. `php artisan compatibility:sync --dry-run`, then without `--dry-run`: only `devices` and `product_device`.
   5. `php artisan catalog:sync-details --dry-run`, then without `--dry-run`: only `products.description`,
      `features`, `console_details` and `system_requirements`.

   **CatalogSeeder is never run on production**, so existing orders, offers, inventory and sold keys stay untouched.
7. **Verify, then clean up:** run the read-only checks on production (a product page per platform, Buy now and the
   checkout steps, as a throwaway account only with approval). Delete `.env.production`, re-enable Auto-Deploy if
   wanted, and tag the release (`v0.2.0`).

**Rollback:** Render can redeploy the previous deploy (v0.1.0) at once, and it works on the migrated schema. Every
migration also has a `down()` method, but rolling back the schema isn't needed to go back to v0.1.0.

## Resuming safely

- Start Claude Code **from the repository root** so the session is saved with the others (`docs/TRANSCRIPTS.md`).
- Herd must be running: check `http://eneba-internship-2027.test/api/health`.
- Run `php artisan test` before changing anything. Expect **319** passing tests.
- Check the live site: `https://nevio-marketplace.onrender.com/api/health`.
- Never paste connection strings into chat. Filter database test output (see `docs/TESTING.md`).
- **Production database:** only with explicit approval. Recreate `.env.production` (gitignored) for the approved step,
  verify the branch read-only first (`docs/DEPLOYMENT.md`), and delete it afterwards.
- Export transcripts at the end of each day: `node scripts/export-transcripts.mjs`.
