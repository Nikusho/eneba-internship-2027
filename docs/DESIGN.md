# Design System

Status: **approved on 2 December 2026**. All six decisions in §9 were accepted as proposed.

## 1. Approach and sources

The internal Brand Book isn't available, so the visual reference is the **public eneba.com website**, observed on
2 December 2026 in headless Edge at widths of **390 px (mobile), 768 px, 1024 px and 1440 px (desktop)** on the
homepage, the store (`/store/all`) and a product page. Values below are **measured** from the rendered pages (computed
colours, fonts, sizes, spacing), not estimated.

Ground rules:

- **Close visual fidelity, our own implementation.** Every component is written from scratch in React + Tailwind. No
  Eneba source code, CSS, markup or class names are copied.
- **No Eneba-owned or third-party assets.** No logo, wordmark, illustrations, game or partner artwork, Trustpilot,
  PayPal, payment-method or press badges. Placeholders and our own simple marks are used instead (§7).
- **The page must not pass as the real site.** Our own name and wordmark, the existing "Demo project, not affiliated
  with Eneba" notice, `noindex`, and no real payment branding.
- The reference screenshots are kept locally only. They contain third-party artwork and aren't committed.

## 2. What the reference looks like

### Desktop (≥ 1024 px)
- **Header, 147 px tall, two rows on the page purple:**
  - **Top row (97 px):** logo; a large rectangular search field (550 × 57, 1 px white border, transparent fill,
    19 px / 800 placeholder, search icon on the left); language and currency; wishlist; cart; "Log in | Register".
  - **Navigation row (50 px):** a darker band (black at 25 %) with a "☰ Categories" toggle followed by text links
    (16 px / 400).
- **Content container:** 1200 px with 20 px gutters (1240 px total), centred. The product page uses a wider 1360 px
  container.
- **Store:**
  - page title (30 px / 700);
  - a **220 px filter sidebar** on a lighter raised purple, with collapsible sections: price range (two inputs),
    country (select), product type (checkboxes with counts, "3 more" link);
  - the results area: "Results found: N" on the left, "Popularity: Most popular ⌄" sort on the right;
  - a **4-column grid** of vertical product cards (225 px wide, 20 px gap).
- **Product page:**
  - breadcrumbs;
  - a cover image (224 × 313) beside the title (26 px / 700) and a pill chip;
  - a 2 × 2 grid of "facts" (region, platform, digital key, refunds), each an icon + bold heading + muted text +
    yellow link;
  - screenshots;
  - **a buy box in a 350 px right column** on the raised purple: "FEATURED OFFER" label, struck-through retail price
    with a lime "-62%", a large price (28 px / 800), a yellow **Buy now** button plus an outlined add-to-cart icon
    button, and "+22 offers from €7.00" (yellow link);
  - below that, **"Recommended offers"**: full-width offer rows on a darker band (seller avatar and name, "Verified"
    line, old price and discount, price 20 px / 800, outlined "Buy now").
- **Footer:**
  - a very dark band: link columns (About, Buy, Help, Community, Business), social icons, a newsletter field with an
    outlined button, the legal line;
  - above it, a white strip of payment logos (which we leave out).

### Tablet (768–1023 px)
- **The header collapses to one 56 px row:** hamburger, logo, then search, wishlist, cart and account icons. The
  navigation row is hidden and the search opens from its icon.
- **The filter sidebar is replaced by a "Sort and filter (n)" pill button** that opens a panel.
- The grid has **3 columns** (224 px cards, 20 px gap).

### Mobile (< 768 px)
- The same 56 px header.
- **Product cards become horizontal list rows**: a small cover on the left, then title, region, "From" and price, and
  an outlined add-to-cart icon button bottom-right. They have a dark card background and a 1 px mint border on
  featured items.
- **On the product page the buy box moves directly under the title**, before the facts.
- Page side padding is 20 px.

These widths match Tailwind's default `md` (768 px) and `lg` (1024 px) breakpoints, so we use those unchanged.

## 3. Design tokens

Defined once in `resources/css/app.css` (Tailwind v4 `@theme`). Tailwind's default palette is switched off, so
components can only use these tokens. Text colours are named `fg-*` (giving classes like `text-fg-muted`).

### Colour

Surfaces (dark to light). The reference uses black overlays (e.g. black at 25 %) on the page purple. We store the
**resulting solid colours**, which keeps the tokens simple and contrast predictable.

