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
Because Neon is remote (around 190 ms per query from local development), keep database tests focused.
