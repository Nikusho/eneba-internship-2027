# Product artwork

Product covers are **original AI-generated artwork**, not publisher or Eneba assets. This page explains where they come
from, how they're built and served, how they reach a database, and the review that withdrew 16 of them before the
public release.

## Disclosure (for the README)

The README's "Artwork and intellectual property" section is the public summary. In short: 18 covers (20 products) are
original images generated with ChatGPT image generation (OpenAI); 16 covers were withdrawn after the review below, and
those 17 products show the generated placeholder. No claim of ownership or IP clearance is made for AI output.

**Homepage banners** use the same approach: 6 original AI-generated images, processed by `npm run banners`. Details
are in `docs/HOMEPAGE.md` § Banner artwork. Review notes from 2 December 2026: no text, logos or recognisable
characters. Minor: the winter cabin's small red banner has a generic gold tree emblem, and the racing car has a tiny
unreadable badge. Approved by the owner.

## Pipeline

```
eneba-covers-source/ (outside the repo, never modified)        scripts/covers.json (key → product slugs, license)
                 │                                                          │
                 └──────────────► npm run covers ◄────────────────────────────┘
                                       │   validate all sources first, then: centre crop to 3:4,
                                       │   450 × 600, WebP quality 80, metadata stripped
                                       ▼
              public/covers/<key>.<hash>.webp  +  public/covers/manifest.json   (committed)
                                       │
               ┌───────────────────────┴───────────────────────┐
               ▼                                               ▼
     CatalogSeeder (dev, test)                    php artisan covers:sync  (targeted update)
     sets the image columns while seeding         updates only the image columns of listed slugs
```

- **Sources** stay outside the repository (default `../eneba-covers-source`; or `npm run covers -- <folder>`, or
  `COVERS_SOURCE`). Since the review, the build uses `~/eneba-covers-source-approved`, which holds copies of the 18
  approved sources only (the build rejects unlisted source files). The original folder with all 34 is kept, unchanged.
  File names are the cover keys: `<key>.png|jpg|jpeg|webp`, at least 900 × 1200. The script only reads them.
- **Validation before writing:** a missing, unmatched or too small source, a duplicate key, or a product listed under
  two covers stops the build, and nothing is written.
- **Output:** each file name includes the first 8 hex characters of the file's SHA-256, so a changed image gets a new
  URL and browsers never show a stale cached copy. Covers that are no longer listed are removed. The build is
  deterministic: the same sources produce the same files.
- **Shared covers:** one key can list several products (both Elden Ring and Cyberpunk 2077 platforms, both Witcher 3
  editions).
- **Database columns** (`products`): `cover_image_url` is the relative URL (`/covers/<file>`, the same on every
  environment), `image_license` is the manifest's licence text, and `image_source_url` is `null` because there's no
  external source. Products not in the manifest keep `cover_image_url = null` and `image_license = 'placeholder'`. This
  applies to the 17 products of the withdrawn covers and the delisted Halo: The Master Chief Collection.

## `php artisan covers:sync`

Applies the manifest to an existing database without re-seeding.

| Behaviour | Details |
|---|---|
| Scope | Only `cover_image_url`, `image_license` and `image_source_url`, only on the slugs in the manifest. Other products and all other columns are untouched |
| `--dry-run` | Lists every change (product, current cover, new cover) and writes nothing |
| Safety | Refuses the whole update if the manifest is invalid, an image file is missing, or any slug doesn't exist |
| Atomic | One transaction |
| Idempotent | A second run reports "Covers are already up to date" |
| Production | Asks for confirmation (`--force` skips it) |

**Production order (each step needs approval):**

1. Push. Render rebuilds the image with the new `public/covers` files.
2. Check that a cover URL returns `200 image/webp` on the live site.
3. `covers:sync --dry-run`, then `covers:sync`, against production. Follow the `.env.production` procedure in
   `docs/DEPLOYMENT.md` and delete the file afterwards.

Until step 3, production keeps showing placeholders, so the order never produces broken images.

## Frontend

`ProductCover` (`resources/js/components/ui/ProductCover.tsx`) is used on product cards, the product page, search
suggestions and the cart.

- A fixed 3:4 frame and `width`/`height` on the `img` keep the layout steady while images load (measured CLS 0.0007).
- `loading="lazy"` everywhere except the product page's cover, which is above the fold (`eager`,
  `fetchpriority="high"`).
- `alt=""`: decorative, because the title is always shown as text.
- If the image fails to load, the generated `CoverPlaceholder` takes its place in the same frame.

## Artwork review and withdrawn covers (decision of 4 December 2026)

All 34 covers were reviewed visually on 2 December and again on 4 December 2026. **Decision (owner, 4 December): the 16
covers below are withdrawn and their products use the generated placeholder.** Regenerating them was considered (prompts
were prepared) but deferred, to spend the remaining time before the deadline on release quality. This is a deliberate
scope and intellectual property decision, recorded in the README.

**Withdrawn: real logos, brand names or text**

| Cover | Reason |
|---|---|
| `gran-turismo-7` | Real car brand marks (manufacturer name and crest, sponsor logos) |
| `the-legend-of-zelda-tears-of-the-kingdom` | The kingdom's official crest on a banner; a recognisable hero with the paraglider |
| `pokemon-scarlet`, `pokemon-violet` | Franchise ball emblems; a trainer in the series' signature outfit |
| `hogwarts-legacy` | House-style crest and scarf, film-like castle, white owl, a recognisable boy wizard |
| `ea-sports-fc-25` | The product's number on the shirt; pitch-side boards suggesting league branding |

**Withdrawn: official characters or game-specific designs**

| Cover | Resembles |
|---|---|
| `hollow-knight` | The main character and its mask emblem |
| `okami-hd` | The main character (white wolf with red markings) |
| `halo-infinite` | The main character's armour |
| `god-of-war-ragnarok` | The two main characters |
| `horizon-forbidden-west` | The main character and a signature machine |
| `super-mario-bros-wonder` | Signature blocks, coins, pipes and castle |
| `mario-kart-8-deluxe` | Signature item boxes, rainbow track and castle |

**Withdrawn: medium risk (strongly associated look)**

| Cover | Resembles |
|---|---|
| `the-witcher-3-wild-hunt` (both editions) | The main character's silhouette (white hair, two swords) |
| `assassins-creed-mirage` | The series' hooded silhouette |
| `hades` | The main character (laurel, red cloak, sword) |

**Kept (18), approved on 4 December 2026:** `resident-evil-4`, `sekiro-shadows-die-twice`, `elden-ring` (low risk:
generic figures or common fantasy motifs), and cyberpunk-2077, baldurs-gate-3, red-dead-redemption-2,
grand-theft-auto-v, stardew-valley, celeste, cities-skylines-ii, sid-meiers-civilization-vi, forza-horizon-5,
starfield, marvels-spider-man-2, animal-crossing-new-horizons, battlefield-2042, far-cry-6,
tom-clancys-rainbow-six-siege (no logos, text or specific character designs).

**How it was applied:**
- The 16 keys were removed from `scripts/covers.json` and the covers rebuilt. The 18 kept files are byte-identical to
  before (same SHA-256, so the same URLs).
- `covers:sync` resets products that are no longer listed but still point into `/covers/` to the placeholder (only
  the image columns; other image URLs are left alone). On development this reset exactly 17 products. Production never
  received the covers, so there it only fills in the 18 kept covers.
- `CoversTest` checks that none of the 16 keys is listed or shipped again.
- The original images are preserved privately (outside the repository) and aren't part of the published history:
  the unpublished commits were rewritten once so that none of them contains a withdrawn image (`docs/HISTORY.md`).
