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

- **Banners** (details in § Banners below):
  - Desktop: a **hero carousel** (4 slides) beside **two secondary banners**. Tablet: the hero full width, the two
    banners side by side. Phone: the hero with its text below the artwork, then the two banners as a swipe row.
  - Original AI-generated artwork (`docs/ARTWORK.md`); a banner without artwork falls back to our gradient.
- **Platform shortcuts:** a row of tiles under the banners. Each platform has its own generic icon (no platform
  logos), keyed by slug in the frontend. The platforms and their **game counts** come from `/api/products/filters`.
  If that endpoint fails, only the shortcuts hide.
- **Product rails:** whole rows only:

  | Screen | Columns | Cards |
  |---|---|---|
  | Desktop | 5, at about 224 px each (the reference uses about 222) | 10 |
  | Tablet | 4 | 8 |
  | Phone | list | 6 |

  "See all" opens the store, sorted to match.
- **Headings:** one screen-reader `h1` for the page and an `h2` per block.

## Banners

**Content is backend-driven.** `GET /api/home/banners` returns the active banners within their schedule, by
`position`:

```
{ id, slug, placement: "hero" | "side", eyebrow, title, subtitle, cta_label, cta_url,
  image: null | { url, variants: [{ url, width, height, crop: "wide" | "narrow" }] } }
```

- **`banners` columns:**
  - `slug` (unique), `placement` (`hero` or `side`, checked by the database), `eyebrow`;
  - `title`, `subtitle`, `cta_label`, `cta_url`;
  - `image_url` and `image_variants` (JSON), `image_license`;
  - `position`, `is_active`, `starts_at`, `ends_at`.
- **Changing banners needs no frontend change:** edit, reorder, schedule or hide rows. The frontend shows up to two
  `side` banners; if there are none, the hero takes the full width.
- **Copy accuracy:** the headlines and links were checked against the catalog. `BannersTest` fails if the "up to 60%"
  claim stops being true or a genre banner would lead to an empty store.
- **Discount links:** the Winter Sale button and the Top deals "See all" both open `/store?discount_min=1` (every
  discounted game; `docs/API.md` § Discount).

**Hero carousel** (`resources/js/pages/home/Banners.tsx`):

| Feature | How |
|---|---|
| Swipe | Native horizontal scrolling with scroll snapping (no library); arrows, dots and autoplay scroll it |
| Arrows and dots | Arrows on tablet and desktop; dots everywhere, with "Show slide 2 of 4: {title}" names and `aria-current`. Prev/next wrap around |
| Autoplay | Every 7 s. Pauses on hover, keyboard focus, a hidden tab and the pause button (`aria-pressed`). Off with reduced motion (then switching is instant) |
| Accessibility | Carousel and slide roles with "1 of 4" labels. Slides that aren't showing are `inert`, so only the visible slide's button is in the Tab order. Left/Right arrow keys switch slides while a carousel control has focus. The live region is polite only when not autoplaying |
| No layout shift | All slides share the tallest slide's height, and the controls sit on a fixed-ratio overlay outside the moving slides. Measured: identical heights and page positions across slides, CLS 0.0006 (desktop) and 0.003 (phone) |
| Images | Phones: 4:3 "narrow" crop; tablet and desktop: 12:5 "wide" crop, each with `srcset`/`sizes`. The first slide loads eagerly with high priority, the next slide is fetched ahead, and the others load lazily |
| Fallback | A missing or failing image shows our gradient |

**Secondary banners:** each is one link (no nested controls), with the artwork, a dark fade, the title, subtitle and
"Explore →". The artwork zooms slightly on hover (not under reduced motion).

**Phone space:** with a 390 × 844 screen, the banners and shortcuts take 644 px (carousel 397, banner row 119,
shortcuts 72). "Best sellers" starts at 791 px, and the first product at 837 px, within the first screen.

### Banner artwork

- Same pipeline as the product covers (`docs/ARTWORK.md`): sources in `../eneba-banners-source`, 1536 × 1024
  (3:2, ChatGPT), never modified.
- `npm run banners` (`scripts/build-banners.mjs`, settings in `scripts/banners.json`):
  - validates every source;
  - crops by a per-image focus point;
  - writes WebP (quality 80, metadata stripped, content-hashed names) plus `manifest.json` to `public/banners/`.
- **Crops:**

  | Placement | Ratio | Widths |
  |---|---|---|
  | Hero, desktop (wide) | 12:5 | 1536, 1152, 768 |
  | Hero, phone (narrow) | 4:3 | 1024, 640 |
  | Side | 5:2 | 960, 480 |

  24 files, 1.5 MB in total. A desktop visitor downloads about 100–140 KB for the visible hero slide.
- `HomepageSeeder` reads the manifest (`App\Catalog\BannerManifest`) and upserts the banners by slug.
- **Production (with approval):** push, then `php artisan migrate`, then `php artisan db:seed --class=HomepageSeeder`.
  The seeder only touches `home_blocks` and `banners`.

## Code map

| Part | File |
|---|---|
| Endpoints | `app/Http/Controllers/Api/HomeController.php`, `routes/api.php` |
| Queries | `ProductCatalog::bestSellers()`, `ProductCatalog::deals()` in `app/Catalog/ProductCatalog.php` |
| Content | `database/seeders/HomepageSeeder.php` (blocks and banners), `app/Catalog/BannerManifest.php` |
| Page and blocks | `resources/js/pages/home/HomePage.tsx` (blocks, platform shortcuts), `Banners.tsx` (carousel, secondary banners), `resources/js/lib/home.ts` |
| Banner artwork | `scripts/build-banners.mjs`, `scripts/banners.json`, `public/banners/` |
| Tests | `tests/Feature/Api/HomeTest.php`, `tests/Feature/Api/BannersTest.php` |

## Verification

- **`HomeTest` (9 tests):**
  - layout order, and that every endpoint it hands out works;
  - reordering and hiding blocks through the database;
  - the banner schedule and active flag;
  - best sellers by recent units, and the all-time fallback;
  - deals ordered by exact discount, all in stock;
  - limit validation, no delisted products, no key codes.
- **`BannersTest` (8 tests):**
  - four hero slides and two side banners, in order, with their content;
  - image variants per placement, and every image file on disk at its declared size and ratio;
  - nothing unlisted is shipped, and a banner without artwork returns no image;
  - placement and slug are enforced by the database;
  - re-seeding changes nothing, and scheduling still applies;
  - the promotional copy matches the catalog.
- **Browser, banners (40 checks):**
  - slides, arrows, dots, wrap-around, keyboard, focus ring;
  - autoplay pausing on hover, the pause button and a hidden tab;
  - reduced motion;
  - eager first image, next slide prefetched, later slides lazy;
  - no layout shift when switching, on desktop and phone;
  - phone crop, a real touch swipe, and the space before the catalog;
  - tablet layout, side-banner links and hover zoom;
  - six distinct platform icons with API counts;
  - image fallback, and the banners or filters endpoint failing without affecting the rest.
- **Browser at desktop, tablet and mobile widths:**
  - every block loads, with the right card counts and 5 columns on desktop;
  - banner, "See all" and card links work;
  - **with each block endpoint blocked in turn, only that block hides**;
  - when the layout endpoint is down, the page shows a message and "Try again" recovers;
  - no console errors.
