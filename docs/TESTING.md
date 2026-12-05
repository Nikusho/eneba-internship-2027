# Testing

Automated tests run against a **dedicated Neon test branch**, never the development or production database.
SQLite isn't used, because it can't run the search (`pg_trgm`) or key-locking (`FOR UPDATE SKIP LOCKED`) queries.

## One-time setup

1. Copy `.env.testing.example` to `.env.testing` (already done locally; the file is gitignored).
2. Generate an app key if `APP_KEY` is empty: `php artisan key:generate --env=testing`.
3. Fill in, **directly in the file** (never in code, chat or transcripts):
   - `DB_URL`: the connection string of the Neon **test** branch.
   - `DB_TEST_ENDPOINT`: that branch's endpoint ID, which is the first part of its host name (`ep-…`).

Then run `php artisan test`.

## How the test database is protected

`tests/TestCase.php` calls `Tests\Support\TestDatabaseGuard` right after the test application boots, before any
database trait (`RefreshDatabase`, …) can connect. The guard never opens a connection and never prints hosts or
credentials. Tests refuse to run when:

| Check | Protects against |
|---|---|
| `APP_ENV` isn't `testing`, or the settings weren't loaded from `.env.testing` | Laravel silently falling back to `.env` (the development database) when `.env.testing` is missing |
| The configuration is cached | A cached config ignores `.env.testing` (fix: `php artisan config:clear`) |
| A test uses a database trait while `DB_URL` is empty | Running database tests before the test branch is configured |
| The test host and database match `.env`'s | Pointing tests at the development database |
| The `DB_URL` host doesn't belong to `DB_TEST_ENDPOINT` | Pasting the production (or any other) connection string by mistake |

The decision logic is the pure function `TestDatabaseGuard::evaluate()`. `tests/Unit/TestDatabaseGuardTest.php` covers
every case above with fake URLs that are never contacted, including the development URL, a production URL pasted by
mistake, a look-alike host, and a check that error messages never contain hosts or credentials.

`phpunit.xml` also sets two variables that can't be overridden:
- `DB_CONNECTION=pgsql`.
- `DB_HOST=test-database-not-configured.invalid`. While `DB_URL` is empty, any other database access fails immediately
  against this placeholder host instead of reaching a real server.

It deliberately does **not** set `DB_URL`: variables set in `phpunit.xml` take precedence over `.env.testing`.

The production connection string exists only in Render's environment settings, never on a development machine.

## Migrating the test branch

The development and test branches are migrated separately:

```sh
php artisan migrate               # development (.env)
php artisan migrate --env=testing # test branch (.env.testing)
```

Tests that use `RefreshDatabase` rebuild the test branch's schema once per run and wrap each test in a transaction.
Database tests run against the demo data: `tests/TestCase.php` sets `$seed = true`, so the schema is rebuilt and
`DatabaseSeeder` runs once per test run. Because Neon is remote (around 190 ms per query from local development), the
full suite takes about 3.5 minutes. Run one file while working, e.g. `php artisan test tests/Feature/Api/SearchTest.php`.

## Database constraint tests

`tests/Feature/Database/InventoryConsistencyTest.php` checks the rules PostgreSQL enforces itself (see
`docs/ARCHITECTURE.md` §2). Each statement expected to fail runs in a savepoint and must fail with a specific SQLSTATE:
`23505` unique, `23514` check, `23503` foreign key, and `23001` for `ON DELETE RESTRICT`. That way a test can't pass
because of some unrelated error.

## Reproducing the tests (for reviewers)

There are three levels. None of them needs access to our Neon project: any PostgreSQL 16+ with the `pg_trgm` and
`unaccent` extensions works.

| Level | What it needs | Command |
|---|---|---|
| **CI checks** (types, build, formatting, dependency audit) | Node 22.22+ (CI uses 24), PHP 8.4.1+ with Composer | `npm ci && npm run typecheck && npm run build && npm audit --audit-level=high`, `composer install && vendor/bin/pint --test && composer audit` |
| **PHP tests** (308: API, checkout, concurrency, database rules, security) | A **separate, disposable** test database | `php artisan test` |
| **Browser tests** (17 suites, about 450 checks) | The app running on a **development** database, a Chromium-based browser | `npm run test:browser` |

**PHP tests:**
1. `cp .env.testing.example .env.testing`, then `php artisan key:generate --env=testing`.
2. Create an empty PostgreSQL database for tests and enable the extensions (`CREATE EXTENSION pg_trgm; CREATE EXTENSION unaccent;`).
3. Put its URL in `.env.testing` as `DB_URL`. Set `DB_TEST_ENDPOINT` to its endpoint ID (for Neon, the `ep-…`
   part of the host) or to the host itself for a local server.
4. `php artisan test`. The guard (below) refuses to run against anything that isn't the declared test database.

The suite migrates and seeds the database itself, and takes about 20 minutes against a remote Neon branch (a local
PostgreSQL is much faster).

**Browser tests:**
1. Set up the app as in the README: `.env` with a development database, `php artisan migrate --seed`,
   `npm run build`, and serve it (`php artisan serve`, Herd or Valet).
2. In `.env`, set `APP_URL` to where it's served and `DB_DEV_ENDPOINT` to the development database's endpoint ID (or
   host): the stock fixture refuses to write anywhere else.
3. `npm run test:browser` runs all suites; `npm run test:browser -- checkout logout` runs only those.

## Browser tests

The suites live in `tests/Browser/*.test.mjs` and use one shared helper, `tests/Browser/support/browser.mjs`. It
starts a headless Chromium-based browser, connects over the DevTools protocol and provides the navigation and query
helpers. There are no extra npm dependencies: it uses Node's built-in `fetch` and `WebSocket` (Node 22+).

