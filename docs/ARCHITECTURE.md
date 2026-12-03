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

Implemented in `database/migrations/2026_12_01_*` and `app/Models`. All money is **integer cents** in a single
currency (EUR). Every rule below that says *(DB)* is enforced by PostgreSQL itself, not only by application code.

### Tables

**Catalog**
```
platforms        id · name (unique) · slug (unique)                Steam, PlayStation, Xbox, Nintendo…
regions          id · name (unique) · code (unique) · slug (unique) Global, Europe, North America…
genres           id · name (unique) · slug (unique)
product_genre    product_id → products (cascade) · genre_id → genres (cascade)    PK (product_id, genre_id)

products         id · slug (unique)
                 title                  game/edition name only ("Pokémon Scarlet"); platform and region
                                        come from their own columns, so they don't pollute search
                 search_text            lowercase, accent-free title; set by the Product model on save
                 description
                 platform_id → platforms (restrict) · region_id → regions (restrict)
                 publisher · developer · release_date
                 retail_price_cents     > 0 (DB); reference price for deal discounts
                 cover_image_url · image_source_url · image_license    (docs/ARTWORK.md)
                 is_active · timestamps
```

**Marketplace & inventory**
```
sellers          id · name (unique) · slug (unique) · rating 0–5 (DB) · reviews_count ≥ 0 (DB) · is_verified · member_since · about (docs/SELLERS.md)

offers           id · product_id → products (restrict) · seller_id → sellers (restrict)
                 price_cents > 0 (DB) · currency char(3) 'EUR' · is_active
                 UNIQUE (product_id, seller_id)          one offer per seller per product

product_keys     id · offer_id → offers (restrict)
                 code (UNIQUE across all offers)          fictional, e.g. "DEMO-7KQ2-XM4P-9TLA"
                 status 'available' | 'sold' (DB)
                 order_item_id · sold_at · revealed_at   (first "Display key"; only on sold keys, DB)
                 FK (order_item_id, offer_id) → order_items (id, offer_id) (restrict)
```

**Orders**
```
orders           id · reference (ULID, unique; used in URLs) · user_id → users (restrict)
                 status 'paid' (DB; only successful checkouts create orders)
                 currency · subtotal_cents ≥ 0 · total_cents ≥ 0 (DB)
                 payment_provider 'simulated' · payment_reference (unique) · paid_at
                 idempotency_key (uuid) · request_hash (SHA-256 of the cart)
                 UNIQUE (user_id, idempotency_key)

order_items      id · order_id → orders (cascade) · offer_id → offers (restrict)
                 product_title · seller_name           copied at purchase time
                 unit_price_cents > 0 · quantity > 0 (DB)
                 line_total_cents = unit_price_cents × quantity (DB)
                 UNIQUE (id, offer_id)                  target of the product_keys composite FK
```

**Homepage**
```
home_blocks      id · type 'banner' | 'best_sellers' | 'deals' (DB) · title · position · is_active
                 settings (jsonb, e.g. {"limit": 8, "days": 30})
banners          id · slug (unique) · placement 'hero' | 'side' (DB) · eyebrow · title · subtitle · cta_label · cta_url
                 image_url · image_variants (jsonb) · image_source_url · image_license
                 position · is_active · starts_at · ends_at (ends_at > starts_at, DB)
```

**Wishlist** (`docs/WISHLIST.md`) **and account cart** (`docs/CHECKOUT.md`)
```
wishlist_items   id · user_id (FK, cascade) · product_id (FK, cascade, indexed) · timestamps
                 UNIQUE (user_id, product_id)          one entry per game; repeated saves are a no-op
cart_items       id · user_id (FK, cascade) · offer_id (FK, cascade, indexed) · quantity 1–10 (DB) · timestamps
                 UNIQUE (user_id, offer_id)            no prices: the quote and checkout always re-price
devices          id · slug (unique) · name · position   (Windows … Nintendo Switch)
product_device   product_id · device_id (both FK, cascade) · PK (product_id, device_id)   verified compatibility
system_requirements id · product_id (FK, cascade) · platform · tier · os · processor · memory · graphics · directx
                 · storage · notes · UNIQUE (product_id, platform, tier)   (products also: features, console_details jsonb)
```

Laravel's base tables (`users`, `sessions`, `cache`, `jobs`, …) come from the framework's migrations. Sessions use the
`sessions` table in production, and files locally.

### Relationships

```
platform 1─* product *─1 region
product  *─* genre                        (product_genre)
product  1─* offer *─1 seller
offer    1─* product_key
user     1─* order 1─* order_item *─1 offer
user     *─* product                       (wishlist_items)
user     *─* offer                         (cart_items, with quantity)
product  *─* device                        (product_device; docs/COMPATIBILITY.md)
order_item 1─* product_key                (the keys delivered for that line; same offer, enforced by the DB)
home_blocks: layout only; each block type reads its own source (banners table, orders, offers)
```

