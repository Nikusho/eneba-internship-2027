# Catalog API

Public, read-only endpoints for the store, product pages and search. Everything is under `/api` and returns JSON.
Authentication is documented in `docs/AUTH.md`. The cart quote, checkout and order endpoints are documented in
`docs/CHECKOUT.md`, the homepage endpoints in `docs/HOMEPAGE.md`, and the signed-in wishlist endpoints in
`docs/WISHLIST.md`.

## Conventions

- **Money** is always integer cents with a `currency` (`EUR`): `4649` means €46.49.
- **Products are identified by `slug`** (e.g. `elden-ring-steam-global`). A product is one edition: game + platform +
  region. `title` is the game or edition name only. Show platform and region from their own fields.
- **Lowest price** means the cheapest *active* offer *that has stock*. A product with nothing in stock has
  `lowest_price_cents: null` and `in_stock: false`.
- **Digital key codes are never returned** by any catalog endpoint (tested).
- **Errors** always use one format:

  ```json
  { "message": "The selected sort is invalid.", "code": "validation_failed", "errors": { "sort": ["The selected sort is invalid."] } }
  { "message": "Product not found.", "code": "not_found" }
  ```

  | Status | `code` |
  |---|---|
  | 404 | `not_found` |
  | 422 | `validation_failed` (with `errors` per field) |
  | 429 | `too_many_requests` |

## `GET /api/products`

The store listing. All parameters are optional and can be combined.

