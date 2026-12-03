# Requirements traceability

How each part of the Eneba Intern Assignment 2027 maps to the implementation and its evidence. The requirements are
**paraphrased**: the original assignment text is kept privately and isn't published unless sharing is confirmed to be
permitted. Our own plan and decisions are in `docs/REQUIREMENTS.md`.

Status: ✅ implemented · ⚠️ implemented, delivery pending · ➖ deliberately out of scope (with the reason).

## Functional parts

| Assignment requirement (paraphrased) | Status | Implementation | Evidence |
|---|---|---|---|
| **Store:** browse every product; narrow by filters such as platform, region or price; change the order; search by name | ✅ | `/store`. Filters: platform, region, genre, price range, in stock, discount, with faceted counts. Five sort orders; search; state in the URL; pagination | `docs/API.md`; `CatalogApiTest`, `FacetTest`, `DiscountFilterTest`, `SearchTest`; browser suites (facets, discount) |
| **Homepage:** several blocks (banner, best sellers, deals), each fed by its own backend source; nothing hard-coded in the frontend | ✅ | `GET /api/home` (layout) and one endpoint per block (`/home/banners`, `/home/best-sellers`, `/home/deals`), each with its own service; a failing block is hidden | `docs/HOMEPAGE.md`; `HomeTest`, `BannersTest`; grep check for content in `resources/js` |
| **Search:** from anywhere; copes with typos and partial names | ✅ | Header search with suggestions (`/api/search/suggest`). Normalised titles, `pg_trgm` word similarity, accent and case insensitive, ranked exact → prefix → fuzzy | `docs/API.md` § Search; `SearchTest` (23) |
| **Product page:** details and offers from several sellers to compare | ✅ | `/product/{slug}`: details, verified "Works on", original description, system requirements, offers cheapest first with seller rating, stock, Add to cart and Buy now | `docs/COMPATIBILITY.md`, `docs/PRODUCT_DETAILS.md`; `CatalogApiTest`, `ProductDetailsTest`; product page browser suite |
| **Checkout:** cart, pay (simulated or test mode), receive the purchased digital key | ✅ | Cart (guest and account), quote, one-transaction checkout with a server price check, `SKIP LOCKED` and an idempotency key, simulated payment; keys delivered and shown on request ("Display key") with activation steps | `docs/CHECKOUT.md`; `CheckoutTest`, `CheckoutConcurrencyTest`, `BuyNowTest`, `OrderKeysTest`; checkout and order keys browser suites |
| **Authentication:** sign up and sign in; checkout and order history for signed-in users only | ✅ | Sanctum cookie sessions, register, login, logout; checkout, orders, account cart and wishlist need sign-in (401 / redirect) | `docs/AUTH.md`; `AuthTest`, `RateLimitIsolationTest` |
| **Eneba styling:** colours, typography, spacing and components following the design reference | ✅ | Tokens measured from eneba.com, our own components and branding (no Eneba logo), responsive from 320 px | `docs/DESIGN.md`; browser suites at several widths |

## Technical requirements

| Requirement (paraphrased) | Status | Implementation |
|---|---|---|
| React frontend, TypeScript preferred | ✅ | React 19 + TypeScript (strict, `noUncheckedIndexedAccess`) |
| Backend in PHP (or Go), REST or GraphQL | ✅ | Laravel 13 (PHP 8.5), REST under `/api` |
| Any database; data model up to us | ✅ | PostgreSQL 18 (Neon) with database-enforced inventory rules (`docs/ARCHITECTURE.md`) |
| Architecture, data model and scope are ours to decide; depth over breadth | ✅ | Focus on checkout reliability, search quality and visual fidelity (`docs/REQUIREMENTS.md` §1) |
| AI use encouraged; must be able to explain the code | ⚠️ | Conventional patterns, documented decisions; the README with an AI-usage section is pending |

## Deliverables

| Deliverable (paraphrased) | Status | Notes |
|---|---|---|
| GitHub link | ⚠️ | Private repository until the final security review (owner's decision) |
| Public URL on a free-tier host | ⚠️ | Live on Render (v0.1.0); the days 4–5 release waits for approval (`docs/PROGRESS.md` § Next production deploy) |
| Full agent chat history (prompts and responses) | ⚠️ | Main session and all subagent transcripts preserved privately; redacted submission copies to be exported (`docs/TRANSCRIPTS.md`) |

## Not requested by the assignment (scope decisions)

| Area | Status | Reason |
|---|---|---|
| Admin or seller management (back office, seller accounts) | ➖ | Not requested. It would need roles and permissions and would dilute the focus areas. Sellers are fictional and come from versioned seed data; a public, read-only seller profile exists (`docs/SELLERS.md`). |
| Product and inventory management interface | ➖ (the inventory itself ✅) | Inventory is real: one row per key, stock calculated from available keys, database rules against double-selling. Content changes go through reviewed data files and targeted commands (`covers:sync`, `catalog:sync-details`, `compatibility:sync`), not a CRUD UI. |
| Account inventory ("my keys") | ✅ via order history | Every order keeps its keys; "Display key" shows them again at any time. There's no separate all-keys page. |
| Account balance or wallet | ➖ | Not requested. A wallet means a financial ledger (top-ups, refunds, reconciliation); the payment is a single simulated action instead. |
| Extras beyond the assignment | ✅ | Wishlist, account cart, seller profiles, faceted counts, discount filter, Buy now, verified compatibility and system requirements, favicon |
