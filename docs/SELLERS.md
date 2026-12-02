# Seller profiles

Every seller has a public profile at `/sellers/{slug}`: who they are, how they're doing, and their offers. Seller
names on product pages (the best-price box and every offer row) link to it.

## Data

`sellers`:

| Column | Notes |
|---|---|
| `name`, `slug` | Both unique |
| `rating` | 0–5, checked by the database |
| `reviews_count` | Fictional, kept in proportion to the demo's order history |
| `is_verified` | |
| `member_since` | Date, added on day 4; fictional join date |
| `about` | Up to 300 characters, added on day 4 |

Migration: `2026_12_02_100010_add_profile_fields_to_sellers_table.php`. On production the profile data is applied
with `php artisan db:seed --class=SellerProfileSeeder`, which only updates those seller columns (not CatalogSeeder).

- **Statistics are calculated, never stored**, so they can't go out of date.
- **Review counts:** the original demo values were in the thousands (up to 18,240) while the whole demo has a few
  dozen orders. They're now 12–48, so "24 completed sales · 48 reviews" reads plausibly. `SellerTest` keeps them at
  100 or fewer.

## API

`GET /api/sellers/{slug}` returns the profile, or 404 for an unknown seller. It's **one query**, with the statistics
as subqueries:

```json
{ "data": {
    "name": "PixelVault", "slug": "pixelvault", "rating": 4.9, "reviews_count": 48, "is_verified": true,
    "member_since": "2019-03-14", "about": "Fast, reliable keys for PC and console. …",
    "stats": { "completed_sales": 24, "active_offers": 23, "offers_in_stock": 23 } } }
```

| Statistic | Definition |
|---|---|
| `completed_sales` | Keys sold through **paid orders** of this seller's offers (`order_items.quantity`). It rises right after a checkout and ignores other sellers |
| `active_offers` | Active offers on products that are on sale |
| `offers_in_stock` | Those of them with at least one available key |

**The seller's catalog** uses the store's endpoints with `seller={slug}`:

| Endpoint | Behaviour |
|---|---|
| `GET /api/products?seller=pixelvault` | Same filters, sorting and pagination as the store |
| `GET /api/products/filters?seller=pixelvault` | Faceted counts within the seller (`docs/API.md` § Filter counts) |
| Unknown seller | 422 on both |

How the scope works (`ProductCatalog::base($seller)`):
- **Which products:** those with an active offer from the seller. Inactive offers and delisted products are left
  out. An offer with no keys left shows "Out of stock".
- **Which offer:** the price summary uses **only this seller's offer**. Each card's price, discount, stock and
  `cheapest_offer_id` are theirs, even when another seller is cheaper. So "Add to cart" on their page adds their
  offer.
- **Filtering:** the scope sits under `ProductCatalog::filtered()`, so the listing and every count use the same
  conditions as the store.

## Page

`resources/js/pages/sellers/SellerPage.tsx`

- **Profile bar** (compact, like the reference):
  - avatar: our initial-letter style with a colour from the slug (`SellerAvatar`), also used in the offer rows;
  - the name with "Verified seller", **above one row of statistics**, each with an icon, a value and a label: rating
    (with review count), completed sales, active offers, in stock and member since. On wide screens they are spread
    evenly over the full width (five equal columns with dividers); they wrap into three, then two columns on
    smaller screens;
  - the full description below, never shortened, so everyone can read all of it;
  - about 160 px tall on desktop. No statistics we don't have (response times, feedback percentages).
- **"Offers from {name}":** the store's own catalog area (`Catalog` in `StorePage.tsx`) with `seller` set. Filters
  with faceted counts, chips, sort, pagination and the phone drawer all work as in the store.
  - The URL stays on the seller page, e.g. `/sellers/pixelvault?platform[]=steam`; pagination links follow the
    current page.
  - Cards say "Price" instead of "From", because each shows one seller's offer.
- **States:** a loading skeleton the size of the header (no layout shift), and "Seller not found" with a link to the
  store.
- **Breadcrumb:** Store › {seller}.

## Tests

- **`tests/Feature/Api/SellerTest.php` (11):**
  - the profile with independently calculated statistics;
  - completed sales rise after a paid checkout and ignore other sellers;
  - an unknown seller gives 404 (profile) and 422 (listing, filters);
  - review counts are realistic;
  - the listing has exactly the seller's products;
  - each card has the seller's price, discount, stock and offer, even when another seller is cheaper;
  - inactive offers and delisted products are left out, and sold-out offers are out of stock;
  - filters, sort and pagination work within the seller;
  - faceted counts equal the scoped listing totals;
  - product page offers link to their own seller;
  - the profile uses one query.
- **Browser:** 20 checks for the profile and catalog; the profile bar layout is also checked by the Buy now suite
  (25 checks, `docs/CHECKOUT.md` § Buy now).
- **Earlier browser checks (20):**
  - links from the best-price box and every offer row;
  - the profile against the API;
  - every card's price against the seller's offer on the product page (13 products are cheaper elsewhere, yet show
    this seller's price);
  - "Price" label; Add to cart adds the seller's offer;
  - scoped faceted counts, staying on the seller URL, chip removal;
  - "Seller not found";
  - phone layout and filter drawer;
  - no layout shift, no console errors.