| Token | Value | Used for | Reference |
|---|---|---|---|
| `surface-footer` | `#150734` | Footer | black 70 % over page |
| `surface-card` | `#1f0a4d` | Product cards, dark tiles | measured |
| `surface-row` | `#311178` | Offer rows, list bands | black 30 % over page |
| `surface-nav` | `#351281` | Header navigation row | black 25 % over page |
| `surface-inset` | `#38138a` | Inputs, selects | black 20 % over page |
| `surface-page` | `#4618ac` | Page background, header | measured (`body`) |
| `surface-raised` | `#5825cc` | Filter panel, buy box, category tiles | measured |

Accents and text:

| Token | Value | Used for |
|---|---|---|
| `accent` | `#fad318` | **Primary action** (Buy now, Add to cart), links on dark backgrounds, focus ring |
| `on-accent` | `#000000` | Text on `accent` |
| `positive` | `#84e916` | Discount percentage ("-62%"), savings |
| `region` | `#23c299` | Region label on cards ("GLOBAL"), "Instant delivery". **Not on `surface-raised`** (see contrast) |
| `highlight` | `#63e3c2` | Chips and borders (e.g. "Best price"), and region text on `surface-raised` |
| `fg` | `#ffffff` | Primary text |
| `fg-secondary` | `#c8bae6` (white 70 % over page) | Secondary text, breadcrumbs, counts |
| `fg-muted` | `#b3aac9` | "From", old prices, placeholders. **Not on `surface-raised`** |
| `danger` | `#eb002e` | Errors |
| `border` | `#ffffff` | 1 px outlines (search, outlined buttons) |

### Contrast (WCAG 2.2): calculated, not estimated

Every text colour above was checked against every surface:

- **White:** 8.2–18.9:1 on every surface (AAA).
- **`accent`, `positive`, `highlight`:** ≥ 5.2:1 everywhere (AA or better).
- **`fg-muted` and `region`:** 4.65–8.6:1 on all surfaces **except `surface-raised`, where they drop to
  3.6–3.7:1**, which is below AA for small text. **Rule:** on `surface-raised`, use `fg`, `fg-secondary` (4.56:1)
  or `highlight` (5.21:1).
- **Black on `accent`:** 14.4:1. **The `accent` focus ring** contrasts 7.3:1 with the page and 11.9:1 with cards.

### Typography

The reference uses **Metropolis** throughout, in 400 / 600 / 800 weights. Metropolis is a free, public-domain
typeface (`@fontsource/metropolis`, Unlicense). It's the same openly published font, not an Eneba asset. We
self-host it via Fontsource, so there are no external font requests. Fallback stack:
`Metropolis, Montserrat, ui-sans-serif, system-ui, sans-serif`. Montserrat (OFL) is the font Metropolis was modelled on.

Heavy weights (800) are characteristic: card titles, prices, buttons and placeholders are all 800.

| Token | Size / line height | Weight | Used for (measured) |
|---|---|---|---|
| `text-2xs` | 10 / 12 | 800 | Platform label on covers, tiny badges |
| `text-xs` | 12 / 18 | 800 / 600 / 400 | Card title (800), "From", region, feature text (400) |
| `text-sm` | 14 / 21 | 600 / 400 | Filter labels and counts, breadcrumbs, results count |
| `text-button` | 15 / 15 | 800 | Buttons |
| `text-base` | 16 / 24 | 400 / 700 / 800 | Navigation links (400), facet headings (800) |
| `text-lg` | 18 / 22.5 | 800 | Section headings on the product page |
| `text-search` | 19 / 19 | 800 | Header search input |
| `text-price` | 22 / 22 | 800 | Card price |
| `text-price-lg` | 28 / 28 | 800 | Buy box price |
| `text-title` | 26 / 32.5 | 700 | Product title (h1) |
| `text-display` | 30 / 37.5 | 700 | Page and section titles (h1/h2) |

**Readability changes** from the reference (for accessibility): we raise the smallest running text from 10 px to
12 px, and keep 12 px only for short labels, never paragraphs.

### Spacing, layout, shape

