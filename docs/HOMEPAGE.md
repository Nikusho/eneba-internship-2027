# Homepage

The landing page is assembled from **blocks**: promotional banners, best sellers and deals. As the assignment
requires, **each block gets its content from its own backend endpoint**. The frontend only displays what it receives,
and nothing is hardcoded in it.

## How it works

```
1. GET /api/home  →  the layout (from the home_blocks table)
   [ { id, type: "banner",       title: "Featured",     endpoint: "/api/home/banners" },
     { id, type: "best_sellers", title: "Best sellers", endpoint: "/api/home/best-sellers?days=30&limit=10" },
     { id, type: "deals",        title: "Top deals",    endpoint: "/api/home/deals?limit=10" } ]

2. The page renders one component per block, by `type`, in that order.
   Each component fetches ITS OWN endpoint, independently and in parallel.
```

| Block | Endpoint | Source |
|---|---|---|
| Banners | `GET /api/home/banners` | `banners` table: active rows within their `starts_at` / `ends_at` schedule, ordered by `position` |
| Best sellers | `GET /api/home/best-sellers?limit&days` | Paid orders: in-stock products ranked by **units sold in the last `days` days**, then by all-time units |
| Deals | `GET /api/home/deals?limit` | Offers: in-stock products whose cheapest offer is furthest below the retail price |

Each block also carries its **"See all" link** (`see_all_url`, from the block's `settings`). Only same-site paths are
accepted, so even the link targets aren't in the frontend.

The best-seller and deal blocks return the same product items as the store (`ProductListItemResource`), so the page
reuses the store's `ProductCard`. Limits are validated (1–24, and `days` 1–365).

**Changing the homepage needs no frontend change.** Reorder, rename, hide or reconfigure blocks in `home_blocks`
(`position`, `title`, `is_active`, `settings`), and edit or schedule banners in `banners`. Unknown block types are
skipped.

## Each block is independent

- **One block fails:** if its endpoint errors or returns nothing, only that block disappears. The others keep
  working. This was verified in the browser by blocking each endpoint in turn.
- **The layout endpoint fails:** the page shows *"The homepage couldn't be loaded"* with **Try again** and a link to
  the store.
- **While loading:** each block shows a skeleton of its final size. The number of placeholder cards comes from the
  block's `limit` in the layout, so nothing jumps when the content arrives (layout shift ≤ 0.011).
- **Safety:** the page only follows endpoints under `/api/home/`.

### Best sellers when the demo orders get old

The demo orders are dated relative to when they were seeded, so over time they fall outside the 30-day window. Best
sellers are therefore ranked by **recent units first, then all-time units**, which means the block never goes empty.
The response's `meta.period` says which one drove the ranking (`recent` or `all_time`). This is covered by a test that
moves every order two years into the past.

## Design (docs/DESIGN.md)

- **Banners:**
  - Desktop: one large banner beside two smaller ones, as in the reference.
  - Mobile: a swipeable row.
  - Our own art: palette gradients and soft shapes, with **no images**, until authorised assets are reviewed (D10).
- **Platform shortcuts:** a row of platform tiles under the banners, like the reference's category icon row. The
  platforms come from `/api/products/filters`, not hardcoded.
- **Product rails:** whole rows only:

  | Screen | Columns | Cards |
  |---|---|---|
  | Desktop | 5, at about 224 px each (the reference uses about 222) | 10 |
  | Tablet | 4 | 8 |
  | Phone | list | 6 |

  "See all" opens the store, sorted to match.
- **Headings:** one screen-reader `h1` for the page and an `h2` per block.

## Code map

| Part | File |
|---|---|
| Endpoints | `app/Http/Controllers/Api/HomeController.php`, `routes/api.php` |
| Queries | `ProductCatalog::bestSellers()`, `ProductCatalog::deals()` in `app/Catalog/ProductCatalog.php` |
| Content | `database/seeders/HomepageSeeder.php` (blocks and banners) |
| Page and blocks | `resources/js/pages/home/HomePage.tsx`, `resources/js/lib/home.ts` |
| Tests | `tests/Feature/Api/HomeTest.php` |

## Verification

- **`HomeTest` (8 tests):**
  - layout order, and that every endpoint it hands out works;
  - reordering and hiding blocks through the database;
  - the banner schedule and active flag;
  - best sellers by recent units, and the all-time fallback;
  - deals ordered by exact discount, all in stock;
  - limit validation, no delisted products, no key codes.
- **Browser at desktop, tablet and mobile widths:**
  - every block loads, with the right card counts and 5 columns on desktop;
  - banner, "See all" and card links work;
  - **with each block endpoint blocked in turn, only that block hides**;
  - when the layout endpoint is down, the page shows a message and "Try again" recovers;
  - no console errors.