| Parameter | Type | Description |
|---|---|---|
| `q` | string (≤ 100) | Search by name. Handles partial names, typos and accents (see [Search](#search)). |
| `platform[]` | slug, repeatable | e.g. `platform[]=steam&platform[]=xbox`. Several values match **any** of them. |
| `region[]` | slug, repeatable | e.g. `region[]=global` |
| `genre[]` | slug, repeatable | Products with **any** of the given genres |
| `price_min`, `price_max` | integer cents ≥ 0 | Bound the lowest in-stock price, so they also exclude out-of-stock products. `price_max` must be ≥ `price_min`. |
| `in_stock` | `1` / `0` | `1`: only products with at least one in-stock offer |
| `seller` | seller slug | Only that seller's catalog, with **their** price, discount, stock and offer on each card (`docs/SELLERS.md`). Unknown seller → 422 |
| `discount_min` | `1`, `10`, `25` or `50` | Only products whose **displayed** discount is at least that many percent (`1` = any discount). Implies in stock. Other values → 422; the store's URL accepts exactly the same values |
| `sort` | see below | Default: `relevance` when `q` is given, otherwise `bestselling` |
| `page` | integer ≥ 1 | Default 1 |
| `per_page` | 1–48 | Default 24 |

Different filters combine with **AND**; several values of the same filter combine with **OR**.

| `sort` | Order |
|---|---|
| `relevance` | Exact title, then title starts with the query, then a word starts with it, then closest typo match (needs `q`; otherwise falls back to `bestselling`) |
| `bestselling` | Units sold, most first |
| `price_asc` / `price_desc` | Lowest in-stock price. Out-of-stock products always come last |
| `newest` | Release date, newest first |

Every sort ends with a unique tie-breaker, so paging never shows a product twice or skips one.

**Response** (Laravel's standard paginated format):

```json
{
  "data": [
    {
      "slug": "elden-ring-steam-global",
      "title": "Elden Ring",
      "platform": { "name": "Steam", "slug": "steam" },
      "region": { "name": "Global", "code": "GLOBAL", "slug": "global" },
      "cover_image_url": "/covers/elden-ring.f75d4f8d.webp",
      "release_date": "2022-02-25",
      "currency": "EUR",
      "retail_price_cents": 5999,
      "lowest_price_cents": 4649,
      "discount_percent": 23,
      "in_stock": true,
      "offers_in_stock": 3,
      "cheapest_offer_id": 1
    }
  ],
  "links": { "first": "…", "last": "…", "prev": null, "next": "…" },
  "meta": { "current_page": 1, "per_page": 24, "total": 37, "last_page": 2, "from": 1, "to": 24, "…": "…" }
}
```

`cover_image_url` is a relative URL to our AI-generated artwork (`docs/ARTWORK.md`), or `null` for a product without
artwork. The frontend then renders a generated placeholder cover, and also falls back to it if the image fails to load.
The cart quote (`POST /api/cart/quote`) includes `product.cover_image_url` too.

`cheapest_offer_id` is the cheapest active in-stock offer (ties: lowest id, the same order as the product page's
offers), or `null` when nothing is in stock. Product cards use it for their quick "Add to cart", so no extra request is
needed; the cart quote and checkout re-check price and stock as usual. It is also in homepage blocks and search
suggestions, which use the same list item.

## `GET /api/products/filters`

Everything the filter panel needs, so the frontend hardcodes no options:

```json
{
  "platforms": [{ "name": "Steam", "slug": "steam", "product_count": 17 }],
  "regions": [{ "name": "Global", "slug": "global", "product_count": 20, "code": "GLOBAL" }],
  "genres": [{ "name": "RPG", "slug": "rpg", "product_count": 14 }],
  "price": { "currency": "EUR", "min_cents": 1219, "max_cents": 6629 },
  "in_stock_count": 35,
  "discount_all_count": 37,
  "discounts": [{ "min_percent": 1, "product_count": 34 }, { "min_percent": 10, "product_count": 33 }, …],
  "sorts": ["relevance", "bestselling", "price_asc", "price_desc", "newest"]
}
```

It accepts **the same parameters and validation as `GET /api/products`** (sort and page are ignored). Without
parameters, the counts cover the whole catalog (used by the header, footer and homepage shortcuts).

## Filter counts

The counts are **faceted**.

| Rule | Detail |
|---|---|
| Within a group | Choices are **OR**: Steam or Xbox |
| Between groups | **AND**: (Steam or Xbox) and RPG |
| Each group's counts | Apply all active filters **except that group's own selection**, so each count is the number of results you get by adding that option. With Steam selected, region, genre, discount, availability and price follow Steam, while platform counts stay as they were, so another platform can be added |
| Search | Narrows every group |
| `discount_all_count` | "All products": everything matching the other filters (the discount group is single-choice) |
| `in_stock_count` | Products in stock, with the other filters |
| `price` | Range of the lowest in-stock prices with the other filters, **ignoring the selected price range itself** |
| Zero counts | Every option is listed, including zeros; the store disables them unless selected |
| No duplicates | Genre counts use `count(distinct …)`, and the genre filter is an `EXISTS`, so a product in several genres appears once in a listing and once per genre count |

**Implementation:**
- **One shared filter method.** `ProductCatalog::filtered($filters, except: [...])` holds every filter condition. The
  listing uses it, and so does every count (each count leaving out its own group). A count therefore always equals
  the results of clicking it. Seller profiles will scope both with one extra condition.
- **One query for all the counts.** `ProductCatalog::facetCounts()` combines one aggregate per group with
  `UNION ALL`, covering the whole matching catalog, not a page. A second small query fetches the option names. So
  it's two queries whatever the filters; `FacetTest` checks the query count.
- **Speed:** the counts take about the same time as the listing itself, roughly 1 s against the remote development
  database, mostly network round trips. They load in parallel with the products.

**In the store** (`FilterPanel`):
- the request carries the active filters, without sort or page;
- the previous counts stay visible, dimmed, while new ones load, and **nothing is disabled based on them**;
- options with zero results use native disabled inputs (skipped by Tab), unless selected, so a selection can always
  be removed;
- the price section shows the matching range as a hint.

## Discount

`discount_percent` (cards, product page offers) and the `discount_min` filter use one formula:

```
discount = ((retail − price) × 200 + retail) ÷ (2 × retail)     integer division: whole percent, halves round up
         = 0 when there is no in-stock price (unavailable) or the price isn't below retail
```

- **Where it's implemented:**
  - `ProductCatalog::discountPercent()` in PHP, for the badges;
  - `ProductCatalog::DISCOUNT_SQL`, the same formula in SQL, for filtering and counts.
- **Why integers:** with whole numbers only, an exact half (9.5%) can't round one way on the card and another in the
  filter. A 9.5% discount shows −10% and matches "10% or more"; 9.4% shows −9% and doesn't.
- **Test:** `tests/Feature/Api/DiscountFilterTest.php` checks that every product's badge and the filter agree, plus
  the edge cases.

## `GET /api/products/{slug}`

The product page: details plus every **active** offer. In-stock offers come first, cheapest first; out-of-stock
offers come last.

```json
{
  "data": {
    "slug": "elden-ring-steam-global",
    "title": "Elden Ring",
    "description": "…",
    "platform": { "name": "Steam", "slug": "steam" },
    "region": { "name": "Global", "code": "GLOBAL", "slug": "global" },
    "genres": [{ "name": "Action", "slug": "action" }],
    "works_on": [{ "name": "Windows", "slug": "windows" }],
    "features": ["…"],
    "system_requirements": { "windows": { "minimum": { "os": "…", "processor": "…", "memory": "…", "graphics": "…", "directx": null, "storage": "…", "notes": null }, "recommended": null } },
    "console_details": [],
    "publisher": "Bandai Namco Entertainment",
    "developer": "FromSoftware",
    "release_date": "2022-02-25",
    "cover_image_url": "/covers/elden-ring.f75d4f8d.webp",
    "currency": "EUR",
    "retail_price_cents": 5999,
    "lowest_price_cents": 4649,
    "discount_percent": 23,
    "in_stock": true,
    "offers": [
      {
        "id": 12,
        "seller": { "name": "BudgetBytes", "slug": "budgetbytes", "rating": 3.9, "reviews_count": 640, "is_verified": false },
        "price_cents": 4649,
        "currency": "EUR",
        "discount_percent": 23,
        "stock": 6,
        "in_stock": true
      }
    ]
  }
}
```

The offer `id` is what the cart and checkout use. An unknown or delisted slug returns `404` / `not_found`.

`works_on` lists the verified devices of this edition, PC systems first, or `[]` (`docs/COMPATIBILITY.md`).

`description` has paragraphs separated by a blank line. `features` lists gameplay features. `system_requirements`
has a key per listed PC platform (`windows`, `macos`, `linux`, in that order), each with `minimum` and `recommended`
(`null` when the store lists none, unlisted values `null`); it is `{}` for console editions, which have
`console_details: [{ label, value }]` instead (`docs/PRODUCT_DETAILS.md`).

## `GET /api/search/suggest?q=`

Up to 8 best matches for the header search bar, in the same item format as the listing. `q` is required (2–100
characters). Rate-limited to 60 requests per minute per client. For a full results page, use
`/api/products?q=…` instead: it supports filters, sorting and paging.

## Search

Titles and queries are normalised the same way (`Product::normalizeForSearch`): lowercase, accents removed,
punctuation removed. So `Pokémon`, `pokemon` and `POKÉMON` match alike, and `baldur's gate` matches
`Baldur's Gate 3`.

A product matches when either:
1. **A word in its title starts with the query**: partial names. `witch` matches *The Witcher 3*. Because titles don't
   include platform names, `witch` doesn't match every Nintendo **Switch** listing.
2. **The query is a close typo** of part of the title: PostgreSQL `pg_trgm` `word_similarity ≥ 0.55`. `cyberpnk`
   matches *Cyberpunk 2077*, and `hollow kinght` matches *Hollow Knight*.

The 0.55 threshold was measured on the demo catalog. The weakest real typo scores 0.57, and the strongest wrong match
scores 0.50 (`mario` vs *Marvel's Spider-Man 2*). `tests/Feature/Api/SearchTest.php` keeps both sides of that
boundary covered.
