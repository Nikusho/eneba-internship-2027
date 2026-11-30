# Architecture

The approved design for the marketplace. Decisions are numbered as in `docs/REQUIREMENTS.md` (D1–D11).

## 1. Overview

```
Browser ──► Render web service (Docker, one origin)
            ├── /            Laravel serves the React SPA (resources/js, built by Vite)
            ├── /api/*       Laravel REST API (JSON)
            └── /sanctum/*   CSRF cookie for cookie-based SPA auth
                    │
                    ▼
            Neon PostgreSQL (pg_trgm, unaccent)
              ├── development branch  (local Herd development)
              └── production branch   (Render)
```

- **One Laravel application** (D1) serves the SPA and the API from the same origin (D3). Sanctum's SPA authentication uses the normal Laravel session cookie, so there is no CORS setup and no tokens stored in the browser.
- **The frontend** is React + TypeScript with React Router (pages), TanStack Query (fetching, caching, loading and error states) and Tailwind (design tokens).
- **The backend** uses thin controllers that call small service classes (for example `CheckoutService`, `ProductSearch`, `BestSellersBlock`), with API Resources for JSON output and Form Requests for validation.
- **Local development:** Laravel Herd plus the Vite dev server, connected to the Neon development branch (D5). **Production:** a Docker image on Render, connected to the Neon production branch.

## 2. Data model

### Entities

**Catalog**
```
platforms        id · name · slug (unique)                         Steam, PlayStation, Xbox, Nintendo…
regions          id · name · code · slug (unique)                  Global, Europe, North America…
genres           id · name · slug (unique)
product_genre    product_id → products · genre_id → genres          PK (product_id, genre_id)

products         id
                 slug (unique)               "elden-ring-pc-steam-global"
                 title                       "Elden Ring (PC) Steam Key"
                 search_text                 normalised title: lowercase, accents removed (set by the app)
                 description
                 platform_id → platforms
                 region_id   → regions
                 publisher · developer · release_date
                 retail_price_cents          reference price, used for deal discounts
                 cover_image_url             placeholder until authorised assets are reviewed (D10)
                 image_source_url · image_license
                 is_active · timestamps
                 IDX: GIN (search_text gin_trgm_ops), platform_id, region_id, release_date
```

**Marketplace**
```
sellers          id · name · slug (unique) · rating (0–5, 2 dp) · reviews_count · is_verified · timestamps

offers           id
                 product_id → products · seller_id → sellers
                 price_cents (int) · currency (char 3, 'EUR')
                 is_active · timestamps
                 UNIQUE (product_id, seller_id)

product_keys     id
                 offer_id → offers
                 code                       fictional, e.g. "DEMO-7KQ2-XM4P-9TLA"
                 status                     available | sold
                 order_item_id → order_items, null
                 sold_at                    timestamp, null
                 UNIQUE (offer_id, code) · IDX (offer_id, status)
```

**Orders**
```
users            Laravel default: id · name · email (unique) · password · timestamps

orders           id
                 reference (ULID, unique)    the identifier used in URLs; not guessable
                 user_id → users
                 status                      paid       (only successful checkouts create orders)
                 currency · subtotal_cents · total_cents
                 payment_provider            'simulated'
                 payment_reference           e.g. "SIM-01JF…"
                 idempotency_key             UNIQUE (user_id, idempotency_key)
                 request_hash                hash of the cart sent, to detect a key reused with a different cart
                 paid_at · timestamps

order_items      id
                 order_id → orders · offer_id → offers
                 product_title · seller_name     copied at purchase time
                 unit_price_cents · quantity · line_total_cents
```

**Homepage**
```
home_blocks      id · type (banner | best_sellers | deals) · title · position · is_active
                 settings (json, e.g. {"limit": 8, "days": 30})

banners          id · title · subtitle · cta_label · cta_url
                 image_url · image_source_url · image_license
                 position · is_active · starts_at · ends_at
```

Sessions use Laravel's `sessions` table, so a container restart on Render doesn't sign users out.

### Relationships

```
platform 1─* product *─1 region
product  *─* genre                        (product_genre)
product  1─* offer *─1 seller
offer    1─* product_key
user     1─* order 1─* order_item *─1 offer
order_item 1─* product_key                (the keys delivered for that line)
home_blocks: layout only; each block type reads its own source (banners table, orders, offers)
```

### Design notes

1. **A product is one edition of a game** (game + platform + region), as on Eneba. Platform and region are separate tables, so they work as ordinary filters. There's no separate games table; one could be added later with a `game_id` to link editions.
2. **Stock is calculated, not stored:** it's the number of an offer's keys with `status = available`. There's no stock counter that can get out of sync with the keys.
3. **No pending orders and no reservations.** Payment is a simulated action inside the checkout transaction (D6), so an order exists only once it has been paid for. That removes reservation expiry, cleanup jobs and the payments table.
4. **`search_text`** is filled in by the application when a product is saved (lowercase, accents removed). Postgres's `unaccent()` can't be used directly in an index, so this avoids that problem.
5. **Money** is stored as integer cents in a single currency (EUR).
6. **Key codes** are fictional and stored in plain text. Encrypting them is on the optional list.

