# History note: one-time cleanup of unpublished commits

On 4 December 2026, before the first push of the v0.2.0 work, the commits that had never been published were
rewritten once. The reason: 16 AI-generated product covers were withdrawn after an intellectual property review
(`docs/ARTWORK.md` § Artwork review) because they resembled official characters, logos or promotional art. Replacing
them in a new commit would have left the original images retrievable from an older commit, so every unpublished
commit that contained covers now contains the final, reviewed cover set instead.

**What changed**

- Only the range after `6fc748a` (the last commit already on GitHub) was rewritten. `6fc748a`, everything before it
  and the tag `v0.1.0` are unchanged, so publishing the result is a normal fast-forward push.
- In each rewritten commit only `public/covers/` (16 images and `manifest.json`) and `scripts/covers.json` differ.
  Authors, committers, dates and messages are unchanged. `831f205` contains no covers and keeps its ID.
- The final files are identical to the reviewed release (same Git tree before this note was added).

**Side effects of a content-only rewrite**

- Historical commits from `052e999` to `00e0a5a` contain the final 18-cover set, but their tests still expect the
  original 34 covers (`CoversTest`), so those intermediate commits don't pass the covers tests on their own. Only the
  current state is expected to pass.
- `ca57e42` ("withdraw 16 flagged covers …") no longer deletes any image itself; it still contains the `covers:sync`
  reset, the tests and the documentation for the withdrawal.
- Development notes and AI conversation logs written before the rewrite cite the old commit IDs. They are left
  unchanged on purpose; use the table below to translate.

## Old to new commit IDs

| Old | New | Subject |
|---|---|---|
| `831f205` | `831f205` | fix: redact short personal terms after escapes and colour codes |
| `0819fe7` | `052e999` | feat: add AI-generated product covers with manifest and covers:sync |
| `2c80e4d` | `078e269` | feat: add quick "Add to cart" and "View offers" actions to product cards |
| `0998ca2` | `7b7b22f` | style: text-only Add to cart on desktop and tablet product cards |
| `f7c89f5` | `b18943f` | feat: add a wishlist saved per account |
| `4d12eda` | `01ee709` | feat: keep carts per account, merge guest carts, refine wishlist hearts |
| `5e5a958` | `9081368` | feat: add a hero carousel, secondary banners and platform icons to the homepage |
| `63b6e2f` | `0a3865d` | feat: add a discount filter to the store |
| `171da5b` | `4419a19` | fix: stop the desktop header overlapping between 1024 and 1180 px |
| `b854b32` | `fdc01a4` | feat: faceted filter counts in the store |
| `b213f0e` | `b53428c` | feat: add seller profiles with seller-scoped catalogs |
| `6e84f98` | `a2b5e47` | feat: Buy now for every seller's offer, new offer rows, compact seller bar |
| `7a6da31` | `040976d` | style: spread seller profile statistics evenly across the bar |
| `b628a35` | `7b31d17` | feat: verified "Works on" device compatibility and product details in About |
| `69d0d38` | `b44f1fc` | style: product facts and "Works on" beside the cover, under the title |
| `f48f5f3` | `c57d005` | feat: favicon, SVG browser icon and Apple touch icon from our marketplace mark |
| `41c3ce0` | `f5f0097` | feat: original product descriptions and verified system requirements |
| `9767da0` | `a2701c7` | feat: checkout layout with progress steps, richer order summary and confirmation |
| `fc69795` | `d627a91` | docs: day 5 checkpoint and migrate-before-deploy release order |
| `2a9b1ac` | `c060b6a` | feat: Display key, reliable Copy, activation steps and a shared order line |
| `c3bcc1b` | `d8dbd1d` | fix: logout can no longer be undone by requests still in flight |
| `340b969` | `3deef96` | fix(test): e2e:stock keeps the designed out-of-stock and low-stock products |
| `a6c4e40` | `619da79` | security: CSP, Permissions-Policy, general API limit, status-only health, patched sharp |
| `e20ea4a` | `a8f270b` | docs: test totals after the logout fix and security hardening (289 PHP tests) |
| `91af473` | `a8a1eab` | style: apply Laravel Pint formatting |
| `6d6e18e` | `f45877f` | test: reproducible browser suites in the repository, guarded stock fixture |
| `c6ba01b` | `00bffb5` | ci: lightweight GitHub Actions without database credentials |
| `6891eb7` | `00e0a5a` | test: browser runner never runs writing suites against production; day 6 checkpoint |
| `3cca8ab` | `ca57e42` | feat: withdraw 16 flagged covers in favour of placeholders; full README |
| `f5594e3` | `8db2c87` | chore: align PHP and Node version constraints with the locked dependencies |