| Setting (environment variable) | Default |
|---|---|
| `BROWSER_BASE_URL` | `APP_URL` from `.env`, else `http://localhost:8000` |
| `BROWSER_PATH` | The first Chrome, Edge or Chromium found in the usual install locations (Windows, macOS, Linux) |
| `BROWSER_SHOTS` | `tests/Browser/output/<suite>` (gitignored) |
| `BROWSER_HEADFUL=1` | Show the browser window |

- **Waiting:** `go(url, ready)` waits for the **new** document (never the previous page), then for an optional
  "ready" condition, then until no API request has been in flight for 500 ms. Fixed waits after navigation are gone.
  The remaining short `sleep`s wait for things with no event to wait on: CSS transitions, the carousel autoplay
  timer, the search debounce, and a few "nothing happens" checks.
- **Runner:** `tests/Browser/run.mjs` runs the suites one after another, each in its own process. It checks that
  the app answers on `/up` first, prints each suite's PASS/FAIL lines and a summary, and exits 1 on any failure.
  `order-keys` also runs a second time as `order-keys:secure`, where the local origin is treated as HTTPS so the
  Clipboard API path is tested.
- **CSP suite:** it checks the Content-Security-Policy on the **built** app, so it's skipped while the Vite dev server
  runs (`public/hot` exists). Stop the dev server and run `npm run build` to include it.
- **Users:** the suites register throwaway `e2e-…@example.test` users on the development database.
- **Never against production:** `checkTarget()` (in the helper and in the runner, before any request) allows any
  suite on a **local** address only: `localhost`, a loopback IP, `*.test` or `*.localhost`.
  - **Writing suites:** the 8 suites that register users, sign in or buy keys (`header`, `wishlist`, `account-cart`,
    `checkout`, `buynow`, `order-keys`, `logout`, `csp`) are refused for any other address, with **no override**.
  - **Read-only suites:** they run against another address only with `BROWSER_ALLOW_REMOTE=1`.
  - **Verified:** pointing `BROWSER_BASE_URL` at the Render URL makes the runner, and a suite started directly, exit 2
    without launching a browser or sending a request.
  - **Server side:** the stock fixture is also guarded on the server (`DevelopmentDatabaseGuard`).

| Suite | Checks |
|---|---|
| `favicon` | 14: icon links, types, sizes, 16 px rendering |
| `covers-browser` | 16: cover loading, eager first cover, fallback |
| `home-banners` | 40: carousel, side banners, platform shortcuts |
| `header` | Every 20 px from 320 to 1920, guest and signed in |
| `card-actions` | 38: product card quick actions |
| `product-page` | 47: layout, "Works on", About, 13 widths |
| `details` | 15: descriptions, Read more, requirement tabs, console cards |
| `facet` | 18: faceted filter counts |
| `discount` | 28: discount filter |
| `seller` | 20: seller profiles and seller-scoped catalogue |
| `wishlist` | 51: hearts, page, counter, accounts |
| `account-cart` | 31: account cart, merge, logout flush |
| `checkout` | 18: checkout layout, steps, summaries, confirmation |
| `buynow` | 25: offer rows, Buy now, idempotency |
| `order-keys` (and `:secure`) | 18: Display key, no codes before reveal, Copy, activation, phones |
| `logout` | 11: revocation, two tabs, old cookie, failed logout, login again |
| `csp` | 8: CSP and Permissions-Policy on 16 pages and flows |

### Controlled stock (`php artisan e2e:stock`)

The suites that buy keys (checkout, Buy now, account cart, order keys, logout) first run
`php artisan e2e:stock --min=10`. It makes sure every active offer has at least 10 **available** demo keys, so a suite
no longer depends on how many keys earlier runs bought.

- **What it writes:** only fictional keys, with deterministic `DEMO-…` codes and `insertOrIgnore`. It never resets
  or deletes seeded keys, and never changes sold keys, orders, offers or prices.
- **Designed stock is kept:** products whose seed profile is `out` (no stock by design) or `low` (1–2 keys by design)
  are left as they are, so the out-of-stock and low-stock UI stays testable. Keys the command added to them before
  are removed again (only its own codes, and only while unsold).
- **Safety guard** (`App\Support\DevelopmentDatabaseGuard`, unit-tested in `DevelopmentDatabaseGuardTest`): it
  refuses unless **all** of these hold, so a wrong environment file, or a production URL pasted into `.env` by
  mistake, can't modify production data:
  1. `APP_ENV=local`;
  2. the settings came from `.env` (not `.env.production`, `.env.testing` or another file);
  3. the configuration isn't cached;
  4. `DB_DEV_ENDPOINT` declares the development database;
  5. the database host belongs to it.

  Production never sets `DB_DEV_ENDPOINT`. Messages never include hosts.

## Continuous integration

`.github/workflows/ci.yml` runs on every push to `main` and on pull requests, in two jobs:
- **Frontend:** `npm ci`, `npm run typecheck`, `npm run build` and `npm audit --audit-level=high`.
- **PHP:** `composer install`, `vendor/bin/pint --test` and `composer audit`.

**No Neon or other database credentials are stored in GitHub**, so the database-backed PHP tests and the browser
suites run locally (above). The workflow has read-only repository permissions and cancels superseded runs.

## Keeping connection details out of output

Laravel's `QueryException` messages include the database host. When sharing test output (for example in AI chat
transcripts), filter it, and run `scripts/export-transcripts.mjs`, which redacts Neon hosts, endpoint IDs and
connection URLs automatically.
