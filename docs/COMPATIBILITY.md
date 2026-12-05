# Device compatibility ("Works on")

Each product page shows **"Works on:"** with the devices or operating systems that edition is verified for, under the
activation details. The data comes from the backend, per product edition, and is shown only when verified: a product
without verified devices shows no "Works on" at all.

## Data

The same shape as genres:

```
devices          id · slug (unique) · name · position          (display order: PC systems, then consoles)
product_device   product_id (FK, cascade) · device_id (FK, cascade) · PRIMARY KEY (product_id, device_id)
```

Devices: Windows, macOS, Linux, PS4, PS5, Xbox One, Xbox Series X|S, Nintendo Switch.

- **The data:** `database/seeders/data/compatibility.php` holds the devices, a `product slug → [devices]` map, and
  `allowed` (which devices each activation platform can ever list).
- **Applying it:** `App\Catalog\Compatibility` writes the devices whose name or display position differs (positions
  1–8 in the data file's order) and replaces the links of the products whose devices differ, in one transaction.
  When both are already correct, nothing is written. **It touches only `devices` and `product_device`.**
- **Development and tests:** `CatalogSeeder` calls it.
- **Production:** `php artisan compatibility:sync` (`--dry-run` lists the changes first; confirmation is required in
  production). The dry run checks **devices on their own** (current and new name and position) and then the product
  links, so a wrong position shows even when every link is correct.
- **Fixed 5 December 2026:** until then the sync stored every device with position 1, because an arrow function
  incremented a copy of the counter. The order on the site was right only because PostgreSQL happened to return
  equal positions in insertion order. Databases synced before the fix are corrected by running the sync once more;
  it updates only `devices.position` (7 devices: Windows was already 1). It's a targeted update, so products, offers, keys and orders are never touched.

**API:** `GET /api/products/{slug}` includes `works_on: [{ name, slug }]` in display order, or `[]`. It's loaded
together with the product's other related data (a fixed number of queries).

## Sources (checked on 2 December 2026)

Every entry was checked on the official store or publisher page, **never inferred from the activation platform
alone**. Devices that couldn't be confirmed are left out.

| Products | Works on | Source and evidence |
|---|---|---|
| Stardew Valley, Hollow Knight, Celeste, Sid Meier's Civilization VI (Steam) | Windows, macOS, Linux | store.steampowered.com apps 413150, 367520, 504230, 289070: Windows, macOS and "SteamOS + Linux" system requirements |
| Cyberpunk 2077 (Steam) | Windows, macOS | app 1091500: Windows and macOS requirements (macOS: Apple processor) |
| Baldur's Gate 3, Hades (Steam) | Windows, macOS | apps 1086940, 1145360: Windows and macOS requirements |
| Elden Ring, The Witcher 3 and its Complete Edition, Red Dead Redemption 2, GTA V, Hogwarts Legacy, Okami HD, Resident Evil 4, Sekiro, Cities: Skylines II (Steam) | Windows | apps 1245620, 292030, 1174180, 271590, 990080, 587620, 2050650, 814380, 949230: Windows requirements only |
| EA SPORTS FC 25, Battlefield 2042 (EA app) | Windows | ea.com: "Buy on EA app for Windows"; PC system requirements list Windows 10 64-bit only (Steam store pages of the same PC games, apps 2669320 and 1517290) |
| Assassin's Creed Mirage, Far Cry 6, Rainbow Six Siege (Ubisoft Connect) | Windows | PC system requirements list Windows 10/11 64-bit only (Steam store pages of the same PC games, apps 3035570, 2369390, 359550); the ubisoft.com pages don't state an OS |
| Elden Ring, God of War Ragnarök, Horizon Forbidden West, Gran Turismo 7 (PlayStation) | PS4, PS5 | playstation.com game pages: "Platform: PS4, PS5". These are the **PS4 & PS5** standard editions (PS4-only editions of God of War, Horizon and GT7 also exist) |
| Marvel's Spider-Man 2 (PlayStation) | PS5 | playstation.com: "Platform: PS5" |
| Cyberpunk 2077, Forza Horizon 5, Halo Infinite (Campaign) (Xbox) | Windows, Xbox One, Xbox Series X\|S | xbox.com store pages BX3M8L83BBRW, 9NKX70BBCDRN, 9NP1P1WFS0LB: "Play with: Xbox One, Xbox Series X\|S, PC" and **Xbox Play Anywhere** |
| Starfield (Xbox) | Windows, Xbox Series X\|S | xbox.com 9NTFM8RXLJF9: "Play with: Xbox Series X\|S, PC", Xbox Play Anywhere (no Xbox One) |
| Halo: The Master Chief Collection (Xbox) | Xbox One, Xbox Series X\|S | xbox.com 9MT8PTGVHX2P: console listing, no Play Anywhere (the PC version is a separate product) |
| Pokémon Scarlet, Pokémon Violet, Zelda: Tears of the Kingdom, Super Mario Bros. Wonder, Mario Kart 8 Deluxe, Animal Crossing: New Horizons (Nintendo eShop) | Nintendo Switch | nintendo.com store pages of the Nintendo Switch versions (e.g. Animal Crossing: "Supported – Game behavior is consistent with Nintendo Switch"). Some also have separate Nintendo Switch 2 Editions; these products are the Switch versions, so Switch 2 isn't listed |

**A guard against mistakes:** `CompatibilityTest` checks every product's devices against what its store allows (Steam:
Windows, macOS, Linux; EA app and Ubisoft Connect: Windows; PlayStation: PS4, PS5; Xbox: Windows (Play Anywhere), Xbox
One, Series X|S; Nintendo eShop: Switch).

## Product page

- **"Works on:"** a row of chips under the activation facts (beside the cover from md up, after a subtle divider): a generic icon (by device slug, never a platform logo) and
  the name from the API. Hidden when the list is empty.
- **About** (below the seller offers): the description, then publisher, developer, release date and genres, **once
  at every screen size**. Each genre links to the store with that genre filter.

## Tests

- **`tests/Feature/Api/CompatibilityTest.php` (13):**
  - data integrity, and devices consistent with each store;
  - API order, and an empty list for a product without verified devices;
  - re-running the sync changes nothing, and corrections are restored;
  - `compatibility:sync` (dry run, update, already up to date) touches only device tables, with products, offers,
    keys and orders compared before and after;
  - device positions: stored as 1–8 in the data file's order; the API order follows position, not link insertion
    order; with the old all-1 positions, the dry run reports exactly the 7 wrong devices while the links are correct,
    one sync repairs them without touching links, products, offers, keys, orders or the correct device, and device
    and link corrections are committed in one transaction;
  - `SellerProfileSeeder` only changes seller profile fields;
  - a fixed query count.
- **Browser (47 checks):**
  - every product page on desktop: the four facts stacked beside the cover under the title, 24 px icons, the divider
    and "Works on" below them, the buy box on the right, offers below;
  - 13 widths from 320 to 1920 px (phone order: title, buy box, facts, offers, About), no overlap or horizontal scroll;
  - "Works on" equals the API for PC, PlayStation, Xbox and Switch games, under the activation facts;
  - no section when nothing is verified;
  - the details exactly once, in About below the offers;
  - genre links open the filtered store;
  - phones with no horizontal scroll; no console errors.
