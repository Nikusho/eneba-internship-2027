# Authentication

Users can create an account, sign in and sign out. The account page is at `/account`, linked from the header.
This document explains how it works and why it is secure.

## The approach: cookie sessions on one origin

The React app and the Laravel API are served from **the same origin** (decision D3). That allows the simplest
secure option: Laravel's normal **session cookie**, with **Laravel Sanctum** handling the single-page-app side.

- There are **no API tokens and nothing in `localStorage`**. The session cookie is `HttpOnly`, so JavaScript, and
  therefore any injected script, can't read it.
- The browser sends the cookie automatically with every request to our own API.
- Cross-site requests are blocked by **CSRF protection** (below) and the cookie's `SameSite=Lax` setting.

## The flow

```
Browser (React)                                   Laravel
───────────────                                   ───────
1. GET /sanctum/csrf-cookie  ───────────────────► sets XSRF-TOKEN cookie (readable by JS)
                                                  and a session cookie (HttpOnly)

2. POST /api/auth/login                           • checks X-XSRF-TOKEN header == session's token
   X-XSRF-TOKEN: <value of XSRF-TOKEN cookie>      (else 419: CSRF protection)
   { email, password }                ─────────►  • rate limit: 5/min per account, 20/min per IP
                                                  • email lower-cased; password checked against bcrypt hash
                                                  • success → session id regenerated (anti-fixation),
                                                    user id stored in the session
                                      ◄─────────  200 { data: { name, email, member_since } }
                                                  failure → 422, one generic message

3. GET /api/auth/user  (on every page load)        session cookie → user, or { data: null } for guests
                                      ◄─────────  React keeps the answer in TanStack Query ("auth-user")

4. POST /api/auth/logout (with X-XSRF-TOKEN)       logs out, deletes the session's data, issues a
                                      ◄─────────  new CSRF token → 204. The old session cookie is now useless.
```

Registration (`POST /api/auth/register`) works like login. It validates the input, creates the user with a hashed
password, signs them in and regenerates the session.

### Where the code is

| Part | File |
|---|---|
| Endpoints | `app/Http/Controllers/Api/AuthController.php` (register, login, logout, user) |
| Validation | `app/Http/Requests/RegisterRequest.php`, `LoginRequest.php` |
| Login rate limit | `app/Providers/AppServiceProvider.php` |
| Routes | `routes/api.php` (`/api/auth/*`) |
| CSRF handling in the browser | `resources/js/lib/api.ts` (`apiSend`) |
| Hooks: current user, login, register, logout, safe redirects | `resources/js/lib/auth.ts` |
| Pages | `resources/js/pages/auth/` (login, register, account) |
| Header and menu entries | `resources/js/components/layout/AccountLinks.tsx`, `MobileMenu.tsx` |
| Tests | `tests/Feature/Api/AuthTest.php` |

## Security measures

