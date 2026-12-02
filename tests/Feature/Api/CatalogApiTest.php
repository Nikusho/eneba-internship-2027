<?php

namespace Tests\Feature\Api;

use App\Models\Offer;
use App\Models\Platform;
use App\Models\Product;
use App\Models\ProductKey;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Catalog endpoints against the seeded demo catalog (test branch). Expected values are
 * computed independently from the models, not copied from the API's own queries.
 */
class CatalogApiTest extends TestCase
{
    use RefreshDatabase;

    // ---- listing ------------------------------------------------------------------------------

    public function test_listing_is_paginated_and_only_shows_active_products(): void
    {
        $response = $this->getJson('/api/products?per_page=10')->assertOk()
            ->assertJsonStructure(['data' => [['slug', 'title', 'platform', 'region', 'lowest_price_cents', 'in_stock']], 'links', 'meta' => ['total', 'per_page', 'current_page', 'last_page']]);

        $this->assertCount(10, $response->json('data'));
        $this->assertSame(Product::where('is_active', true)->count(), $response->json('meta.total'));

        $all = $this->getJson('/api/products?per_page=48')->json('data.*.slug');
        $this->assertNotContains('halo-the-master-chief-collection-xbox-global', $all); // delisted
    }

    public function test_paging_through_a_filtered_sorted_listing_has_no_duplicates_or_gaps(): void
    {
        $slugs = [];
        $prices = [];
        $page = 1;
        do {
            $response = $this->getJson("/api/products?in_stock=1&sort=price_asc&per_page=7&page={$page}")->assertOk();
            $slugs = [...$slugs, ...$response->json('data.*.slug')];
            $prices = [...$prices, ...$response->json('data.*.lowest_price_cents')];
        } while ($page++ < $response->json('meta.last_page'));

        $this->assertSame($response->json('meta.total'), count($slugs));
        $this->assertSame(count($slugs), count(array_unique($slugs)), 'A product appeared on two pages.');
        $this->assertSame($this->expectedSlugs(inStock: true), $this->sorted($slugs));
        $this->assertSame($prices, $this->sorted($prices), 'Prices are not ascending across pages.');
    }

    public function test_filters_search_and_sorting_combine(): void
    {
        $data = $this->getJson('/api/products?platform[]=steam&genre[]=rpg&price_max=3000&in_stock=1&sort=price_desc&per_page=48')
            ->assertOk()->json('data');

        $expected = $this->expectedSlugs(platforms: ['steam'], genres: ['rpg'], priceMax: 3000, inStock: true);
        $this->assertNotEmpty($expected, 'The demo data should have cheap in-stock Steam RPGs.');
        $this->assertSame($expected, $this->sorted(array_column($data, 'slug')));

        $prices = array_column($data, 'lowest_price_cents');
        $this->assertSame($prices, array_reverse($this->sorted($prices)), 'Prices are not descending.');
        foreach ($data as $item) {
            $this->assertSame('steam', $item['platform']['slug']);
            $this->assertTrue($item['in_stock']);
            $this->assertLessThanOrEqual(3000, $item['lowest_price_cents']);
        }
    }

    public function test_several_values_of_one_filter_are_alternatives(): void
    {
        $data = $this->getJson('/api/products?platform[]=xbox&platform[]=playstation&region[]=europe&region[]=global&per_page=48')->json('data');

        $this->assertSame(
            $this->expectedSlugs(platforms: ['xbox', 'playstation'], regions: ['europe', 'global']),
            $this->sorted(array_column($data, 'slug')),
        );
    }

    public function test_price_filters_bound_the_lowest_in_stock_price(): void
    {
        $data = $this->getJson('/api/products?price_min=2000&price_max=4000&per_page=48')->json('data');

        $this->assertSame($this->expectedSlugs(priceMin: 2000, priceMax: 4000), $this->sorted(array_column($data, 'slug')));
    }

    public function test_price_sort_puts_out_of_stock_products_last(): void
    {
        $prices = $this->getJson('/api/products?sort=price_asc&per_page=48')->json('data.*.lowest_price_cents');

        $firstNull = array_search(null, $prices, true);
        $this->assertNotFalse($firstNull, 'The demo data should include out-of-stock products.');
        $this->assertSame([], array_filter(array_slice($prices, $firstNull), fn ($p) => $p !== null));
        $inStock = array_slice($prices, 0, $firstNull);
        $this->assertSame($this->sorted($inStock), $inStock);
    }

    public function test_newest_sort_orders_by_release_date(): void
    {
        $dates = $this->getJson('/api/products?sort=newest&per_page=48')->json('data.*.release_date');

        $this->assertSame(array_reverse($this->sorted($dates)), $dates);
    }

