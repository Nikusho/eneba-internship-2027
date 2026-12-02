# Cart and checkout

Users pick a seller's offer, add it to the cart, change quantities, pay (simulated), receive their demo keys, and find
them again in their order history. This document explains how that works and how it guarantees the three things that
matter most:

1. **A key is never sold twice**, even when buyers check out at the same moment.
2. **An outdated price is never charged.**
3. **Clicking "Pay" twice never creates two orders.**

## The journey

```
Product page ──"Add to cart"──► 1 Cart (/cart) ──► 2 Payment (/checkout) ──"Pay"──► 3 Get your product (/checkout/complete/{ref})
            └──"Buy now"────────── (Cart skipped) ──► 2 Payment (/checkout?buy=…)          │
                                       │                     │                                 │
                       POST /api/cart/quote          POST /api/checkout                GET /api/orders/{ref}
                       (prices + stock)              (one transaction)                 (keys, owner only)
```

| Step | What happens |
|---|---|
| **Add to cart** | Every in-stock seller row has "Add to cart". The best-price box has **Buy now** (adds and opens the cart) and an add-only icon button. The header badge counts the keys |
| **Cart** (`/cart`) | Open to guests. Each line shows product, platform, region, seller, price and quantity (− / +, capped at stock and 10). Items can be removed. Prices come from the server, never from the browser |
| **Sign in** | Checking out needs an account. Guests see "Log in to check out", and return to checkout after logging in or registering |
| **Checkout** (`/checkout`) | A final review and one button: **"Pay €X (simulated)"**. No card details exist anywhere (decision D6) |
| **Confirmation** (`/checkout/complete/{reference}`) | Step 3, "Get your product": "Payment successful", each purchased product with artwork, platform, region, seller, quantity and price, and its keys with a copy button. The cart is emptied (cart checkout only). Reloading is safe: it only reads the order. `/orders/{reference}` shows the same order in the normal site layout |
| **Order history** (`/orders`) | Linked from the account page and the mobile menu. Lists orders newest first; each opens the same order page with its keys |

## Layout (checkout shell)

`/cart`, `/checkout` and `/checkout/complete/{reference}` use `CheckoutShell` (`resources/js/components/checkout/`).
It has a simplified header with our logo (linking home) and three progress steps, and no search, navigation or
account menu. A slim footer has a "Continue shopping" link. Login, registration, order history and order detail keep
the normal site layout.

| Page | Cart | Payment | Get your product |
|---|---|---|---|
| `/cart` | current | upcoming | upcoming |
| `/checkout` (from the cart) | completed, links back to `/cart` | current | upcoming |
| `/checkout?buy=…` (Buy now) | **skipped** (no link: the cart isn't involved) | current | upcoming |
| `/checkout/complete/{ref}` | completed (skipped after Buy now, `?via=buy_now`) | completed | current |

- **Steps:** the step comes from the route, so it always reflects the real stage. The steps are an `ol` in
  `nav aria-label="Checkout progress"`, with `aria-current="step"` and "(completed)" / "(skipped)" text for screen
  readers.
- **Checkout page** (lg): the payment method on the left (one option, "Simulated payment (demo)", preselected; no
  payment brands, fees or donations), and the order summary, total and Pay on the right.
  - The summary shows, per line: artwork, product name, platform and region, seller, quantity and price. Buy now keeps
    its quantity stepper.
  - Phones read summary → payment method → total and Pay.
- **Unchanged by the redesign:** the quote, `expected_total_cents`, the per-purchase Idempotency-Key, 409/402/429
  handling and the express isolation. Success now navigates to `/checkout/complete/{ref}` (with `?via=buy_now`
  for Buy now).

## Where things live

### Where the cart lives (decision D11, revised on day 4)

Carts hold only `{ offer_id, quantity }`, never prices.

| Who | Where | Notes |
|---|---|---|
| **Guest** | `localStorage` (`marketplace-cart-v1`) | A temporary cart; survives reloads, in sync across tabs |
| **Signed in** | The server: table `cart_items` (`user_id`, `offer_id`, `quantity` 1–10, `UNIQUE (user_id, offer_id)`) | Follows the account across sessions and devices. The browser keeps it **in memory only**, so nothing of an account stays in storage for the next person |

**API (signed in, CSRF, 120/min; the user always comes from the session):**

| Endpoint | Behaviour |
|---|---|
| `GET /api/cart` | `{ data: { items: [{ offer_id, quantity }] } }`, oldest line first |
| `PUT /api/cart/items/{offer}` `{ quantity }` | Sets the exact quantity (1–10), so repeating it is harmless. Unknown or unavailable offer → 404 (an existing line can still be changed; the quote flags it). A 21st line → 422 `cart_full` |
| `DELETE /api/cart/items/{offer}` | Removes the line (idempotent) |
| `POST /api/cart/merge` `{ items }` | Moves a guest cart into the account (below). Returns the cart plus `not_added`, `reduced` and `unavailable` offer ids |

The 20-line limit holds under concurrency: changes that add a line lock the user's row, as the wishlist does.

**Login.** The guest cart is handed to that account and leaves guest storage. For an offer in both carts the **higher
quantity wins**, so a retried merge gives the same result. Lines are capped at 10 keys, and new lines are added until
the account has 20. The user is told what didn't fit, what is no longer available and what was reduced, in a
dismissible message under the header.

**A failed merge can't leak.** Until the merge succeeds, the guest items wait under a tag of that account only (an
FNV hash, not the email). They are retried for that account on the next visit or tab focus, and **dropped** on logout
or when a different account signs in.