| Threat | Measure |
|---|---|
| Stolen tokens (XSS) | No tokens in JavaScript. The session cookie is `HttpOnly`; nothing is kept in `localStorage`/`sessionStorage` |
| Cross-site request forgery | Every state-changing request needs the `X-XSRF-TOKEN` header, whose value only our own pages can read from the cookie; otherwise 419. Plus `SameSite=Lax` cookies |
| Login or registration from another site | Sanctum starts the session (and checks CSRF) only for requests whose `Referer` or `Origin` is one of our stateful domains. `RequireFrontendSession` makes register and login refuse every other request (a foreign origin, a lookalike host, no headers) with the same **419** as a missing CSRF token, **before** the password is checked, an account is created or a rate limiter counts it (§ Cross-origin requests) |
| Session fixation | The session id is regenerated after login and registration |
| Using a session after logout | Logout invalidates the session on the server. A copied old cookie no longer works (verified) |
| Password guessing | 5 login attempts per minute **per account** (any IP, so spoofed proxy headers can't reset it), and 20 per minute per IP (429) |
| Logout undone by delayed requests | **Fixed** (§ Logout): a logged-out session ID is revoked server-side and can never authenticate again |
| Limits interfering | Every `throttle` in `routes/api.php` has its own prefix. Laravel's plain `throttle:N,1` keys all limiters by the user or IP alone, so before this fix the search suggestions could use up the registration limit, and cart edits the checkout limit (`RateLimitIsolationTest`) |
| Account probing | Login gives the same answer for "no such email" and "wrong password" |
| Password storage | bcrypt (12 rounds) via the model's `hashed` cast. Passwords are never returned or logged |
| Weak passwords | At least 8 characters with letters and numbers. At most 72, because bcrypt ignores anything beyond 72 bytes; such passwords are rejected rather than silently cut |
| Duplicate accounts | Emails are trimmed and lower-cased before validation and storage |
| Open redirects | `?redirect=` after login only accepts same-site paths (`/…`, not `//…` or `https://…`) |
| Data exposure | Responses contain only name, email and member-since date. Never ids or the password hash |
| Cookies over plain HTTP | **Production must set `SESSION_SECURE_COOKIE=true`** (HTTPS only). Local development uses plain HTTP, so it's off there |

**Known trade-off:** registration says "An account with this email already exists", which shows that an address is
registered. That's normal for shops and much more helpful to users. Login itself reveals nothing, and registration is
limited to 10 requests per minute per IP.

## Security headers and rate limits

**Headers.** `App\Http\Middleware\SecurityHeaders` runs on every response.

- **`Content-Security-Policy`:**
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:;
  font-src 'self' data:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; frame-src 'none';
  frame-ancestors 'self'; form-action 'self'; base-uri 'self'; object-src 'none'`, plus `upgrade-insecure-requests`
  over HTTPS.
  - Scripts only from our origin: the SPA has no inline scripts.
  - `'unsafe-inline'` is limited to styles, which React `style` attributes (the cover gradients) need.
  - The CSP is skipped only while the Vite dev server runs (`public/hot`), which production never does.
- **`Permissions-Policy`:** camera, microphone, geolocation, payment, USB, sensors, MIDI, display capture,
  browsing-topics and clipboard reading are off. `clipboard-write=(self)` keeps the Copy button working.
- **Also set where nginx doesn't** (locally): `X-Content-Type-Options: nosniff`, `Referrer-Policy` and
  `X-Frame-Options: SAMEORIGIN`. In production the image already sets them, plus HSTS.
- **Browser verification** (`csp-test.mjs`, built assets, 8 checks):
  - 16 pages and flows with no CSP violation or blocked resource (home, store with filters, PC and console product
    pages, seller, cart, login, register, 404, search suggestions, Buy now, pay, Display key, Copy, orders,
    wishlist, account);
  - our HTML contains no inline script. Locally Herd injects two inline scripts of its own, which the CSP blocks as
    intended; production has no Herd;
  - all browser suites were also run against the built app with the CSP active.

**Rate limits.**
- **General API limit:** 240 requests per minute per signed-in user, or per IP for guests
  (`RateLimiter::for('api')`, `throttleApi`). It answers 429 `rate_limited`.
- **Stricter per-endpoint limits** still apply on top, each with its own counter (`routes/api.php`): search 60,
  registration 10, login 5 per account and 20 per IP, quote 60, checkout 20, Display key 30, account cart 120,
  wishlist 60.
- **Pages** (not `/api`) aren't limited by Laravel.

**Health endpoint.** `/api/health` publicly answers only `{"status": "ok"}` (200) or `"degraded"` (503), so it no
longer reveals the environment, database driver or extensions. The details are shown only with `APP_ENV=local`.
Render's health check uses `/up`.

## Cross-origin requests

**Fixed 5 December 2026** (found in the final security review). Sanctum's `EnsureFrontendRequestsAreStateful` treats a
request as coming from our frontend only when its `Referer` or `Origin` matches a stateful domain (`APP_URL`'s host,
plus `localhost` and `127.0.0.1` for development). Any other request is handled as a stateless API call: **no session
and no CSRF check**. This app has no token API, so for register and login that meant:

- a foreign site's login with a wrong password got the normal 422 (passwords could be tried without CSRF), and with the
  correct one the controller failed with a 500 ("Session store not set") after checking it; no session was created;
- a foreign registration **created the account** before the same 500.

`app/Http/Middleware/RequireFrontendSession.php` now runs on `POST /api/auth/register` and `/login`. Without a session
it throws Laravel's own `TokenMismatchException`, so the response is the usual
`419 {"message":"CSRF token mismatch.","code":"session_expired"}`. It's registered in the middleware priority list
before `ThrottleRequests` (`bootstrap/app.php`); otherwise Laravel would sort the rate limiters first and a foreign site
could use up someone's 5 login attempts. Refused requests do no database work.

**Unchanged for our own frontend:** browsers always send `Origin` with a POST, and our referrer policy keeps a
same-origin `Referer`, so the SPA stays stateful and its CSRF token is checked as before. Every other route either
needs a signed-in session (401 without one) or changes nothing. Lookalike hosts (`localhost.evil.example`,
`localhost@evil.example`, our host in the path, `Origin: null`, the production host as a prefix) don't match Sanctum's
stateful patterns and are refused (tested). A request with our `Referer` but a foreign `Origin` and no token is
stateful, so Laravel's CSRF check refuses it with 419 (verified over HTTP).

## Logout

**The problem (found 3 December 2026, pre-existing):** Laravel saves the session at the end of every request and sends
its cookie back. A request still running when the user logged out (for example an account-cart update) finished
afterwards, saved the old, signed-in session again and returned the old cookie, so the browser was signed in again.
It was reproduced 3 out of 3 times.

**The fix:**

| Part | How |
|---|---|
| Revocation | `POST /api/auth/logout` first records the session's ID in `revoked_sessions` (`App\Auth\SessionRevocation`), then logs out and invalidates the session as before. |
| Enforcement | `RejectRevokedSession` runs on **every web and API request**, after the session starts and before authentication (it's in the priority list before `AuthenticatesRequests`). If the session carries a signed-in user and its ID is revoked, it logs the web guard out, invalidates the session, regenerates the CSRF token and clears guards already resolved in that request. The request continues as a guest, so protected endpoints answer 401 and `/api/auth/user` answers `null`. |
| Storage | A database table, durable across restarts and deploys, unlike the file or array cache. It stores **only a SHA-256 hash** of the ID, never a usable session ID. |
| Expiry | Each row is kept for the session lifetime plus one day (after that the old session has expired anyway). Expired rows are deleted in batches on each later logout, so no scheduler is needed. |
| Other sessions | Only the current session is revoked. The same user's sessions in other browsers keep working (tested). |
| Cost | The lookup happens only for sessions that carry a signed-in user; guests cost no query. |
| Logging in again | Login regenerates the session ID, so a new login is never affected. If a delayed response ever put the old cookie back after a new login, that request would simply be treated as signed out (fail-safe). |

**In the browser** (`resources/js/lib/auth.ts`):
- **Success only when confirmed:** logout counts as successful only on 204, or on 401 (session already ended). Any
  other failure (offline, 419, 5xx) keeps the user signed in, and the account page and mobile menu say "You're still
  signed in: logging out didn't work".
- **What's cleared:** every private query (orders, order, wishlist, quote), the mutation cache (which can hold
  revealed keys), the cart and the stored checkout idempotency keys.
- **Other tabs:** they're told through a `BroadcastChannel`, sign out at once and forget the same data. Without
  `BroadcastChannel` they find out on their next request (401).

**Tests:**
- **`LogoutRevocationTest` (6):** uses the real database session driver and encrypted session cookies:
  - a restored copy of a logged-out session gets 401 from cart, orders and wishlist, and `null` from
    `/api/auth/user`, and is destroyed;
  - another session of the same user keeps working;
  - logging in again works, while the old cookie stays refused;
  - guest sessions are unaffected;
  - rows expire and are pruned, and only hashes are stored;
  - logout needs a signed-in session.
- **Browser, `logout-test.mjs` (11):**
  - a failed logout (server error) shows "still signed in" and keeps the session;
  - logging out with cart writes in flight leaves the server signed out (user null, cart and orders 401) after the
    delayed writes finish;
  - tab A has no key code, checkout key or code in storage;
  - tab B (showing a displayed key) is redirected to login at once, its page no longer contains the key, and its
    requests get 401;
  - the old cookie restored by hand gets 401, including for Display key;
  - logging in again creates a new working session while the old cookie stays refused;
  - no console errors.
- **Race probe:** the 3/3 reproduction now gives cart 401 and user `null` every time.

## Verification

- **`tests/Feature/Api/AuthTest.php` (26 tests):**
  - registration, including validation, case-insensitive emails and that the password is never returned;
  - login, including a new session id, identical errors for unknown emails and wrong passwords, and the rate limit;
  - the current user, and logout;
  - cross-origin requests (§ Cross-origin requests): foreign registration creates no account, foreign login checks no
    password and uses no login attempts, no headers, five lookalike hosts, and a production-style stateful list.
- **Over real HTTP against the running app**, because Laravel turns CSRF checks off in automated tests:
  - login without the CSRF header → **419**;
  - the cookie flags (`HttpOnly`, `SameSite=Lax`);
  - after logout the user is `null`, and **replaying the old session cookie gets nothing**.
- **In the browser** (desktop and mobile):
  - register, then account page, reload (still signed in), log out, a wrong password, then login;
  - field errors linked to their inputs, the password toggle and autocomplete hints;
  - 16 px inputs and 44 px targets on mobile, and no layout shift while the session is checked.

## Not included (yet)

Email verification, password reset and "remember me". (Order history is linked from the account page; see `docs/CHECKOUT.md`.)
