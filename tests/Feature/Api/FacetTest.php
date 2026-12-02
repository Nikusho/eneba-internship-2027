<?php

namespace Tests\Feature\Api;

use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Faceted filter counts (docs/API.md § Filter counts). The defining property: every count equals
 * the number of results the listing returns when that option is applied to the current filters.
 */
class FacetTest extends TestCase
{
    use RefreshDatabase;

    /** @return array<string, array{array<string, mixed>}> */
    public static function filterSets(): array
    {
        return [
            'no filters' => [[]],
            'Steam' => [['platform' => ['steam']]],
            'Steam or Xbox + RPG' => [['platform' => ['steam', 'xbox'], 'genre' => ['rpg']]],
            'search + Europe' => [['q' => 'e', 'region' => ['europe']]],
            'two genres + 25% off' => [['genre' => ['action', 'rpg'], 'discount_min' => 25]],
            'price range + in stock' => [['price_min' => 1500, 'price_max' => 4000, 'in_stock' => 1]],
            'everything' => [['q' => 'a', 'platform' => ['steam', 'playstation'], 'region' => ['global'], 'genre' => ['action', 'open-world'], 'price_max' => 6000, 'discount_min' => 10]],
        ];
    }

    #[DataProvider('filterSets')]
    public function test_every_count_equals_the_results_of_applying_that_option(array $filters): void
    {
        $facets = $this->facets($filters);

        foreach (['platforms' => 'platform', 'regions' => 'region', 'genres' => 'genre'] as $key => $group) {
            foreach ($facets[$key] as $option) {
                $expected = $this->total([...$filters, $group => [$option['slug']]]);
                $this->assertSame($expected, $option['product_count'], "{$group} {$option['slug']}");
            }
        }
        foreach ($facets['discounts'] as $option) {
            $this->assertSame($this->total([...$filters, 'discount_min' => $option['min_percent']]), $option['product_count'], "discount {$option['min_percent']}");
        }
        $withoutDiscount = $filters;
        unset($withoutDiscount['discount_min']);
        $this->assertSame($this->total($withoutDiscount), $facets['discount_all_count'], 'All products');
        $this->assertSame($this->total([...$filters, 'in_stock' => 1]), $facets['in_stock_count'], 'In stock only');
    }

    #[DataProvider('filterSets')]
    public function test_the_price_range_follows_other_filters_but_ignores_its_own(array $filters): void
    {
        $withoutPrice = $filters;
        unset($withoutPrice['price_min'], $withoutPrice['price_max']);
        $prices = collect($this->cards($withoutPrice))->pluck('lowest_price_cents')->filter(fn ($p) => $p !== null);

        $price = $this->facets($filters)['price'];
        $this->assertSame($prices->min(), $price['min_cents']);
        $this->assertSame($prices->max(), $price['max_cents']);
    }

    public function test_a_group_ignores_its_own_selection_and_or_inside_and_between_groups(): void
    {
        $none = $this->facets([]);
        $steam = $this->facets(['platform' => ['steam']]);
        $this->assertSame($none['platforms'], $steam['platforms'], 'platform counts ignore the platform selection');
        $this->assertNotSame($none['genres'], $steam['genres'], 'other groups narrow to Steam');

        // OR within a group, AND between groups.
        $steamOrXbox = $this->total(['platform' => ['steam', 'xbox']]);
        $this->assertSame($this->total(['platform' => ['steam']]) + $this->total(['platform' => ['xbox']]), $steamOrXbox);
        $this->assertLessThan($steamOrXbox, $this->total(['platform' => ['steam', 'xbox'], 'genre' => ['rpg']]));
    }

    public function test_products_in_several_genres_are_never_counted_twice(): void
    {
        // A product in both Action and RPG appears once in a listing for either, and in each genre's count once.
        $both = Product::where('is_active', true)
            ->whereHas('genres', fn ($q) => $q->where('slug', 'action'))->whereHas('genres', fn ($q) => $q->where('slug', 'rpg'))->count();
        $this->assertGreaterThan(0, $both, 'the demo catalog has products in both genres');

        $cards = $this->cards(['genre' => ['action', 'rpg']]);
        $slugs = array_column($cards, 'slug');
        $this->assertSame(count($slugs), count(array_unique($slugs)));
        $expected = Product::where('is_active', true)->whereHas('genres', fn ($q) => $q->whereIn('slug', ['action', 'rpg']))->count();
        $this->assertSame($expected, count($slugs));

        $genres = collect($this->facets([])['genres'])->pluck('product_count', 'slug');
        $this->assertSame(Product::where('is_active', true)->whereHas('genres', fn ($q) => $q->where('slug', 'action'))->count(), $genres['action']);
    }

    public function test_options_with_no_results_are_listed_with_zero(): void
    {
        $facets = $this->facets(['platform' => ['steam']]);

        $regions = collect($facets['regions'])->pluck('product_count', 'slug');
        $this->assertCount(DB::table('regions')->count(), $regions, 'every region is listed');
        $this->assertContains(0, $regions->all(), 'some regions have no Steam products');
    }

    public function test_no_parameters_gives_catalog_wide_counts_as_before(): void
    {
        $facets = $this->facets([]);
        $active = Product::where('is_active', true);

        $this->assertSame((clone $active)->count(), array_sum(array_column($facets['platforms'], 'product_count')));
        $this->assertSame((clone $active)->count(), $facets['discount_all_count']);
        $this->assertSame((clone $active)->whereHas('platform', fn ($q) => $q->where('slug', 'steam'))->count(), collect($facets['platforms'])->firstWhere('slug', 'steam')['product_count']);
    }

    public function test_the_number_of_queries_does_not_depend_on_the_filters(): void
    {
        $count = function (array $filters) {
            DB::flushQueryLog();
            DB::enableQueryLog();
            $this->facets($filters);
            $queries = count(DB::getQueryLog());
            DB::disableQueryLog();

            return $queries;
        };

        $simple = $count([]);
        $this->assertSame($simple, $count(['q' => 'a', 'platform' => ['steam', 'xbox'], 'region' => ['global'], 'genre' => ['action', 'rpg', 'indie'], 'price_min' => 100, 'price_max' => 9000, 'in_stock' => 1, 'discount_min' => 10]));
        $this->assertLessThanOrEqual(2, $simple, 'the option lists and all the counts');
    }

    public function test_it_validates_like_the_listing(): void
    {
        $this->getJson('/api/products/filters?discount_min=30')->assertUnprocessable()->assertJsonValidationErrors('discount_min');
        $this->getJson('/api/products/filters?price_min=500&price_max=100')->assertUnprocessable()->assertJsonValidationErrors('price_max');
        $this->getJson('/api/products/filters?platform=steam')->assertUnprocessable();
    }

    // ---- helpers ----------------------------------------------------------------------------------

    private function queryString(array $filters): string
    {
        return http_build_query($filters);
    }

    private function facets(array $filters): array
    {
        return $this->getJson('/api/products/filters?'.$this->queryString($filters))->assertOk()->json();
    }

    private function total(array $filters): int
    {
        return $this->getJson('/api/products?per_page=1&'.$this->queryString($filters))->assertOk()->json('meta.total');
    }

    /** @return list<array<string, mixed>> every card of the listing, following pagination */
    private function cards(array $filters): array
    {
        $cards = [];
        $page = 1;
        do {
            $response = $this->getJson('/api/products?per_page=48&page='.$page.'&'.$this->queryString($filters))->assertOk();
            $cards = [...$cards, ...$response->json('data')];
        } while ($page++ < $response->json('meta.last_page'));

        return $cards;
    }
}
