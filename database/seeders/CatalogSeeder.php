<?php

namespace Database\Seeders;

use App\Catalog\Compatibility;
use App\Catalog\ProductDetails;
use App\Catalog\CoverManifest;
use App\Models\Product;
use App\Models\ProductKey;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Random\Engine\Mt19937;
use Random\Randomizer;

/**
 * Seeds the demo catalog: lookups, products, sellers, offers and fictional keys.
 *
 * Repeatable: every table is upserted by its natural key (slug, product+seller, key code).
 * Key codes are deterministic, so a re-run only adds keys that don't exist yet: sold keys
 * are never reset, and stock is never refilled over keys that were sold.
 * Uses bulk queries because the database is remote (about 190 ms per round trip).
 */
class CatalogSeeder extends Seeder
{
    public function run(): void
    {
        $data = require __DIR__.'/data/catalog.php';
        $covers = CoverManifest::load(); // products not listed keep the generated placeholder
        $now = now();

        $platforms = $this->upsertLookup('platforms', $data['platforms'], ['name'], $now);
        $regions = $this->upsertLookup('regions', $data['regions'], ['name', 'code'], $now);
        $genres = $this->upsertLookup('genres', $data['genres'], ['name'], $now);
        $sellers = $this->upsertLookup('sellers', $data['sellers'], ['name', 'rating', 'reviews_count', 'is_verified', 'member_since', 'about'], $now);

        // Products
        $products = [];
        foreach ($data['products'] as $row) {
            [$title, $platform, $region, , $publisher, $developer, $released, $retail] = $row;
            $options = $row[9] ?? [];
            $slug = self::productSlug($title, $platform, $regions[$region]['code']);
            $image = $covers[$slug] ?? ['cover_image_url' => null, 'image_source_url' => null, 'image_license' => 'placeholder'];
            $products[] = [
                'slug' => $slug,
                'title' => $title,
                'search_text' => Product::normalizeForSearch($title), // bulk insert skips model events
                'description' => self::description($title, array_map(fn ($slug) => $genres[$slug]['name'], $row[3]), $developer),
                'platform_id' => $platforms[$platform]['id'],
                'region_id' => $regions[$region]['id'],
                'publisher' => $publisher,
                'developer' => $developer,
                'release_date' => $released,
                'retail_price_cents' => (int) round($retail * 100),
                'cover_image_url' => $image['cover_image_url'],
                'image_source_url' => $image['image_source_url'],
                'image_license' => $image['image_license'],
                'is_active' => $options['active'] ?? true,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }
        DB::table('products')->upsert($products, ['slug'], array_diff(array_keys($products[0]), ['slug', 'created_at']));
        $productIds = DB::table('products')->whereIn('slug', array_column($products, 'slug'))->pluck('id', 'slug');

        // Genres (only adds missing links)
        $links = [];
        foreach ($data['products'] as $i => $row) {
            foreach ($row[3] as $genre) {
                $links[] = ['product_id' => $productIds[$products[$i]['slug']], 'genre_id' => $genres[$genre]['id']];
            }
        }
        DB::table('product_genre')->insertOrIgnore($links);

        // Offers and keys
        $offers = [];
        $keyPlan = []; // "productId:sellerId" => number of keys this offer should have been seeded with
        foreach ($data['products'] as $i => $row) {
            $slug = $products[$i]['slug'];
            foreach (self::offersFor($slug, $products[$i]['retail_price_cents'], $row[8], $row[9] ?? [], array_keys($sellers)) as $offer) {
                $sellerId = $sellers[$offer['seller']]['id'];
                $offers[] = [
                    'product_id' => $productIds[$slug],
                    'seller_id' => $sellerId,
                    'price_cents' => $offer['price_cents'],
                    'currency' => 'EUR',
                    'is_active' => $offer['active'],
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
                $keyPlan[$productIds[$slug].':'.$sellerId] = ['keys' => $offer['keys'], 'seed' => "{$slug}:{$offer['seller']}"];
            }
        }
        DB::table('offers')->upsert($offers, ['product_id', 'seller_id'], ['price_cents', 'currency', 'is_active', 'updated_at']);
        $offerIds = DB::table('offers')->whereIn('product_id', $productIds->values())->get(['id', 'product_id', 'seller_id']);

        $keys = [];
        foreach ($offerIds as $offer) {
            $plan = $keyPlan[$offer->product_id.':'.$offer->seller_id] ?? null;
            for ($n = 1; $plan && $n <= $plan['keys']; $n++) {
                $keys[] = [
                    'offer_id' => $offer->id,
                    'code' => self::keyCode($plan['seed'], $n),
                    'status' => ProductKey::STATUS_AVAILABLE,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }
        }
        // insertOrIgnore on the unique code: existing keys (available or sold) are left exactly as they are.
        foreach (array_chunk($keys, 500) as $chunk) {
            DB::table('product_keys')->insertOrIgnore($chunk);
        }

        // Verified device compatibility (docs/COMPATIBILITY.md); production uses `compatibility:sync`.
        Compatibility::sync();

        // Researched descriptions, features, console facts and PC requirements (docs/PRODUCT_DETAILS.md).
        ProductDetails::sync();
    }

    public static function productSlug(string $title, string $platformSlug, string $regionCode): string
    {
        return Str::slug(Str::ascii("{$title} {$platformSlug} {$regionCode}"));
    }

    /** Deterministic fictional key, e.g. DEMO-3F9A-C2B7-0D1E. */
    public static function keyCode(string $seed, int $n): string
    {
        $hex = strtoupper(substr(hash('sha256', "demo-key:{$seed}:{$n}"), 0, 12));

        return 'DEMO-'.implode('-', str_split($hex, 4));
    }

    /**
     * Offers for one product, generated from its profile. Deterministic per product slug,
     * so every run produces the same sellers, prices and key counts.
     *
     * @param  list<string>  $sellerSlugs
     * @return list<array{seller: string, price_cents: int, keys: int, active: bool}>
     */
    public static function offersFor(string $slug, int $retailCents, string $profile, array $options, array $sellerSlugs): array
    {
        $rng = new Randomizer(new Mt19937(crc32($slug)));
        $sellers = $rng->shuffleArray($sellerSlugs);

        $count = match ($profile) {
            'single' => 1,
            'premium' => $rng->getInt(2, 3),
            default => $rng->getInt(2, 4),
        };
        [$minOff, $maxOff] = match ($profile) {
            'deal' => [0.35, 0.60],
            'premium' => [0.00, 0.10],
            default => [0.05, 0.25],
        };

        $offers = [];
        foreach (array_slice($sellers, 0, $count) as $i => $seller) {
            $discount = $rng->getFloat($minOff, $maxOff);
            $cents = (int) round($retailCents * (1 - $discount) * $rng->getFloat(0.97, 1.06));
            $cents = max(99, intdiv($cents, 10) * 10 + 9); // prices end in 9: 23.49, 41.99…

            $keys = match ($profile) {
                'out' => 0,
                'low' => $i === 0 ? $rng->getInt(1, 2) : 0,
                default => $rng->getInt(4, 12),
            };

            $offers[] = ['seller' => $seller, 'price_cents' => $cents, 'keys' => $keys, 'active' => true];
        }

        // Optionally deactivate the last offer (it must stay hidden from the catalog).
        if (($options['inactive_offer'] ?? false) && count($offers) > 1) {
            $offers[array_key_last($offers)]['active'] = false;
        }

        return $offers;
    }

    /** @param list<string> $genres */
    /**
     * "Elden Ring is an action, RPG and open world game by FromSoftware. …"
     *
     * @param  list<string>  $genreNames  e.g. ['Action', 'RPG', 'Open World']
     */
    public static function description(string $title, array $genreNames, string $developer): string
    {
        // Acronyms stay upper case ("RPG"); other genre names are lower case in a sentence.
        $words = array_map(fn ($name) => ctype_upper(str_replace(' ', '', $name)) ? $name : Str::lower($name), $genreNames);
        $list = count($words) > 1 ? implode(', ', array_slice($words, 0, -1)).' and '.end($words) : ($words[0] ?? 'video');

        return "{$title} is ".self::article($list)." {$list} game by {$developer}. This is a demo listing: the digital key "
            .'you receive is fictional and cannot be redeemed.';
    }

    /** "a" or "an" by the sound of the next word: "an action", "a racing", "an RPG" ("ar-pee-gee"). */
    public static function article(string $next): string
    {
        $first = strtok($next, ' ,') ?: $next;
        if (ctype_upper($first)) {
            // Acronyms are spelled out: letters whose names start with a vowel sound take "an".
            return str_contains('AEFHILMNORSX', $first[0]) ? 'an' : 'a';
        }

        return str_contains('aeiou', Str::lower($first[0])) ? 'an' : 'a';
    }

    /**
     * Upserts rows by slug and returns them keyed by slug, with ids.
     *
     * @param  list<array<string, mixed>>  $rows
     * @param  list<string>  $update
     * @return array<string, array<string, mixed>>
     */
    private function upsertLookup(string $table, array $rows, array $update, $now): array
    {
        $rows = array_map(fn ($r) => $r + ['created_at' => $now, 'updated_at' => $now], $rows);
        DB::table($table)->upsert($rows, ['slug'], [...$update, 'updated_at']);

        return DB::table($table)->whereIn('slug', array_column($rows, 'slug'))->get()
            ->mapWithKeys(fn ($r) => [$r->slug => (array) $r])->all();
    }
}