**Logout** waits (up to 8 s) for pending cart and wishlist changes to reach the server, then signs out. The cart and
wishlist, with their counters, disappear from the screen; nothing is deleted on the server. Logging back in, on any
device, restores both exactly. Prices and stock are still checked by the quote and at checkout.

**Changes while signed in** show at once and sync per offer, one request at a time with only the latest quantity, so
rapid − / + clicks end in the same state as the server. On an error the cart reloads from the server and says why.
While the app is still checking who is signed in, the cart pages wait and the counters stay hidden, so a guest count
never flashes before the account's.

**Checkout** removes the purchased lines from the account's cart **inside the checkout transaction**. A failed
checkout keeps them, and a replayed request (same Idempotency-Key) doesn't touch the cart.

**The server decides every price.** `POST /api/cart/quote` re-checks the cart on every change. For each line it returns
the current price, the stock and a `problem` if something changed:
- `unavailable`: the offer or product is no longer sold;
- `out_of_stock`;
- `quantity_reduced`: fewer keys are left than requested.

The cart highlights those lines, and checkout stays blocked until the buyer has reviewed them.

## Buy now (express checkout)

Every in-stock offer on a product page (the lowest-price box and every row of "Compare sellers") has **Add to cart**
and **Buy now**. Both use **that offer's ID**, so a buyer can choose any seller, not just the cheapest. The server
prices by offer ID, so that seller's own price is what's charged.

**Buy now buys only that offer and leaves the cart untouched**, including when the cart already holds the same offer.

| Step | What happens |
|---|---|
| Link | `/checkout?buy={offerId}` (and `&qty=2…10` after changing the quantity) |
| Signed out | Login (or register) with `redirect=/checkout?buy=…`, then straight back to the same express checkout. A guest cart is merged into the account as usual and is **not** bought |
| Page | Heading "Buy now" and "You're buying only this offer. Your cart isn't changed." One line, priced by `POST /api/cart/quote`. Quantity − / + limited to 10 and to the stock; the quantity lives in the URL, so a refresh shows the same purchase |
| Pay | `POST /api/checkout` with `source: "buy_now"` and one item. The same transaction as a cart checkout (re-price, lock keys, simulated payment, order, keys sold), but **the saved cart isn't changed** |
| After | The order page. The cart and its counter are exactly as before |

**Validation and safety:**

| Case | Handling |
|---|---|
| `source` | `cart` (default) or `buy_now`; anything else → 422 |
| `buy_now` | Exactly one item, quantity 1–10 → otherwise 422 |
| Unknown, inactive, sold-out offer or too little stock | 409 `cart_changed` with a fresh quote. The page says why, with "See other offers" or a way back to the store |
| Invalid link (`?buy=abc`) | Explained, no Pay button |
| Price changed | 409 `price_changed`. The page shows the new total; paying again is a new attempt |
| Repeated clicks, retries and refreshes | The Idempotency-Key is kept **per purchase in `sessionStorage`** (`checkout-key:{source}:{offer}x{qty}`), so after a refresh, even mid-payment, paying again re-sends the same key and the server returns the order it already created. A key is replaced only after the server refused an attempt (409), and removed after success. The cart checkout uses the same mechanism |