    public function test_default_sort_is_bestselling(): void
    {
        $top = $this->getJson('/api/products')->json('data.0.slug');

        $bestSeller = DB::table('order_items')->join('offers', 'offers.id', '=', 'order_items.offer_id')
            ->join('products', 'products.id', '=', 'offers.product_id')
            ->groupBy('products.slug')->orderByRaw('sum(quantity) desc')->orderBy('products.slug')->value('products.slug');
        $this->assertSame($bestSeller, $top);
    }

    public function test_invalid_parameters_return_validation_errors(): void
    {
        foreach ([
            'sort=bogus' => 'sort',
            'price_min=5000&price_max=1000' => 'price_max',
            'per_page=1000' => 'per_page',
            'platform=steam' => 'platform', // must be platform[]=steam
            'price_min=-1' => 'price_min',
        ] as $query => $field) {
            $this->getJson("/api/products?{$query}")
                ->assertStatus(422)
                ->assertJsonPath('code', 'validation_failed')
                ->assertJsonValidationErrors([$field]);
        }
    }

    // ---- product page -------------------------------------------------------------------------

    public function test_product_page_lists_active_offers_best_first(): void
    {
        $slug = 'starfield-xbox-global'; // has an inactive offer in the demo data
        $offers = $this->getJson("/api/products/{$slug}")->assertOk()
            ->assertJsonStructure(['data' => ['title', 'description', 'genres', 'publisher', 'offers' => [['id', 'seller' => ['name', 'rating', 'is_verified'], 'price_cents', 'stock', 'in_stock']]]])
            ->json('data.offers');

        $product = Product::where('slug', $slug)->firstOrFail();
        $active = Offer::where('product_id', $product->id)->where('is_active', true)->withCount('availableKeys')->get()->keyBy('id');
        $this->assertGreaterThan($active->count(), Offer::where('product_id', $product->id)->count(), 'Expected an inactive offer.');
        $this->assertEqualsCanonicalizing($active->keys()->all(), array_column($offers, 'id'));

        foreach ($offers as $offer) {
            $this->assertSame($active[$offer['id']]->available_keys_count, $offer['stock']);
        }
        // In stock first, then cheapest first.
        $order = array_map(fn ($o) => [$o['in_stock'] ? 0 : 1, $o['price_cents']], $offers);
        $this->assertSame($this->sorted($order), $order);
    }

    public function test_out_of_stock_product_has_no_price_but_still_shows_offers(): void
    {
        $data = $this->getJson('/api/products/cities-skylines-ii-steam-global')->assertOk()->json('data');

        $this->assertFalse($data['in_stock']);
        $this->assertNull($data['lowest_price_cents']);
        $this->assertNotEmpty($data['offers']);
        $this->assertSame([0], array_values(array_unique(array_column($data['offers'], 'stock'))));
    }

    public function test_unknown_and_delisted_products_return_404(): void
    {
        foreach (['no-such-product', 'halo-the-master-chief-collection-xbox-global'] as $slug) {
            $this->getJson("/api/products/{$slug}")->assertNotFound()->assertJsonPath('code', 'not_found');
        }
    }

    // ---- filter options -----------------------------------------------------------------------

    public function test_filter_options_match_the_active_catalog(): void
    {
        $data = $this->getJson('/api/products/filters')->assertOk()->json();

        foreach ($data['platforms'] as $platform) {
            $expected = Product::where('is_active', true)->whereHas('platform', fn ($q) => $q->where('slug', $platform['slug']))->count();
            $this->assertSame($expected, $platform['product_count'], $platform['slug']);
        }
        $this->assertCount(Platform::count(), $data['platforms']);
        $this->assertSame(['relevance', 'bestselling', 'price_asc', 'price_desc', 'newest'], $data['sorts']);

        $prices = array_filter($this->lowestInStockPrices());
        $this->assertSame(min($prices), $data['price']['min_cents']);
        $this->assertSame(max($prices), $data['price']['max_cents']);
    }

    // ---- safety and efficiency ----------------------------------------------------------------

    public function test_key_codes_are_never_exposed_by_catalog_endpoints(): void
    {
        $codes = ProductKey::pluck('code');
        $this->assertGreaterThan(100, $codes->count());

        $responses = [
            $this->getJson('/api/products?per_page=48'),
            $this->getJson('/api/products?q=elden&sort=price_asc'),
            $this->getJson('/api/products/filters'),
            $this->getJson('/api/search/suggest?q=witcher'),
            $this->getJson('/api/products/elden-ring-steam-global'),
            $this->getJson('/api/products/starfield-xbox-global'),
            $this->getJson('/api/products/pokemon-scarlet-nintendo-eshop-eu'),
        ];

        foreach ($responses as $response) {
            $body = $response->assertOk()->getContent();
            $this->assertStringNotContainsString('DEMO-', $body);
            $this->assertStringNotContainsString('"keys"', $body);
            foreach ($codes as $code) {
                $this->assertStringNotContainsString($code, $body);
            }
        }
    }