| Token | Value |
|---|---|
| Base unit | 4 px (Tailwind default scale) |
| Container | `max-w-[1240px]` with `px-5` (20 px), giving 1200 px of content. Product page: `max-w-[1400px]` (1360 px of content) |
| Grid gap | 20 px (`gap-5`) |
| Card padding | 15 px horizontal, 12–16 px vertical |
| Sidebar | 220 px; 20 px gap to the results |
| Header | 97 px + 50 px (desktop); 56 px (below `lg`) |
| Cover aspect ratio | 3 : 4 (measured 225 × 306 on cards and 224 × 313 on the product page) |
| **Radius** | **0 by default** (square corners are part of the look); `rounded-sm` (2–3 px) on small inputs; `rounded-full` for chips and pills |
| Shadow | None by default. Card hover: `0 7px 15px rgb(0 0 0 / 0.2)` |
| Motion | 150 ms ease-out on hover and focus. All motion disabled under `prefers-reduced-motion` |

## 4. Components

These are our own React components (TypeScript), built from the tokens above. There's no UI library; icons come from
**Lucide** (`lucide-react`, ISC licence), which is close to the reference's thin-line icons.

### Primitives (`resources/js/components/ui/`)

| Component | Notes |
|---|---|
| `Button` | Variants: `primary` (accent fill, black 15/800 text, square), `outline` (1 px white border, transparent), `ghost` (accent text link style), `icon` (square, outlined; for add to cart). Sizes `md` (35 px, matching the reference) and `lg` (44 px, used on mobile for touch targets). `loading` and `disabled` states. Renders `<a>` when given `href`. |
| `Chip` | Outlined pill (`highlight` or `positive`), e.g. "Best price", "-62%" |
| `Price` | Formats cents with `Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' })` → `€7.54`. Variants `card` (22/800), `large` (28/800), `inline`. Optional struck-through retail price plus a `positive` discount. Never shows `€NaN`: no price renders "Out of stock". |
| `Icon` | Wraps Lucide with `aria-hidden` by default. Requires a `label` when used alone |
| `Checkbox`, `Select`, `TextInput` | Native elements styled with `surface-inset`, visible focus ring, labels always present |
| `Disclosure` | Collapsible section (filter groups), using `<button aria-expanded>` |
| `Drawer` | Mobile filters and navigation, using native `<dialog>`: focus trap, Esc closes, returns focus |
| `Skeleton` | Loading placeholders shaped like the real content (cards, offer rows) |
| `EmptyState`, `ErrorState` | Message, explanation and action (e.g. "Clear filters", "Try again") |
| `VisuallyHidden`, `SkipLink` | Accessibility helpers |

### Layout (`resources/js/components/layout/`)

| Component | Notes |
|---|---|
| `AppShell` | `SkipLink`, `DemoNotice`, `Header`, `<main id="content">`, `Footer` |
| `DemoNotice` | Thin `surface-footer` bar: "Demo project for an internship assignment. Not affiliated with Eneba. No real payments." |
| `PurchasedItem` | One order line, identical on the confirmation and the order page: thumbnail, title link, platform · region, a Seller / Quantity / Price list, line total; masked keys (`••••-••••-••••-••••`) and an `accent` **Display key(s)** button (44 px); after reveal each code with Copy ("Copied" or a visible failure message with the key selected) and "First displayed …" in small secondary text; "How to activate on …" as a numbered list. Order history rows show stacked thumbnails (`docs/CHECKOUT.md` § Key reveal) |
| `CheckoutShell` | `/cart`, `/checkout`, `/checkout/complete/:ref`: demo bar, a header with only the logo and `CheckoutSteps`, a slim footer (`docs/CHECKOUT.md` § Layout) |
| `CheckoutSteps` | `nav` "Checkout progress" with an `ol`: 28 px circles (done: `highlight` with a check; current: `accent` with its number; skipped: dashed outline with "–" and "(skipped)"; upcoming: outlined), connectors `highlight` once reached. Phones: labels under the circles; from `sm`: inline |
| `Header` | Desktop: logo (never shrinks), `SearchBox` (takes the remaining space, up to 550 px; about 400 px at 1024 px), wishlist, cart and account actions, plus `CategoryNav`: navigation links that don't fit are hidden whole (`visibility: hidden`, so never focusable) and are all in the Categories menu (Browse, Platforms, Genres). Checked every 20 px from 320 to 1920, guest and signed in. Below `lg`: hamburger, logo, icon actions (search, wishlist, cart, account; 44 px each), search opens as a full-width overlay. The logo has no tag; the wordmark is 16 px below 375 px and hidden below 360 px, so the icons always fit |
| `WishlistButton` | **Cards:** heart in the top-right corner of the cover: 44 px button, 32 px `surface-footer` circle. On hover devices (`md`+) it fades in with the quick actions on hover or keyboard focus; touch screens always show it. **Product page:** a 44 px outlined square right of the title section (no public counter). Outline heart, filled `accent` when saved; `aria-pressed`. Errors appear in a small panel under it. `WishlistHeaderLink`: header heart with an `accent` count badge, like the cart (`docs/WISHLIST.md`) |
| `CategoryNav` | Second row of links, built from `/api/products/filters` (platforms → `/store?platform[]=…`), so nothing is hardcoded |
| `Footer` | Our own link columns (store, help, project: GitHub and the assignment), the demo disclaimer, no payment logos |
| `Container` | The two container widths |