## The checkout transaction

`POST /api/checkout` (signed in) sends:
- `items`: the cart;
- `expected_total_cents`: **the total the buyer is looking at**;
- an **`Idempotency-Key`** header: a random UUID the checkout page creates **once per attempt**.

`App\Checkout\CheckoutService` then does this:

```
0. Same Idempotency-Key used before by this user?
     same cart → return that order (200)        different cart → 422 idempotency_key_reused

BEGIN TRANSACTION
1. Re-price the cart, locking the offer rows (FOR SHARE) so prices can't change mid-checkout.
     anything unavailable / short of stock → 409 cart_changed (+ fresh quote)
2. Server total ≠ expected_total_cents?  → 409 price_changed (+ fresh quote)
3. For each line, lock the exact keys:
     SELECT … FROM product_keys WHERE offer_id = ? AND status = 'available'
     ORDER BY id LIMIT <quantity> FOR UPDATE SKIP LOCKED
     fewer than needed → 409 insufficient_stock
4. Charge the (simulated) payment            declined → 402, nothing saved
5. Create the paid order and its items (prices and names copied onto the items)
6. Mark the locked keys sold and link them to their order item
COMMIT                                        → 201 with the order and its keys
```

Every refusal is thrown **inside** the transaction, so **anything that fails leaves no trace**: no order, no reserved
keys, no payment.

### How each guarantee is enforced

**1. A key is never sold twice**
- `FOR UPDATE SKIP LOCKED` (step 3): when two checkouts run at once, a key locked by one is **skipped** by the other.
  They can never take the same key. The second buyer also gets an immediate answer instead of waiting.
- The database itself backs this up (`docs/ARCHITECTURE.md` §2):
  - a key is either `available` or `sold` with an order item;
  - key codes are unique;
  - a composite foreign key ensures a sold key belongs to an order item **of the same offer**.

**2. An outdated price is never charged**
- The browser never sends a price, only offer ids and quantities. The server re-prices everything (step 1).
- The buyer's `expected_total_cents` must equal the server's total (step 2). If a seller changed the price after the
  buyer saw it, **in either direction**, checkout refuses with 409 and returns the new total. The page shows it,
  together with *"Prices changed… check it, then pay again"*.
- The offer rows stay locked until the order is saved, so the price can't change between the check and the charge.

**3. Clicking "Pay" twice never creates two orders**
- The button is disabled while paying.
- More importantly, **every request in one checkout attempt carries the same `Idempotency-Key`**:
  - A repeat (double click, network retry, back-and-resubmit) finds the existing order and returns it with **200**
    (step 0).
  - Two identical requests at **exactly** the same moment both pass step 0, but the database's
    `UNIQUE (user_id, idempotency_key)` lets only one insert succeed. The other gets a unique-constraint error, which
    the service catches and answers with the winner's order.
- A new key is made only for a genuinely new attempt, e.g. after a 409 price change, because the cart or total is then
  different.

### Ownership and privacy
- **Orders:** `GET /api/orders` and `/api/orders/{reference}` only ever query the signed-in user's orders.
  Someone else's order returns **404** (not 403), so references can't be probed. References are random ULIDs.
- **Key codes** appear only on the order confirmation and the order detail page, for the buyer. They never appear in
  the catalog, the cart quote or the order list (`ProductKey` hides `code` from JSON by default).
- **Shared browsers:** cached order data is cleared on login and logout, so the next person on the same browser
  doesn't see it.

## Code map

