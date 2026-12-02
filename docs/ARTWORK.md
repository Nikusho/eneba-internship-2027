# Product artwork

Product covers are **original AI-generated artwork**, not publisher or Eneba assets. This page explains where they come
from, how they're built and served, how they reach a database, and which images still need review before the public
release.

## Disclosure (for the README)

> **Artwork.** Product cover images are original artwork generated with ChatGPT's image generation (OpenAI) for this
> demo. They are not official game art, and no publisher, platform or Eneba assets are used. Game titles are used only
> to identify the products. Some images still resemble official characters or include brand marks; they're listed in
> `docs/ARTWORK.md` for review before the public release. Products without artwork show a generated placeholder.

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
  `COVERS_SOURCE`). File names are the cover keys: `<key>.png|jpg|jpeg|webp`, at least 900 × 1200. The script only
  reads them.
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
  applies to the delisted Halo: The Master Chief Collection.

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

## Flagged artwork (review before the public release)

From the visual review on 2 December 2026. These covers are integrated for development; replacing them only needs new
source files, `npm run covers` and `covers:sync`.

**Real logos, brand names or text**

| Cover | Issue |
|---|---|
| `gran-turismo-7` | "PORSCHE" on the windscreen, a Porsche crest, Michelin and Mobil 1 logos |
| `the-legend-of-zelda-tears-of-the-kingdom` | The kingdom's official crest on a banner; a Link-like glider |
| `pokemon-scarlet`, `pokemon-violet` | Poké Ball emblems on the backpacks (and Violet's tower); Ash-style cap |
| `hogwarts-legacy` | Gryffindor-style lion crest on the scarf, film-style castle, white owl, Harry-like boy |
| `ea-sports-fc-25` | Shirt number "25"; branded-looking purple LED boards |

**Clearly official characters or game designs**

| Cover | Resembles |
|---|---|
| `hollow-knight` | The Knight itself, with its mask emblem on the banners |
| `okami-hd` | Amaterasu |
| `halo-infinite` | Master Chief's armour |
| `god-of-war-ragnarok` | Kratos and Atreus |
| `horizon-forbidden-west` | Aloy, plus a Tallneck-like machine |
| `super-mario-bros-wonder` | ? blocks, coins, green pipes, Peach's castle |
| `mario-kart-8-deluxe` | ? item boxes, Rainbow Road, the castle |

**Recognisable, less direct (owner's call):** `the-witcher-3-wild-hunt` (Geralt silhouette), `assassins-creed-mirage`
(the white-hooded assassin), `hades` (Zagreus-like laurel figure), `resident-evil-4` (Leon-like), and mildly
`sekiro-shadows-die-twice` and `elden-ring`.

**Clear (15):** cyberpunk-2077, baldurs-gate-3, red-dead-redemption-2, grand-theft-auto-v, stardew-valley, celeste,
cities-skylines-ii, sid-meiers-civilization-vi, forza-horizon-5, starfield, marvels-spider-man-2,
animal-crossing-new-horizons, battlefield-2042, far-cry-6, tom-clancys-rainbow-six-siege.

**Options before the public release:** regenerate the flagged covers with the identifying traits removed (scene only,
no characters, no emblems or text), or remove their keys from `scripts/covers.json` so those products fall back to
the placeholder. Removing a key also needs a database step, because `covers:sync` only updates listed products.
