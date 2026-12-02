# Deployment

The app runs as **one Docker web service on Render (Frankfurt)**, serving the React SPA and the Laravel API from the
same origin. It uses the **Neon production branch**, which is separate from the development and test branches.

> **Approval gates.** Nothing is published, and the production database isn't touched, without the owner's explicit
> approval. That covers pushing to GitHub, creating the Render service, and migrating and seeding production.
> Transcripts stay private (`transcripts/` and `*.jsonl` are gitignored) until the final export has been reviewed.

## What's in the repository

| File | Purpose |
|---|---|
| `Dockerfile` | Stage 1: `node:24` builds the frontend (`npm ci`, `vite build`). Stage 2: `serversideup/php:8.5-fpm-nginx` (pinned) installs production dependencies (`composer install --no-dev`), copies the app and built assets, and runs as `www-data` on port **8080** |
| `.dockerignore` | Keeps `.env*`, Git history, tests, docs, transcripts and local builds out of the image |
| `bootstrap/app.php` | `trustProxies(at: '*')`, because Render's load balancer terminates HTTPS. Laravel then sees `https` (needed for secure cookies and URLs) |

**On container start**, the image rebuilds Laravel's caches (`AUTORUN_ENABLED=true`, i.e. `php artisan optimize`).
**It never migrates** (`AUTORUN_LARAVEL_MIGRATION=false`): production schema changes are a separate, approved step
(below).

## Step 1: GitHub repository *(owner)*

1. On github.com, **create a new repository**, e.g. `eneba-internship-2027`.
   - **Don't** add a README, `.gitignore` or licence; the repository must be empty.
   - **Visibility:** *Private* is fine for now. Reviewers need access later: either make it public before submitting
     or invite them. The history has been checked for secrets (`docs/PROGRESS.md`).
2. Copy the repository's **HTTPS URL** (`https://github.com/<you>/<repo>.git`).
3. **After approval**, push:
   ```sh
   git remote add origin https://github.com/<you>/<repo>.git
   git push -u origin main
   ```
   Git Credential Manager opens a browser window to sign in to GitHub on the first push.

## Step 2: Production database credentials *(owner)*

In the Neon console, open the **production** branch and copy its connection string:
- the **direct** connection, not the pooled one, for simplicity;
- with `sslmode=require`.

Paste it **only** into the two places below, and never into chat or code:
- the Render environment variable `DB_URL` (Step 3);
- a local, gitignored **`.env.production`** file, used only to run approved migrations from this machine (Step 5).

## Step 3: Render web service *(owner)*

1. Render dashboard → **New → Web Service** → connect GitHub → choose the repository.
2. **Settings:**

   | Setting | Value |
   |---|---|
   | Language / Runtime | **Docker** (Render finds the `Dockerfile`) |
   | Branch | `main` |
   | Region | **Frankfurt (EU Central)**, next to the Neon database |
   | Instance type | **Free** |
   | Health check path | **`/up`** (Laravel's liveness route; doesn't wait on the database, which may be waking up) |
   | Auto-deploy | On commit (default) |

3. **Environment variables:**

   | Name | Value | Notes |
   |---|---|---|
   | `PORT` | `8080` | Where Render sends traffic; nginx listens there |
   | `APP_NAME` | `Marketplace Demo` | |
   | `APP_ENV` | `production` | |
   | `APP_DEBUG` | `false` | Never `true` in production: error pages would show internals |
   | `APP_KEY` | *(generate, below)* | Encrypts sessions and cookies |
   | `APP_URL` | `https://<service-name>.onrender.com` | The exact public URL; Sanctum uses it to recognise our own frontend |
   | `DB_CONNECTION` | `pgsql` | |
   | `DB_URL` | *(Neon production connection string)* | Secret |
   | `SESSION_DRIVER` | `database` | Sessions survive container restarts |
   | `SESSION_SECURE_COOKIE` | `true` | Cookies only over HTTPS |
   | `CACHE_STORE` | `database` | Rate limits shared across restarts |
   | `QUEUE_CONNECTION` | `sync` | No background workers needed |
   | `LOG_LEVEL` | `info` | |

   **`APP_KEY`:** run `php artisan key:generate --show` **in your own terminal, not through the AI session**, so the
   key never appears in the transcript. Paste the output (`base64:…`) into Render.
