# Product details: descriptions and system requirements

Below the seller offers, every product page has:

- **About:** an original description of 2–3 paragraphs, a "Features" list, and then publisher, developer, release date
  and genre links. The description and features are collapsed behind **Read more / Read less** only when they're taller
  than the preview, which is measured in the browser rather than estimated.
- **System requirements:**
  - **PC editions** (Steam, EA app, Ubisoft Connect): Minimum and Recommended, with **Windows / macOS / Linux** tabs
    shown only for the platforms the official listing covers.
  - **Console editions** (PlayStation, Xbox, Nintendo): a card with the platform (the verified devices from
    `docs/COMPATIBILITY.md`) and verified console facts: players, online play, file size, play modes and console
    features.
  - With no verified data, the section isn't shown at all.

Everything comes from the backend. **Sources aren't shown on the website** (a design decision) and are documented here.

## Rules

1. **Official sources only:** store pages from Steam, xbox.com, playstation.com and nintendo.com, plus the publishers'
   own listings on those stores. No third-party databases and no Eneba text.
2. **Original writing:** the descriptions are written for this project from the facts on those pages. Nothing is
   copied, and each game has its own text (a test checks that no two are the same).
3. **Nothing invented:** a requirement value the store doesn't list stays `null` (for example, Steam lists no storage
   for Resident Evil 4), and a platform tab appears only when the store lists that platform. Facts that couldn't be
   read verbatim were left out. Examples:
   - Animal Crossing's online player count (the page was truncated);
   - the exact Mario Kart online membership footnote;
   - the Pokémon version exclusives (their spelling couldn't be confirmed);
   - the Halo: The Master Chief Collection mission counts (the page contradicts itself).
4. **Xbox Play Anywhere editions get no PC requirements:** Cyberpunk 2077, Forza Horizon 5, Halo Infinite and Starfield
   on Xbox run on Windows (verified, `docs/COMPATIBILITY.md`), but their xbox.com pages publish no PC system
   requirements. The Steam listings describe different (Steam) editions, so they show the console card only, noting
   "Xbox Play Anywhere: Also playable on Windows PC".

## Data

```
products.description       text: paragraphs separated by a blank line
products.features          jsonb: list of short strings
products.console_details   jsonb: list of { label, value }
system_requirements        id · product_id (FK, cascade) · platform (windows|macos|linux) · tier (minimum|recommended)
                           · os · processor · memory · graphics · directx · storage · notes (all nullable)
                           · UNIQUE (product_id, platform, tier)
```

- **Data files:**
  - `database/seeders/data/product_details.php`: descriptions and features per game (editions share them) and console
    facts per product edition;
  - `database/seeders/data/product_requirements.php`: the requirements per product edition, generated from Steam's
    store data with values kept as published (trademark symbols removed). Notes are shortened from the listing's own
    notes, with legal text and sound-card lines dropped.
- **Applying the data:** `App\Catalog\ProductDetails` writes **only** `products.description`, `features`,
  `console_details` and `system_requirements`, in one transaction, and is idempotent.
- **Development and tests:** `CatalogSeeder` calls it. It keeps its generated one-line description as a fallback for
  any product missing from the file.
- **Production:** `php artisan catalog:sync-details`, with `--dry-run` to list the changes and a confirmation prompt
  in production. This is a targeted update: offers, keys, orders and every other product column are untouched.

**API:** `GET /api/products/{slug}` adds:

- `features: string[]`;
- `system_requirements: { windows?: { minimum, recommended|null }, macos?, linux? }` (`{}` for consoles);
- `console_details: [{ label, value }]`.

They're loaded with the product (a fixed number of queries).

## Sources (checked 2–3 December 2026)

**PC requirements and PC descriptions:** each game's official Steam store listing, read through Steam's store data
for `store.steampowered.com/app/{id}/`.

| Product | Steam app | Requirement platforms |
|---|---|---|
| Elden Ring | 1245620 | Windows |
| Cyberpunk 2077 (Steam) | 1091500 | Windows, macOS (Apple processor) |
| The Witcher 3: Wild Hunt, and Complete Edition | 292030 (now titled "Remastered"); expansions 378649 (Hearts of Stone), 378648 (Blood and Wine) | Windows |
| Baldur's Gate 3 | 1086940 | Windows, macOS |
| Red Dead Redemption 2 | 1174180 | Windows |
| Grand Theft Auto V | 271590 (now titled "Grand Theft Auto V Legacy", the original PC version) | Windows |
| Hogwarts Legacy | 990080 | Windows |
| Stardew Valley | 413150 | Windows, macOS, Linux (minimum only) |
| Hollow Knight | 367520 | Windows, macOS, Linux |
| Hades | 1145360 | Windows, macOS |
| Celeste | 504230 | Windows, macOS, Linux (minimum only) |
| Ōkami HD | 587620 | Windows |
| Resident Evil 4 | 2050650 | Windows (no storage listed) |
| Sekiro: Shadows Die Twice | 814380 (GOTY Edition) | Windows |
| Cities: Skylines II | 949230 | Windows |
| Sid Meier's Civilization VI | 289070 | Windows; macOS and Linux minimum only |
| EA SPORTS FC 25 (EA app) | 2669320 | Windows |
| Battlefield 2042 (EA app) | 1517290 | Windows |
| Assassin's Creed Mirage (Ubisoft Connect) | 3035570 | Windows |
| Far Cry 6 (Ubisoft Connect) | 2369390 | Windows |
| Tom Clancy's Rainbow Six Siege (Ubisoft Connect) | 359550 | Windows |

**Console facts and console descriptions:**

| Products | Source | Facts used |
|---|---|---|
| Elden Ring, God of War Ragnarök, Marvel's Spider-Man 2, Horizon Forbidden West, Gran Turismo 7 (PlayStation) | `playstation.com/en-gb/games/{game}/` | Players, online and offline play, PS Plus, DualSense / Tempest 3D AudioTech features, PS VR2 (GT7), and description facts |
| Cyberpunk 2077 (BX3M8L83BBRW), Forza Horizon 5 (9NKX70BBCDRN), Halo Infinite Campaign (9NP1P1WFS0LB), Starfield (9NTFM8RXLJF9), Halo: MCC (9MT8PTGVHX2P) (Xbox) | `xbox.com/en-US/games/store/…` | Players, online membership, Xbox Play Anywhere, the Xbox One end-of-updates note (Cyberpunk). **No PC requirements are published** on these pages |
| Forza Horizon 5, Halo Infinite, Starfield, Halo: MCC: description facts only | Steam apps 1551360, 1240440, 1716740, 976730 (official publisher listings) | Gameplay facts for the descriptions. Their PC requirements are **not** used (different editions) |
| Pokémon Scarlet, Pokémon Violet, Zelda: Tears of the Kingdom, Super Mario Bros. Wonder, Mario Kart 8 Deluxe, Animal Crossing: New Horizons | `nintendo.com/us/store/products/{game}-switch/` | Nintendo Switch file size, players, play modes, Nintendo Switch Online requirement, and description facts |

## Tests

- **`tests/Feature/Api/ProductDetailsTest.php` (6):**
  - every product is covered, with a unique multi-paragraph description and features;
  - requirements exist only for PC stores, include Windows minimum, and only on platforms verified in the
    compatibility data;
  - console products have console details and no requirements;
  - API shape and order, `recommended: null`, and an unlisted value stays `null`;
  - Xbox Play Anywhere without PC requirements;
  - sync dry run, correction and idempotency, with other product columns, offers, keys, orders and compatibility
    unchanged;
  - a fixed query count.
- **Browser (15 checks):**
  - on all 37 listed products, the paragraphs and features equal the API;
  - Read more appears exactly when the text is clipped;
  - every requirements tab's rows equal the API, with empty fields omitted;
  - the console cards equal the API;
  - Read more / Read less (`aria-expanded`, focus stays on the button);
  - keyboard tabs (arrows, Home/End, wrap-around);
  - with no data, no section is shown;
  - 320, 390 and 768 px with no horizontal scroll, and columns stacked on phones;
  - no console errors.