### Search (`resources/js/components/search/`)

| Component | Notes |
|---|---|
| `SearchBox` | **ARIA 1.2 combobox**: input with `role="combobox"`, a listbox of up to 8 suggestions from `/api/search/suggest` (debounced 200 ms; shown from 2 characters). Arrow keys move, Enter opens the highlighted product or the results page, Esc closes. Suggestion rows show a mini cover, title, platform and region, and the lowest price. Results are announced via `aria-live` |

### Catalog (`resources/js/components/catalog/`)

| Component | Notes |
|---|---|
| `ProductCard` | **Vertical** (grid, `md` and up): 3:4 cover, platform strip at the bottom of the cover, then on `surface-card` the title (12/18/800, 2 lines max), region (12/800, `region` colour, uppercase), "From" (muted), `Price`, optional `-x%`. **Horizontal** (below `md`): small cover on the left, the same text, an icon add-to-cart button bottom-right. **Quick actions** (as on eneba.com): "Add to cart" (cheapest in-stock offer, `cheapest_offer_id`) and "View offers". On hover devices (`md`+) the info panel slides up 93 px over the cover (`transform`, 300 ms ease-in-out) on hover **or keyboard focus inside the card**, carrying the platform strip, so the title, platform, region, price and discount stay visible; the card itself never changes size. Touch screens at `md`+ always show the actions; phones get the 44 px icon button. Out of stock: "View offers" only. **No nested controls:** the title is the real link; a full-card link sits behind the panel (`tabindex="-1"`, `aria-hidden`), and the buttons sit above it. Names: "Add to cart: {title}", "View offers: {title}". `overflow: clip`, so focusing a hidden button can never scroll the card |
| `ProductGrid` | Responsive grid: 1 column list (< `md`), 3 (`md`), 4 (`lg`, beside the sidebar) |
| `CoverPlaceholder` | **Our generated cover** (no game art): a deterministic gradient from two palette colours chosen by the product slug, the game title in heavy type and a platform label strip. Used whenever `cover_image_url` is null or the image fails to load |
| `ProductCover` | The product artwork (`docs/ARTWORK.md`) in a fixed 3:4 frame: lazy `img` with `width`/`height`, eager with high priority on the product page, `CoverPlaceholder` as the fallback |
| `PlatformLabel`, `RegionLabel` | Text labels (no platform logos), e.g. "Steam", "GLOBAL" |

### Store (`resources/js/pages/store/`)

| Component | Notes |
|---|---|
| `StorePage` | Title, results count (`aria-live`), sort, grid, pagination. **All state lives in the URL** (`q`, `platform[]`, `region[]`, `genre[]`, `price_min`, `price_max`, `in_stock`, `sort`, `page`), so it can be shared, reloaded and navigated with back/forward |
| `FilterPanel` | Sidebar (`lg`) or `Drawer` (below `lg`) containing: `PriceRangeFilter` (two inputs in euros, converted to cents), `CheckboxFilter` for platform, region and genre (with counts; "N more" after 5), and an "In stock only" toggle. Options come from `/api/products/filters` |
| `SortSelect` | Native `<select>` styled like the reference's "Popularity: Most popular ⌄". Options from the API `sorts` list, with readable labels |
| `ActiveFilters` | Removable chips for the current filters, plus "Clear all" (an addition for usability) |
| `Pagination` | Previous / next and page numbers, as links (so they work without JavaScript and can be shared) |

### Product page (`resources/js/pages/product/`)