### Delete behaviour

| Foreign key | On delete | Why |
|---|---|---|
| products → platforms, regions | restrict | A platform or region can't disappear from under its products |
| product_genre → products, genres | cascade | Link rows belong to the things they link |
| offers → products, sellers | restrict | An offer may have order history |
| orders → users | restrict | Order history is never lost by deleting a user |
| order_items → orders | cascade | Items are part of their order, but see the next row |
| product_keys → order_items | restrict | An order with delivered keys can't be deleted at all |
| order_items → offers, product_keys → offers | restrict | Sold offers and inventory can't be orphaned |

### Inventory consistency

- **Stock is calculated, not stored:** it's the number of an offer's keys with `status = 'available'`
  (`Offer::availableKeys()`, used with `withCount`). There's no counter that can drift out of sync with the keys.
- **A key is either available or sold, never in between (DB):**
  `available` ⇒ no `order_item_id` and no `sold_at`; `sold` ⇒ both are set.
- **A sold key belongs to an order item for the same offer (DB):** the composite foreign key
  `(order_item_id, offer_id) → order_items (id, offer_id)`. While `order_item_id` is NULL, Postgres doesn't check it.
- **A key code exists only once (DB):** unique across all offers.
- **Key codes are hidden from JSON by default** (`#[Hidden(['code'])]` on `ProductKey`). They are only shown,
  deliberately, to the buyer on their own paid order.
- **Left to the checkout code (§3) and its tests:** that the number of keys delivered for an order item equals its
  `quantity`. A table constraint can't count rows in another table.

### Indexes

- **Every foreign key column has an index.** Postgres doesn't create these automatically. `offers.product_id` and
  `product_genre.product_id` are covered by the leading column of their unique key or primary key.
- `products.search_text`: **GIN trigram index** (`gin_trgm_ops`) for fuzzy search.
- `product_keys (offer_id, id) WHERE status = 'available'`: **partial index** for stock counts and key allocation
  (`… WHERE offer_id = ? AND status = 'available' ORDER BY id LIMIT n FOR UPDATE SKIP LOCKED`).
- `products.release_date` for "newest" sorting, and `orders (user_id, created_at)` for order history.

### Design notes

1. **A product is one edition of a game** (game + platform + region), as on Eneba. A `game_id` could be added later
   to link editions together.
2. **No pending orders and no reservations.** Payment is a simulated action inside the checkout transaction (D6), so
   an order exists only once it has been paid for.
3. **`search_text`** is filled in by `Product::normalizeForSearch()` (lowercase, accents and punctuation removed).
   The same function is applied to search queries, so both sides match.
4. **Orders use a ULID `reference`** in URLs. The numeric `id` stays the primary key but is never exposed.
5. **Key codes are fictional and stored in plain text.** Encrypting them is on the optional list.

### Demo data

`php artisan db:seed` (development only so far) loads 38 products (37 active), 6 platforms, 4 regions, 12 genres,
5 fictional sellers, about 100 offers, about 790 fictional `DEMO-XXXX-XXXX-XXXX` keys, the homepage blocks and banners,
and 17 synthetic orders from 5 fictional `@example.test` buyers. The source is `database/seeders/data/catalog.php`.

Seeding is **repeatable**: everything is upserted by its natural key, and key codes are deterministic, so a re-run
only adds what's missing. Sold keys are never reset, and orders are never updated or deleted (demo orders are matched
by a fixed idempotency key). `tests/Feature/Database/DemoSeederTest.php` checks this, including a real customer's order
surviving a re-seed.

## 3. Checkout: the atomic transaction (D6)