    public function test_listing_query_count_does_not_grow_with_page_size(): void
    {
        $count = function (string $url): int {
            DB::flushQueryLog();
            DB::enableQueryLog();
            $this->getJson($url)->assertOk();

            return count(DB::getQueryLog());
        };

        $this->assertSame($count('/api/products?per_page=2'), $count('/api/products?per_page=40'), 'Possible N+1 query.');
    }

    // ---- cheapest offer (product card "Add to cart") ------------------------------------------

    public function test_listing_names_the_cheapest_in_stock_offer_of_every_product(): void
    {
        $expected = Product::where('is_active', true)
            ->with(['offers' => fn ($q) => $q->where('is_active', true)->withCount('availableKeys')])->get()
            ->mapWithKeys(fn ($p) => [$p->slug => $p->offers->where('available_keys_count', '>', 0)
                ->sortBy([['price_cents', 'asc'], ['id', 'asc']])->first()?->id])
            ->all();

        $listed = collect($this->getJson('/api/products?per_page=48')->assertOk()->json('data'))->pluck('cheapest_offer_id', 'slug')->all();

        $this->assertEquals($expected, $listed);
        $this->assertContains(null, $listed, 'an out-of-stock product has no offer');
    }

    public function test_cheapest_offer_ties_and_inactive_offers_match_the_product_page(): void
    {
        $product = Product::where('slug', 'elden-ring-steam-global')->firstOrFail();
        $offers = $product->offers()->where('is_active', true)->whereHas('availableKeys')->orderBy('id')->get();
        $this->assertGreaterThanOrEqual(2, $offers->count());

        // Same price on two offers: the lower id wins. A cheaper but inactive offer is ignored.
        $price = $offers->min('price_cents') - 100;
        Offer::whereIn('id', $offers->take(2)->pluck('id'))->update(['price_cents' => $price]);
        $inactive = $product->offers()->where('is_active', false)->first();
        $inactive?->update(['price_cents' => $price - 50]);

        $card = $this->getJson('/api/products?q=elden&per_page=48')->assertOk()->collect('data')->firstWhere('slug', $product->slug);
        $page = $this->getJson("/api/products/{$product->slug}")->assertOk()->json('data.offers.0');

        $this->assertSame($offers->first()->id, $card['cheapest_offer_id']);
        $this->assertSame($page['id'], $card['cheapest_offer_id'], 'the card adds the product page\'s best offer');
        $this->assertSame($price, $card['lowest_price_cents']);
    }

    // ---- helpers: independent expectations, computed with Eloquent and PHP ---------------------

    /** @return array<string, ?int> slug => lowest active in-stock price (null when nothing in stock) */
    private function lowestInStockPrices(): array
    {
        return Product::where('is_active', true)
            ->with(['offers' => fn ($q) => $q->where('is_active', true)->withCount('availableKeys')])
            ->get()
            ->mapWithKeys(fn ($p) => [$p->slug => $p->offers->where('available_keys_count', '>', 0)->min('price_cents')])
            ->all();
    }

    /** @return list<string> sorted slugs of active products matching all given filters */
    private function expectedSlugs(array $platforms = [], array $regions = [], array $genres = [], ?int $priceMin = null, ?int $priceMax = null, bool $inStock = false): array
    {
        $prices = $this->lowestInStockPrices();

        return Product::where('is_active', true)->with(['platform', 'region', 'genres'])->get()
            ->filter(fn ($p) => ! $platforms || in_array($p->platform->slug, $platforms, true))
            ->filter(fn ($p) => ! $regions || in_array($p->region->slug, $regions, true))
            ->filter(fn ($p) => ! $genres || $p->genres->pluck('slug')->intersect($genres)->isNotEmpty())
            ->filter(fn ($p) => ! $inStock || $prices[$p->slug] !== null)
            ->filter(fn ($p) => $priceMin === null || ($prices[$p->slug] !== null && $prices[$p->slug] >= $priceMin))
            ->filter(fn ($p) => $priceMax === null || ($prices[$p->slug] !== null && $prices[$p->slug] <= $priceMax))
            ->pluck('slug')->sort()->values()->all();
    }

    private function sorted(array $values): array
    {
        sort($values);

        return $values;
    }
}