| Part | File |
|---|---|
| Quote (prices, stock, problems) | `app/Checkout/CartQuote.php` |
| Checkout transaction | `app/Checkout/CheckoutService.php` |
| Simulated payment | `app/Checkout/PaymentGateway.php` (interface), `SimulatedPaymentGateway.php` (bound in `AppServiceProvider`) |
| Refusals (409 / 402 / 422) | `app/Checkout/CheckoutRejected.php` |
| Endpoints | `app/Http/Controllers/Api/CheckoutController.php`, `OrderController.php`, `routes/api.php` |
| Validation (1–20 lines, distinct offers, quantity 1–10) | `app/Http/Requests/CartRequest.php` |
| Order JSON (keys only on request) | `app/Http/Resources/OrderResource.php` |
| Guest and account cart, merge and handover, quote/checkout/order hooks, idempotency keys | `resources/js/lib/cart.ts` |
| Account cart API | `app/Http/Controllers/Api/AccountCartController.php` |
| Guest/account switching and the cart message | `resources/js/components/cart/AccountCartSync.tsx` |
| Pages | `resources/js/pages/cart/` (cart, checkout, `CheckoutCompletePage`), `resources/js/pages/orders/` (order detail, history) |
| Checkout layout and steps | `resources/js/components/checkout/CheckoutShell.tsx` |
| Buttons | `resources/js/components/cart/` (header cart badge, add to cart) |

## Verification

| Check | Result |
|---|---|
| Browser, checkout layout (18 checks) | Checkout layout on `/cart` (empty and with items): logo, no search or navigation; guest → login → register → `/checkout`; step states on every page (cart, checkout from the cart with the link back, Buy now with Cart skipped, confirmation with and without `via=buy_now`); summaries equal the server quote (artwork, name, platform · region, seller, quantity, price, total); one simulated method, no fees or brands; after paying: one request, the confirmation shows the product and its delivered keys, cart emptied; Buy now leaves the cart unchanged; reloading the confirmation creates nothing; `/orders/{ref}` keeps the site layout; invalid Buy now link; 320–1920 px with no overflow and the phone/desktop order; no console errors |
| `tests/Feature/Api/CheckoutTest.php` (20) | **Quote:** prices, stock, problems, no key codes, validation. **Checkout:** paid order with exactly the delivered keys and reduced stock; a raised price → 409, a lowered price → 409 too, nothing saved; more than the stock → 409; the last key can't be sold twice; the same key twice → one order; a key reused for another cart → 422; a declined payment → 402 with the keys released; unavailable offers. **Orders:** own orders only, other user → 404, guest → 401, keys only on the detail page; items include artwork, platform and region |
| `tests/Feature/Api/CheckoutConcurrencyTest.php` | Two **real database sessions**: while session B holds the last key, our checkout gets `insufficient_stock` **without waiting** (with `lock_timeout` set, any wait would be an explicit error). After B rolls back, the key sells exactly once |
| Live parallel HTTP check (running app, separate cookie sessions) | **5 identical simultaneous requests → 1 order** (one 201, four 200s with the same order). **Raised price → 409 `price_changed`**, nothing charged. **8 simultaneous checkouts for 3 keys → exactly 3 succeed**, all keys distinct, the 5 others get 409 and no order. Another user's order → 404 |
| `tests/Feature/Api/AccountCartTest.php` (14), `AccountCartConcurrencyTest.php` (1) | Guests 401; set and remove idempotently; quantity 1–10 in the API and the database; unknown and unavailable offers; no prices stored; separate accounts; the 20-line limit (also with two real database sessions); merge keeps the higher quantity, is idempotent, reports what was left out, validates input; checkout removes purchased lines but a replay and a failed checkout don't; user deletion |
| Browser, account cart (31 checks) | Guest cart → account at registration, nothing left in storage; rapid changes then immediate logout → all saved; logout hides both counters; log back in → exact quantities, merged with a new guest cart (higher wins); A and B separate; CSRF; another browser → same cart; failed merge kept for that account only, dropped on logout, never reaching another account, retried on the next visit; cart limit message |
| Browser (desktop 1440 px and mobile 390 px) | Add to cart and the badge, Buy now, quantity − / +, remove, guest → register → back at checkout, **price change while on the checkout page**, **double-click on Pay → 1 request, 1 order**, keys with copy button, cart emptied, order history and detail. No unexpected console errors |

## Limitations

- **The payment always succeeds.** It's simulated (D6); `PaymentGateway` is the place to plug in a real provider's
  test mode later. A declining gateway is used in the tests.
- **No refunds or cancellations.** Orders are only ever created paid (`orders.status = 'paid'`).
- **A guest's cart is per browser.** It joins the account at login; signed-in carts follow the account (D11).