4. **Create Web Service.** The first build takes a few minutes. The app starts, but database pages fail until Step 5.

## Step 4: Check the build *(together)*

- In Render's logs, the build should finish with `composer dump-autoload` and `package:discover`, and the container
  should start (nginx and PHP-FPM).
- `https://<service>.onrender.com/up` should return **200**.
- `https://<service>.onrender.com/api/health` shows the database status. The tables don't exist yet, but it should
  connect and report the extensions as `available`.

## Step 5: Migrate and seed production *(after explicit approval)*

Run from this machine. The owner creates the gitignored `.env.production`; it is never shown in chat:

```env
APP_ENV=production
APP_DEBUG=false
DB_CONNECTION=pgsql
DB_URL=<Neon production direct connection string, the same as in Render>
CACHE_STORE=array
SESSION_DRIVER=array
LOG_CHANNEL=single
```

(`array` cache and sessions, so the commands don't depend on tables that may not exist yet. No `APP_KEY` is needed.)

1. **Verify the branch first, read-only.** In a session set to `READ ONLY`, confirm:
   - Laravel loads `.env.production`;
   - there is no `bootstrap/cache/config.php` (a cached config ignores `--env`);
   - no environment variable overrides `DB_*`/`APP_*`;
   - the host and Neon branch differ from development and test;
   - TLS is required;
   - the schema is in the expected state.

   **Don't use `migrate --pretend` for this:** on a fresh database it creates the `migrations` table.
2. **Migrate and seed, each with explicit approval:**
   ```sh
   php artisan migrate --env=production --force   # creates the schema, including pg_trgm and unaccent
   php artisan db:seed --env=production --force   # demo catalog, homepage, demo orders (repeatable)
   ```
3. **Verify:** the schema fingerprint equals development and test, and the row counts match the seed.
4. **Delete `.env.production`.** Recreate it only for the next approved production step.

Both commands are safe to run again: migrations only apply what's missing, and seeding is repeatable
(`docs/ARCHITECTURE.md`, "Demo data").

**First release (2 December 2026):** migrated and seeded this way. The production schema fingerprint matched
development and test (`086ed14c816f1e14`).

**Later releases: migrate before the code goes live.** Auto-deploy is "On commit" and the image never migrates, so a
push to `main` would serve new code against the old schema.

- **Order:** turn Auto-Deploy off → apply the (additive) migrations from the local `main` → push → Manual Deploy →
  the targeted data commands. **Never run CatalogSeeder on production.**
- **Additive only:** a migration must stay compatible with the code that's live while it runs (new tables or nullable
  and defaulted columns; no drops or renames in the same release).
- The full checklist for the days 4–5 release is in `docs/PROGRESS.md` § "Next production deploy".

## Step 6: End-to-end check on the public URL *(together)*

| Check | Expect |
|---|---|
| `/api/health` | `status: ok`, extensions `installed` |
| Home, store, search, product page | Content from the production database |
| Register → add to cart → checkout → keys → order history | Works over HTTPS |
| Session cookie | `Secure; HttpOnly; SameSite=Lax` |
| Error page | No stack traces (`APP_DEBUG=false`) |

## Free-tier behaviour

- **Render** puts the service to sleep after about 15 minutes without traffic. The **first request after that takes
  30–60 seconds**; later requests are fast.
- **Neon** pauses idle compute. The first query after a pause takes about a second.
- Before the submission email goes out, open the site once so reviewers aren't the ones waking it up.