## 3. Checkout: the atomic transaction (D6)

`POST /api/checkout` with an `Idempotency-Key` header (a UUID the SPA creates when the checkout page opens and reuses for retries):

```
1. Idempotency check (before the transaction)
   - An order exists for (user, key) with the same request_hash → return it (200). Nothing new is created.
   - An order exists for (user, key) with a different request_hash → 422 idempotency_key_reused.

2. BEGIN TRANSACTION
   a. Load the offers in the cart, with their current prices (server-side pricing).
   b. If the server total ≠ expected_total_cents, or any offer is inactive → ROLLBACK, 409 with a fresh quote.
   c. For each line, lock the keys it needs:
        SELECT id FROM product_keys
        WHERE offer_id = ? AND status = 'available'
        ORDER BY id LIMIT <quantity>
        FOR UPDATE SKIP LOCKED
      If fewer rows come back than needed → ROLLBACK, 409 insufficient_stock with a fresh quote.
   d. Simulated payment: always succeeds and returns a reference ("SIM-…"). No card data.
   e. INSERT the order (status paid, idempotency_key, request_hash) and its order_items.
   f. UPDATE the locked keys: status sold, order_item_id, sold_at.
   COMMIT

3. If the INSERT in (e) hits the unique (user_id, idempotency_key) constraint
   (two identical requests arriving at once) → ROLLBACK and return the order the other request created.
```

**Guarantees:**
- **All or nothing:** either the order, its items and its keys are all saved together, or nothing is.
- **No key sold twice:** `FOR UPDATE SKIP LOCKED` means two buyers at the same moment can never lock the same key row.
- **No duplicate orders:** a repeated request returns the original order, enforced by both the idempotency check and the database's unique constraint.
- **Ownership:** every order query is limited to the signed-in user, so another user's order returns 404.

The simulated payment sits behind a small `PaymentGateway` interface (`charge(amount): PaymentResult`), so a test-mode provider could replace it later without changing the checkout logic. A test-only gateway that always declines is used to check that a failed payment saves nothing.

## 4. REST API

Everything is under `/api` and uses JSON. All errors share one format: `{ "message": string, "code": string, "errors"?: object }`. Lists are paginated with `?page` and `?per_page` (maximum 48). Prices are always in cents.

### Catalog & search (public)

| Method | Path | Purpose |
|---|---|---|
| GET | `/products` | Store listing. Query: `q`, `platform[]`, `region[]`, `genre[]`, `price_min`, `price_max`, `in_stock`, `sort` (`relevance`, `price_asc`, `price_desc`, `newest`, `bestselling`), `page`, `per_page`. Each item includes its lowest price, offer count and whether it's in stock. |
| GET | `/products/filters` | Filter options: platforms, regions, genres and the price range |
| GET | `/products/{slug}` | Product details plus active offers (seller, rating, price, stock), cheapest first. Unknown slug → 404. |
| GET | `/search/suggest?q=` | Up to 8 suggestions for the search bar (title, slug, cover, lowest price). Rate-limited. |

The search results page reuses `/products?q=…&sort=relevance`.

### Homepage (public)

| Method | Path | Purpose |
|---|---|---|
| GET | `/home` | Block layout: `[{ id, type, title, endpoint }]`, in order |
| GET | `/home/banners` | Banner block: currently active banners |
| GET | `/home/best-sellers` | Best-seller block: products ranked by units sold in the last N days |
| GET | `/home/deals` | Deals block: products with the biggest discount of their cheapest offer against the retail price |

The SPA fetches `/home`, then each block's `endpoint` separately and in parallel. A block whose request fails is hidden.

### Cart (public)

| Method | Path | Purpose |
|---|---|---|
| POST | `/cart/quote` | Body `{ items: [{ offer_id, quantity }] }`. Returns current prices, available stock, totals and `problems[]` (out of stock, quantity reduced, offer unavailable). |

### Auth (Sanctum SPA, session cookie)

| Method | Path | Purpose |
|---|---|---|
| GET | `/sanctum/csrf-cookie` | Sets the CSRF cookie before sign-in or registration |
| POST | `/auth/register` | Name, email, password. Signs the user in. Rate-limited. |
| POST | `/auth/login` | Rate-limited |
| POST | `/auth/logout` | |
| GET | `/auth/user` | Current user, or 401 |

### Checkout & orders (signed in)

| Method | Path | Purpose |
|---|---|---|
| POST | `/checkout` | Header `Idempotency-Key`. Body `{ items: [{ offer_id, quantity }], expected_total_cents }`. The atomic checkout (§3). **201** with the new paid order and its keys · **200** with the existing order for a repeated key · **409** `price_changed` / `insufficient_stock` with a fresh quote · **422** for invalid input or a key reused with a different cart. |
| GET | `/orders` | The user's orders, newest first |
| GET | `/orders/{reference}` | Order details with items and keys. Another user's order → 404. |

### System

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | App status, database connection, and whether `pg_trgm` is available. Used for local checks and Render's health check. |

### Not included on purpose
- No admin or CRUD endpoints: content comes from seeders.
- No API versioning: there's one client, and it ships with the API.
- No card or payment fields anywhere (D6).
