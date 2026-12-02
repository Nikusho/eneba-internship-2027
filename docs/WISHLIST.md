# Wishlist

Signed-in users save games with the heart on any product cover. Their list is stored on the server, so it persists
across sessions and devices. Guests are asked to log in or register.

## Database

```
wishlist_items
  id
  user_id      FK → users     cascadeOnDelete   (a user's list goes with the account)
  product_id   FK → products  cascadeOnDelete, indexed
  created_at, updated_at
  UNIQUE (user_id, product_id)   one entry per game; also serves "my list" lookups
```

- **It saves the game, not an offer.** Prices and sellers change, so "Add to cart" from the wishlist uses the
  product's cheapest in-stock offer at that moment (`cheapest_offer_id`, as on every product card).
- **Delisted products** stay stored, but aren't listed or counted while delisted. They come back if the product
  returns. They do count towards the limit.
- Migration: `2026_12_02_100007_create_wishlist_items_table.php`. **Production needs this migration, with approval,
  before the frontend that uses it goes live.**

## API

All endpoints need a signed-in session (`auth:sanctum`). Changes need the CSRF token, like every other `POST`, `PUT`
or `DELETE`. Rate limit: 60 requests per minute. The user always comes from the session, never from the URL or body,
so nobody can read or change another account's list.

| Endpoint | Answer |
|---|---|
| `GET /api/wishlist` | `200 { data: [product card, …] }`: saved products on sale, newest first, in the same format as `GET /api/products` items (prices, discount, stock, `cheapest_offer_id`). One query, whatever the list size |
| `PUT /api/wishlist/{slug}` | `204`. Saving again changes nothing. Unknown or delisted product → `404`. Full → `422 { code: "wishlist_full", limit: 100 }` |
| `DELETE /api/wishlist/{slug}` | `204`, also when it wasn't saved or the slug is unknown |
| Guests | `401` |

### Duplicates, rapid clicks and the 100-item limit

- **Duplicates are impossible.** The unique key `(user_id, product_id)` plus `INSERT … ON CONFLICT DO NOTHING` make
  any number of repeated or simultaneous saves of the same game a single row.
- **The limit holds under concurrency.** `PUT` locks the user's row (`SELECT … FOR UPDATE`) in a transaction, then
  counts and inserts. Two simultaneous saves for the same user run one after the other, so both can't see 99 and both
  insert. Other users are never blocked. Saving a game that is already saved still succeeds when the list is full.

## Frontend

| Part | File | Behaviour |
|---|---|---|
| State | `resources/js/lib/wishlist.ts` | Loaded once per session (TanStack Query, keyed by the user). Clicks update the screen at once, then sync |
| Heart | `components/wishlist/WishlistButton.tsx` | **Product cards:** top-right of the cover, 44 px button with a 32 px circle. On hover devices at `md`+ it fades in with "Add to cart" and "View offers" on hover or keyboard focus, saved or not (opacity only: it stays in the Tab order and focusing it reveals it). Touch screens and phones always show it. **Product page:** a 44 px outlined square to the right of the title section, no public counter. Outline when not saved, filled yellow when saved. `aria-pressed`, name "Save to wishlist: {title}" |
| Header | `WishlistHeaderLink` (same file) | Heart with a yellow counter badge, like the cart. Desktop and mobile headers, plus "Wishlist" in the mobile menu |
| Page | `pages/wishlist/WishlistPage.tsx` | `/wishlist`: the saved games as normal product cards (heart to remove, "Add to cart", "View offers"), a count, empty and guest states |
| Login note | `pages/auth/AuthPages.tsx` | A guest's heart opens `/login?reason=wishlist&redirect=<page>`. A note explains why, "Create an account" keeps both, and the user returns to the same page |

**Rapid clicks.** Each click immediately sets the product's wanted state on screen; the header counter follows at
once. For each product, at most one request is in flight. When it finishes, the latest wanted state is sent if it
changed. Then the list is re-fetched and the local value dropped. Requests can't overtake each other, and the screen
always ends in the same state as the server. On an error (full, session expired, network), the heart returns to the
server's state and a short message appears under it.

**Logout** first waits (up to 8 s) for pending wishlist and cart changes to reach the server, so nothing just
changed is lost. Logging back in restores the list exactly.

**Account isolation.** The list's cache key includes the user. Logging in or out removes every wishlist query and
drops local pending values. A generation counter makes syncs that were still running for the previous user stop
touching the screen. Their requests were authenticated as that user, so they only ever change that user's list.

**Phones.** The header has five 44 px icons (menu, search, wishlist, cart, account). To fit them, the logo's "demo"
tag shows from 440 px, the wordmark is 16 px below 375 px, and below 360 px only the logo mark shows.

## Tests

- `tests/Feature/Api/WishlistTest.php` (11):
  - guests get `401`;
  - save, list (newest first) and remove;
  - items match store cards;
  - saving and removing are idempotent, and the database refuses duplicate rows;
  - unknown and delisted products can't be saved, and a delisted product is hidden until it returns;
  - accounts are isolated from each other;
  - the limit holds, including saving an already-saved game when full and freeing a slot;
  - the list uses a fixed number of queries (no N+1);
  - deleting a user deletes their list.
- `tests/Feature/Api/WishlistConcurrencyTest.php` (1): two real database sessions. While one save holds the user lock
  for the last free slot, a simultaneous save waits (checked with `lock_timeout`, error 55P03) instead of counting at
  the same time. After the first commits, the second is refused with `wishlist_full`.
- Browser (51 checks, headless Edge; scripts outside the repository):
  - desktop hearts hidden until hover or focus, always visible on phones; product page heart beside the title;
  - guest: heart, login note, redirect and register path;
  - CSRF (`419`);
  - instant heart and counter, one request per change;
  - rapid clicks ending consistent with the server;
  - product page, reload, keyboard (Tab, Space, Enter, focus ring);
  - hover panel never covering the heart;
  - wishlist page: add to cart, remove with focus kept, empty state;
  - simulated full list rolls back with a message;
  - account isolation: A → logout → B → A, including a save still in flight while logging out;
  - phone (390 and 360 px): header fit, heart taps, mobile menu;
  - no layout shift, no console errors.
