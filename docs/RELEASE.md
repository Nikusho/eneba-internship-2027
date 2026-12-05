# Release runbook: v0.2.0

Prepared 4 December 2026. Production runs `v0.1.0` (Render, Neon production branch); `main` is 31 commits ahead.
**Every step marked *(approval)* waits for the owner's explicit go-ahead.**

**Status (5 December 2026):** steps 1–13 of §5 are done and verified, including every data step. After that: the
device position fix and the Nevio branding were pushed (`b6c1848`, CI green), deployed to the new
`nevio-marketplace` service (<https://nevio-marketplace.onrender.com>, `docs/DEPLOYMENT.md` § Moving to the Nevio address), the device
positions were corrected on production with `compatibility:sync` (7 devices, links unchanged), and the owner verified
the site by hand. The final security review found one issue (cross-origin register/login); the fix `88e5890` was
pushed (CI green), deployed to `nevio-marketplace` and verified read-only on production. The original service is
**suspended**, and the final read-only baseline was recorded on 6 December. `.env.production` is deleted. Still open:
the `v0.2.0` tag (`docs/PROGRESS.md` § Remaining tasks). No step needs a paid service.

**Rules for the whole release:**
- No credential, connection string or key value ever appears in chat, commits, transcripts or terminal output. The
  owner enters every secret value; checks print only PASS/FAIL, counts and short hashes.
- Targeted data updates only. **`CatalogSeeder` is never run on production**: existing orders, offers, inventory and
  sold keys must not change.
- Push only `main`, by name (`git push origin main`). A local pre-push guard refuses other refs and any commit that
  contains withdrawn artwork (`docs/HISTORY.md`).

## 1. Backup and recovery on the Neon Free plan

What the Free plan offers ([Neon plans](https://neon.com/docs/introduction/plans),
[backup and restore](https://neon.com/docs/guides/backup-restore),
[instant restore](https://neon.com/docs/postgres/backup-restore/branch-restore), checked 4 December 2026):

| Option | Free plan | Notes |
|---|---|---|
| **Instant restore (point in time)** | 6-hour window, up to 1 GB of change history, no charge | Restores a branch to any moment in the window. The current state is kept as a backup branch (`<branch>_old_<timestamp>`), and the connection details don't change. Works on root and child branches. |
| **Manual snapshot** | 1 snapshot | **Root branch only.** One-step restore keeps the branch name and connection string. Scheduled backups aren't available on Free. |
| **Branch copy** | Counts toward the 10-branch limit | A new branch from production at its current head is a full, instantly usable copy (copy-on-write storage). |
| **`pg_dump`** | Free | An independent copy outside Neon. Needs PostgreSQL 18 client tools locally (production runs PostgreSQL 18.7); they aren't installed on this machine. |

Production is small (the development branch, with extra test data, is about 11 MB of the 1 GB limit), so none of
these comes near a Free limit.

**Confirmed by the owner (4 December 2026):** production is the **root and default** branch, so the manual snapshot is
available; the project has three branches (production, test, development), so the backup branch and any restore
branch fit within the limit of 10; production storage is 34.09 MB of the 1 GB limit.

**Procedure, immediately before migrating** *(owner, in the Neon console; approval)*:
1. Check the project's branch list: confirm which branch is production, whether it is the **root** branch, and how
   many branches exist (a restore adds one backup branch; the limit is 10).
2. **If production is the root branch:** Backup & restore → *Create snapshot*, named `pre-v0.2.0` (this uses the
   Free plan's one snapshot; turn on the console's "Enhanced view" if the page asks for it).
3. **In every case:** create a branch from production at its current head, named `backup-pre-v0.2.0`. This also
   covers the case where production is a child branch and snapshots aren't available.
4. Write down the time (UTC) just before migrating. That is the target for an instant restore, and it stays usable
   for 6 hours, so the migrations and data steps run inside that window.
5. Optional, independent copy: with the owner's approval, install the PostgreSQL 18 client tools and run
   `pg_dump --format=custom` into a private folder outside the repository (it contains account
   emails and password hashes, so it stays private and is deleted after the release).

**Restoring, if needed** (each one approved; least disruptive first):

| Situation | Recovery |
|---|---|
| One data step wrote something wrong | Re-run the corrected targeted command, or instant-restore production to the time just before that step |
| Schema or data badly damaged | Instant restore to the recorded pre-migration time. Orders placed after that time are lost; production is a demo with almost no traffic during the release window |
| Instant restore not possible (window passed) | Snapshot one-step restore (same connection string), or restore production from the `backup-pre-v0.2.0` branch |
| Last resort | `pg_restore` from the local dump into a fresh branch, then point Render's `DB_URL` at it |

After a successful release and verification, delete `backup-pre-v0.2.0` and any `_old_` restore branches to stay
within the branch limit. Keep the snapshot until the submission is reviewed.

## 2. The eight pending migrations

All eight are **additive** and safe while v0.1.0 is serving. Nothing is dropped or renamed, and v0.1.0 doesn't read
or write any of the new tables or columns. On PostgreSQL, Laravel runs **each migration in its own transaction**
(`withinTransaction` is on and PostgreSQL supports transactional DDL), so a failure rolls back that migration
completely and leaves the earlier ones applied, which v0.1.0 also tolerates.

| Migration | Change | Compatibility with v0.1.0 |
|---|---|---|
| `100007_create_wishlist_items_table` | New table | Not used by v0.1.0 |
| `100008_create_cart_items_table` | New table, quantity CHECK 1–10 | Not used by v0.1.0 |
| `100009_add_artwork_fields_to_banners_table` | Banner `slug`, `placement`, `eyebrow`, `image_variants`; backfills `slug`, then makes it NOT NULL and unique; placement CHECK | v0.1.0 only reads banners. **Pre-check:** banner titles must be unique (the read-only check verifies it); otherwise the slug backfill would collide and this migration would roll back |
| `100010_add_profile_fields_to_sellers_table` | Nullable `member_since`, `about` | Ignored by v0.1.0 |
| `100011_create_devices_tables` | New `devices`, `product_device` | Not used by v0.1.0 |
| `100012_add_product_details` | Nullable `features`, `console_details`; new `system_requirements` | Ignored by v0.1.0 |
| `100013_add_revealed_at_to_product_keys` | Nullable `revealed_at`; CHECK that only sold keys can have it | Every existing row has `revealed_at` NULL, so the CHECK passes; v0.1.0's checkout never sets it |
| `100014_create_revoked_sessions_table` | New table | Not used by v0.1.0 |

The `ALTER TABLE … ADD CONSTRAINT` statements take a short exclusive lock while they check existing rows; on tables
this small that is milliseconds.

**No new Render environment variables are needed.** The only new variable, `DB_DEV_ENDPOINT`, is for local
development and must **not** be set in production.

## 3. Read-only verification script

`prod-readonly-check.php`, kept privately outside the repository (it contains branch
fingerprints). It loads `.env.production` exactly like `--env=production`, switches the session to READ ONLY before
any query, and prints only PASS/FAIL, counts and short hashes:
- `before`: the production branch fingerprint; 10 migrations applied and the 8 above pending; none of the new tables;
  unique banner titles; database size.
- `after`: 18 migrations; the new tables and columns; every banner has a slug.
- Both: row counts plus signatures of key assignments and offer prices, to prove that existing orders, offers and
  keys are unchanged by each step.

Tested read-only against the development branch on 4 December 2026 (it correctly refused it as "not production").

## 4. Turning off Render Auto-Deploy *(owner)*

Render deploys every push to `main` ("On commit") and the image never migrates, so Auto-Deploy must be off before
the push ([Render deploys](https://render.com/docs/deploys)):
1. Open the [Render dashboard](https://dashboard.render.com) and select the web service.
2. Open **Settings** and find **Auto-Deploy** (in the Build & Deploy section).
3. Change it to **Off** and save if Render asks for confirmation.
4. Check: Settings shows Auto-Deploy *Off*, and the service's Events list shows no new deploy.

Re-enabling later makes Render deploy the latest commit of `main` at once, so only re-enable it once `main` is the
released commit.

## 5. Deployment sequence

| # | Step | Who | Check before continuing |
|---|---|---|---|
| 1 | Auto-Deploy **Off** (§4) | Owner | Settings shows Off |
| 2 | Wake the service and record the baseline: `/up` 200, `/api/health` (v0.1.0 still returns details) | Claude, read-only | Both 200 |
| 3 | **Credential rotation on v0.1.0** (§7): reset the production role password in Neon, new `APP_KEY` (option B, no previous key), both updated in Render with **Save and deploy** (reuses the existing v0.1.0 build) | Owner *(approval)* | Deploy *Live* |
| 4 | v0.1.0 still works with the new credentials: `/up`, `/api/health` database ok, store, a product page | Claude, read-only | All pass |
| 5 | Owner creates `.env.production` with the **new** connection string (`docs/DEPLOYMENT.md` § Step 5); run `prod-readonly-check.php before` (production identity) | Owner, then Claude | ALL CHECKS PASSED; row counts and signatures saved |
| 6 | Neon backups (§1): snapshot if production is the root branch, `backup-pre-v0.2.0` branch, note the UTC time | Owner *(approval)* | Both visible in the console |
| 7 | `php artisan migrate --env=production --force` | Claude *(approval)* | Exit code 0 |
| 8 | `prod-readonly-check.php after`; v0.1.0 still works (`/api/health`, a product page, the store) | Claude, read-only | 18 migrations; counts and signatures unchanged |
| 9 | `git push origin main` (fast-forward; the pre-push guard runs) | Claude *(approval)* | GitHub `main` = local `main`; no deploy starts; repository stays private |
| 10 | Render: **Manual Deploy → Deploy latest commit** | Owner *(approval)* | Deploy *Live*; `/up` 200 |
| 11 | Health checks on the new version (below) | Claude, read-only | All pass |
| 12 | Data steps, one at a time, each with a dry run first where it exists and `check after` between steps (below) | Claude *(approval each)* | Only the intended tables change |
| 13 | Production verification: read-only checks, then one throwaway purchase **by hand** (the browser runner refuses writing suites against production) | Together *(approval)* | Key display, order history |
| 14 | Delete `.env.production`; tag `v0.2.0` and push the tag | Claude *(approval)* | `git ls-files .env*` lists only examples |

**Health checks after the deploy (step 9):**
- `/up` → 200, and `/api/health` → exactly `{"status":"ok"}` (the detailed v0.1.0 response is gone, which confirms
  the new build is live).
- Response headers include `Content-Security-Policy`, `Permissions-Policy` and `Strict-Transport-Security`.
- Homepage, store, search and a product page load. Until the data steps run, products show the placeholder, banners
  show gradients, and there are no "Works on" or requirements sections (the expected fallbacks).
- `/api/products/<slug>` includes the new fields (`features`, `works_on`).

**Data steps (step 10), in this order:**
1. `php artisan covers:sync --env=production --dry-run`, then with `--force`: product image columns only. Expect 18
   covers filled in and nothing reset (production never had covers).
2. `php artisan db:seed --class=HomepageSeeder --env=production --force`: `home_blocks` and `banners` only, matched
   by type and slug.
3. `php artisan db:seed --class=SellerProfileSeeder --env=production --force`: seller profile columns only.
4. `php artisan compatibility:sync --env=production --dry-run`, then `--force`: `devices` and `product_device` only.
5. `php artisan catalog:sync-details --env=production --dry-run`, then `--force`: product descriptions, `features`,
   `console_details` and `system_requirements` only.

After each step, `prod-readonly-check.php after` must show the same order, order item and key counts and the same key
and offer signatures as in step 3.

## 6. Rollback options

| Problem | Rollback | Data impact |
|---|---|---|
| A migration fails | It rolls back on its own (one transaction per migration). v0.1.0 keeps running; fix, then re-run `migrate` | None |
| The new deploy fails its health check | Render keeps serving v0.1.0; investigate the build log | None |
| The new version misbehaves after going live | Render → the service's **Deploys/Events** → the v0.1.0 deploy → **Rollback** ([Render rollbacks](https://render.com/docs/rollbacks)). v0.1.0 works on the migrated schema. A dashboard rollback turns Auto-Deploy off (it already is). The Hobby workspace keeps the 5 most recent builds ([pricing](https://render.com/pricing)), and v0.1.0 is the only earlier build | Data written by v0.2.0 stays (wishlists, carts, reveal times); v0.1.0 ignores it |
| A data step is wrong | Re-run a corrected targeted step, or instant restore (§1) | Limited to that step |
| Severe data damage | Instant restore or snapshot restore (§1), then redeploy the matching code | Loses writes after the restore point |

The schema itself is never rolled back for an app rollback. Every migration has a `down()` method, but it isn't
needed to return to v0.1.0.

## 7. Credential rotation

**Decided 4 December 2026:** rotate the production role and `APP_KEY` **before deploying v0.2.0** (step 3 of §5),
with `APP_KEY` option B (no previous key), and check that v0.1.0 still works afterwards. Rotate again whenever a
value may have been exposed. The owner changes every value.
Record only the date and the credential's name in `docs/DEPLOYMENT.md`, never a value.

**Production database role (Neon):**
- The application tables belong to the production role, so the simplest safe method on the Free plan is a
  **password reset** for that role in the Neon console (Roles → Reset password). New connections need the new
  password immediately.
- **Impact:** between the reset and Render picking up the new `DB_URL`, database requests fail (a few minutes for a
  redeploy). Neon roles are per branch, so the reset doesn't affect the development or test branches
  ([Neon roles](https://neon.com/docs/manage/roles)). Connections that are already open stay open until the
  service restarts, which the deploy does.
- **Steps:** 1. Reset the password in Neon. 2. In Render → Environment, update `DB_URL` (and `APP_KEY`, if rotating both) and choose **Save and deploy**,
  which redeploys the existing build with the new values (no rebuild, no new code;
  [Render environment variables](https://render.com/docs/configure-environment-variables)).
  3. Check `/api/health`, log in, open an order. 4. Any `.env.production` copy is now useless; delete it anyway.
- A zero-downtime alternative (a second role with the same privileges, switch, then drop the old one) needs
  ownership and default-privilege grants on every table and isn't worth the risk for this demo.

**`APP_KEY`:**
- **What it protects here:** Laravel encrypts the cookies, including the session ID cookie and `XSRF-TOKEN`. Session
  contents in the `sessions` table are not encrypted (`SESSION_ENCRYPT=false`).
- **What it doesn't:** no database column is encrypted (no `encrypted` casts, no `Crypt` calls), so **no stored data
  needs re-encrypting**. Passwords use bcrypt, revoked-session records are SHA-256 hashes, and demo keys are plain
  text (a documented limitation); none depends on `APP_KEY`. The app doesn't use signed URLs or "remember me".
- **Option A, nobody signed out:** set `APP_PREVIOUS_KEYS` to the old key and `APP_KEY` to the new one, deploy, and
  remove `APP_PREVIOUS_KEYS` after the session lifetime (120 minutes) plus a margin. Old cookies still decrypt and
  are re-issued with the new key.
- **Option B, everyone signed out:** replace `APP_KEY` only. Existing cookies no longer decrypt, so every user is
  signed out and gets a new session; their orders, account carts and wishlists are unaffected (stored by user, not
  by session), and a guest cart in the browser stays. The orphaned session rows expire on their own. For this demo,
  option B is simpler and also the right response to a suspected leak.
- **Generating the key:** the owner runs `php artisan key:generate --show` **in their own terminal, not through the
  AI session** (not even with the `!` prefix, which would put the output into the transcript), and pastes it straight
  into Render.

Other credentials (development and test roles, GitHub access, Render account) follow `docs/DEPLOYMENT.md`
§ Credential rotation plan.