| Component | Notes |
|---|---|
| `ProductPage` | **md and up:** cover (224 px) on the left; beside it the chips, title and wishlist, then the activation facts stacked vertically, a subtle divider and "Works on". Below: offer list, then About (description, publisher, developer, release date, genre links; once at every size). **lg:** buy box sticky in the 350 px right column; **md–lg:** buy box under the title block. **Phones** (92 px cover): cover and title side by side → buy box → facts and "Works on" full width → offers → About. The title block uses `display: contents` below md and CSS `order`, so nothing is rendered twice |
| `ProductDescription` | In About: paragraphs, a "Features" bullet list (`highlight` markers), collapsed to a 140 px preview with a fade only when the measured content is taller; "Read more / Read less" (`accent`, 44 px target, `aria-expanded`, `aria-controls`) (`docs/PRODUCT_DETAILS.md`) |
| `SystemRequirements` | Section after About. PC: WAI-ARIA tabs per listed OS (arrow keys, Home/End, `accent` underline), Minimum and Recommended as `surface-card` columns (stacked below md), empty fields omitted. Console: one `surface-card` list of platform and verified facts. Hidden when there is no data |
| `WorksOn` | "Works on:" and a row of pill chips (generic Lucide icon by device slug, never a brand logo, plus the API name) under the activation facts. Rendered only when the product has verified devices (`docs/COMPATIBILITY.md`) |
| `Breadcrumbs` | `nav` with `aria-label="Breadcrumb"`; Store → platform → title |
| `Fact` | Vertical list (`ul aria-label="Activation details"`), each a 24 px Lucide icon (stroke 1.5, `highlight`) aligned with a bold 14 px title, plus a 12 px secondary line: Region ("Can be activated in …"), Platform ("Activate on …"), Digital key ("Instant delivery"), Demo notice ("Keys are fictional and can't be redeemed") |
| `BuyBox` | Lowest-price (cheapest in-stock) offer: "LOWEST PRICE" label, struck-through retail price and lime discount, large price, seller name and rating, **Buy now** (primary) and add to cart (icon), "+N offers from €x" that scrolls to the list. Out of stock: disabled, with a message |
| `OfferList` / `OfferRow` | All active offers on `surface-row`. **Left:** seller avatar (no logos), the name linking to the seller profile, verified badge, rating and review count. **Right:** retail price and discount, price, stock ("6 in stock" / "Out of stock"), an outlined cart icon button (44 px) and a yellow **Buy now** (express checkout of that offer). Both use that row's offer. The cheapest in-stock offer has a "Lowest price" chip and a `highlight` outline: a fact, not a recommendation. Out-of-stock rows have no buttons. Phones: seller on top, price and buttons below |

### Not part of this milestone

Cart drawer, sign-in forms, checkout, order history and the homepage blocks reuse the same primitives and are
designed when built. No wishlist, language or currency selector, or cashback: those features aren't in scope, so the
UI doesn't pretend they exist.

## 5. Accessibility (WCAG 2.2 AA)

- **Contrast:** the token rules in §3, verified by calculation.
- **Keyboard:**
  - every control is reachable and operable;
  - a visible **2 px `accent` focus ring** with 2 px offset (`:focus-visible`);
  - a skip link to the main content;
  - the search follows the ARIA combobox pattern;
  - drawers trap focus and close with Esc.
- **Semantics:** one `h1` per page, ordered headings, landmarks (`header`, `nav`, `main`, `footer`), filter groups as
  `fieldset` + `legend`, product cards as links whose accessible name is the product title.
