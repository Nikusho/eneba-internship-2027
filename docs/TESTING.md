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

## Browser tests: controlled stock

The browser suites that buy keys (checkout, Buy now, account cart, order keys, logout) first run
`php artisan e2e:stock --min=10`. It makes sure every active offer has at least 10 **available** demo keys, so a suite
no longer depends on how many keys earlier runs bought.

- It only adds fictional keys, with deterministic `DEMO-…` codes and `insertOrIgnore`. It never resets or deletes
  anything, and never changes sold keys, orders, offers or prices.
- It **refuses to run unless `APP_ENV=local`**, so it can't touch production (`EnsureTestStockTest`).
- Products whose seed profile is `out` (no stock by design) or `low` (1–2 keys by design) are left as designed, so
  the out-of-stock and low-stock UI stays testable. Keys the command added to them before are removed again (only its
  own deterministic codes, and only while unsold).
- Run the suites from the repository root.

## Keeping connection details out of output

Laravel's `QueryException` messages include the database host. When sharing test output (for example in AI chat
transcripts), filter it, and run `scripts/export-transcripts.mjs`, which redacts Neon hosts, endpoint IDs and
connection URLs automatically.