**Implemented in `app/Checkout/CheckoutService.php`. `docs/CHECKOUT.md` has the full explanation and test evidence.**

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
      (The database rejects a key whose offer differs from the order item's offer.)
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

The catalog endpoints are implemented and documented in detail in **`docs/API.md`** (parameters, response
shapes, search behaviour). The summary below is the full planned API.

Everything is under `/api` and uses JSON. All errors share one format: `{ "message": string, "code": string, "errors"?: object }`. Lists are paginated with `?page` and `?per_page` (maximum 48). Prices are always in cents.

### Catalog & search (public)

| Method | Path | Purpose |
|---|---|---|
| GET | `/products` | Store listing. Query: `q`, `platform[]`, `region[]`, `genre[]`, `price_min`, `price_max`, `in_stock`, `sort` (`relevance`, `price_asc`, `price_desc`, `newest`, `bestselling`), `page`, `per_page`. Each item includes its lowest price, offer count and whether it's in stock. |
| GET | `/sellers/{slug}` | Seller profile with calculated statistics (completed sales from paid orders, active offers, in stock); `docs/SELLERS.md` |
| GET | `/products/filters` | Filter options with **faceted counts**: same parameters as `/products`; each group counts with the other groups' filters (`docs/API.md` § Filter counts) |
| GET | `/products/{slug}` | Product details plus active offers (seller, rating, price, stock), cheapest first. Unknown slug → 404. |
| GET | `/search/suggest?q=` | Up to 8 suggestions for the search bar (title, slug, cover, lowest price). Rate-limited. |

The search results page reuses `/products?q=…&sort=relevance`.

### Account cart (signed in; `docs/CHECKOUT.md`)

| Method | Path | Purpose |
|---|---|---|
| GET | `/cart` | The account's cart lines |
| PUT | `/cart/items/{offer}` | Set a quantity (idempotent). 404 unknown/unavailable, 422 `cart_full` at 20 lines |
| DELETE | `/cart/items/{offer}` | Remove a line (idempotent) |
| POST | `/cart/merge` | Merge a guest cart at login (higher quantity wins); reports what was left out |

### Wishlist (signed in; `docs/WISHLIST.md`)

| Method | Path | Purpose |
|---|---|---|
| GET | `/wishlist` | The user's saved products on sale, newest first, as product cards |
| PUT | `/wishlist/{slug}` | Save (idempotent). 404 unknown/delisted, 422 `wishlist_full` at 100 |
| DELETE | `/wishlist/{slug}` | Remove (idempotent) |

### Homepage (public)

| Method | Path | Purpose |
|---|---|---|
| GET | `/home` | Block layout: `[{ id, type, title, endpoint, settings }]`, in order. Implemented; see `docs/HOMEPAGE.md`. |
| GET | `/home/banners` | Banner block: active, scheduled banners with placement (hero carousel or side), copy, link and responsive image variants |
| GET | `/home/best-sellers` | Best-seller block: in-stock products ranked by units sold in the last N days, then all-time units (never empty) |
| GET | `/home/deals` | Deals block: products with the biggest discount of their cheapest offer against the retail price |

The SPA fetches `/home`, then each block's `endpoint` separately and in parallel. A block whose request fails is hidden.

### Cart (public)

| Method | Path | Purpose |
|---|---|---|
| POST | `/cart/quote` | Body `{ items: [{ offer_id, quantity }] }`. Returns `lines[]` with current price, stock and a `problem` per line (`unavailable`, `out_of_stock`, `quantity_reduced`), plus `total_cents` and `has_problems`. Implemented; see `docs/CHECKOUT.md`. |

### Auth (Sanctum SPA, session cookie)

| Method | Path | Purpose |
|---|---|---|
| GET | `/sanctum/csrf-cookie` | Sets the CSRF cookie before sign-in or registration |
| POST | `/auth/register` | Name, email, password. Signs the user in. Rate-limited (10/min per IP). |
| POST | `/auth/login` | Rate-limited (5/min per account, 20/min per IP) |
| POST | `/auth/logout` | |
| GET | `/auth/user` | Current user, or `{ "data": null }` for guests (implemented; see `docs/AUTH.md`) |

### Checkout & orders (signed in)

| Method | Path | Purpose |
|---|---|---|
| POST | `/checkout` | Header `Idempotency-Key`. Body `{ items: [{ offer_id, quantity }], expected_total_cents }`. The atomic checkout (§3). **201** with the new paid order and its keys · **200** with the existing order for a repeated key · **409** `cart_changed` / `price_changed` / `insufficient_stock` with a fresh `quote` · **402** `payment_declined` · **422** for invalid input, a missing key (`idempotency_key_missing`) or a key reused with a different cart (`idempotency_key_reused`). Implemented; see `docs/CHECKOUT.md`. |
| GET | `/orders` | The user's orders, newest first, 10 per page, without key codes |
| GET | `/orders/{reference}` | Order details with items (artwork, platform, region, key count, first reveal, activation steps), **never key codes**. Another user's order → 404. |
| POST | `/orders/{reference}/items/{line}/keys` | **Display key:** the codes of one order line, for its owner only (404 otherwise), `Cache-Control: no-store`; records the first reveal per key. 30/min. `docs/CHECKOUT.md` § Key reveal |

### System

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | App status, database connection, and whether `pg_trgm` is available. Used for local checks and Render's health check. |

### Not included on purpose
- No admin or CRUD endpoints: content comes from seeders.
- No API versioning: there's one client, and it ships with the API.
- No card or payment fields anywhere (D6).