- **Touch targets:** at least 44 × 44 px below `md` (the reference's 35 px buttons are kept on desktop only).
- **Dynamic content:** the results count and search suggestions are announced politely; loading states use
  `aria-busy`.
- **Text:** at least 12 px, never paragraphs below 14 px; layouts survive 200 % zoom without horizontal scrolling.
- **Motion:** `prefers-reduced-motion` disables transitions.
- **Images:** covers (artwork and placeholders) are decorative (`alt=""`), because the title is always shown as text.

## 6. Behaviour shared by all screens

- **Data:** TanStack Query for every request, with request keys built from the URL state. Previous results stay
  visible while new ones load, so filters don't flash.
- **Loading, empty and error states** are designed for every list and page.
- **Prices** are always formatted from cents by one function. Fractions of a cent are never shown.
- **The API is the source of truth.** No platform, region, genre, sort or price limit is hardcoded in the frontend.

## 7. Assets and placeholders

| Reference element | Our version |
|---|---|
| Eneba logo and wordmark | **Our own brand, Nevio**: the lowercase wordmark "nevio" in Metropolis 800 with a simple geometric mark built from our palette (`Logo`: a rounded diamond with an `accent` → `highlight` gradient and a dark `surface-card` geometric "N"). No tag next to it; the demo disclaimers are in the notice bar and the footers |
| Eneba favicon | **Our mark** (see below) |

**Favicon and browser branding** (`resources/views/app.blade.php`):

| File | Use | Notes |
|---|---|---|
| `public/favicon.svg` | Browser tabs (modern browsers) | The logo's diamond, enlarged to fill the 32-unit box, transparent around it so the yellow → teal shape stands out on light and dark tabs. The N is drawn on the 16 px pixel grid (2 px legs, a 1 px diagonal stepping one pixel per column), so it stays sharp and legible in a 16 px tab |
| `public/favicon.ico` | Fallback (`sizes="32x32"`) | 16, 32 and 48 px PNG images rendered from `favicon.svg` |
| `public/apple-touch-icon.png` | iOS home screen, 180 × 180 | From `resources/branding/apple-touch-icon.svg`: the smooth logo mark on `surface-page` (iOS fills transparency with black and rounds the corners itself) |
| `<meta name="theme-color" content="#4618ac">` | Mobile browser bars | The header colour (`surface-page`) |

The PNGs are rebuilt from the SVG sources with `npm run icons` (`scripts/build-icons.mjs`, sharp; ICO entries are PNG
images). `tests/Feature/BrandingTest.php` checks the title ("Nevio – Digital Games Marketplace"), the description,
`application-name` and the icon tags on SPA routes, and the files' sizes and palette; the `favicon` browser suite checks
the rendered 16 px N, the wordmark, page titles ("Cart · Nevio"), the tagline and the disclaimers.
| Game artwork | Original AI-generated artwork (`ProductCover`, `docs/ARTWORK.md`); `CoverPlaceholder` (generated gradient + title) as the fallback |
| Banner artwork | Original AI-generated artwork (`docs/HOMEPAGE.md` § Banners), with text as real HTML over or below it; our gradients as the fallback |
| Platform icons on the homepage | Generic Lucide icons per platform (`MonitorPlay`, `Gamepad2`, `Joystick`, `Gamepad`, `Trophy`, `Swords`), never platform logos |
| Platform logos (Steam, PSN, Xbox…) | Text labels and generic Lucide icons (e.g. `Gamepad2`, `Monitor`) |
| Seller logos | Initial-letter avatars (`SellerAvatar`, colour from the slug), on offer rows and seller profiles (`docs/SELLERS.md`) |
| Trustpilot, PayPal, payment, press badges | Left out |
| Promotional banners | Our own text-and-gradient banners (homepage milestone) |
| Icons | Lucide (ISC licence) |
| Font | Metropolis via Fontsource (Unlicense), fallback Montserrat (OFL) |

## 8. Implementation plan (after approval)

1. **Install** `@fontsource/metropolis` and `lucide-react` (after checking the font's licence file); add tokens to
   `app.css`.
2. **Build primitives**, the app shell and the header with `SearchBox`.
3. **Build the store** (filters, sort, grid, pagination, URL state) and the search results.
4. **Build the product page** (buy box, offer list).
5. **Visual check:** screenshots at 390, 768, 1024 and 1440 px compared side by side with the reference layouts.
   Automated checks for key components and for keyboard navigation of the search.

## 9. Decisions (approved)

| # | Question | Decision |
|---|---|---|
| 1 | Product name and wordmark shown in the header | **Nevio** (since 5 December 2026; before that, the neutral "marketplace" with a "demo" tag): lowercase **"nevio"** in Metropolis 800, tagline "Unlock your next adventure.". A fictional name that can't be mistaken for Eneba |
| 2 | Font | **Metropolis** (the same free, public-domain typeface), with Montserrat as fallback |
| 3 | Icon set | **Lucide** |
| 4 | Product page container width | **1360 px**, as in the reference |
| 5 | Mobile product cards | **Horizontal list rows**, as in the reference |
| 6 | Readability changes from the reference | **Minimum 12 px text, 44 px touch targets on mobile, and none of the low-contrast pairs** |
