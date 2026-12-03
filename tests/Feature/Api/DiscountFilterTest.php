<?php

namespace Tests\Feature\Api;

use App\Catalog\ProductCatalog;
use App\Models\Offer;
use App\Models\Platform;
use App\Models\Product;
use App\Models\ProductKey;
use App\Models\Region;
use App\Models\Seller;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * The store's discount filter (docs/API.md § Discount). Expected results are computed independently
 * from the cards the API returns, so the filter must agree with the badge users see.
 */
class DiscountFilterTest extends TestCase
{
    use RefreshDatabase;

    // ---- the formula --------------------------------------------------------------------------

    /** @return array<string, array{int, ?int, int}> retail, lowest, expected */
    public static function formulaCases(): array
    {
        return [
            'exactly 10%' => [1000, 900, 10],
            '9.5% rounds up to 10%' => [1000, 905, 10],
            '9.4% rounds down to 9%' => [1000, 906, 9],
            '24.5% rounds up to 25%' => [2000, 1510, 25],
            '49.5% rounds up to 50%' => [2000, 1010, 50],
            '0.4% is no discount' => [1000, 996, 0],
            '0.5% shows as 1%' => [1000, 995, 1],
            'same price' => [1000, 1000, 0],
            'above retail' => [1000, 1200, 0],
            'out of stock (no price)' => [1000, null, 0],
            'odd cents (1/3 off)' => [2999, 1999, 33],
        ];
    }

    #[DataProvider('formulaCases')]
    public function test_discount_percent_rounds_half_up_with_whole_numbers(int $retail, ?int $lowest, int $expected): void
    {
        $this->assertSame($expected, ProductCatalog::discountPercent($retail, $lowest));
    }

    // ---- filter ---------------------------------------------------------------------------------

    /** @return array<string, array{int}> */
    public static function thresholds(): array
    {
        return ['any discount' => [1], '10% or more' => [10], '25% or more' => [25], '50% or more' => [50]];
    }

    #[DataProvider('thresholds')]
    public function test_each_option_returns_exactly_the_products_whose_card_shows_that_discount(int $min): void
    {
        $all = $this->allCards();
        $expected = $all->filter(fn ($p) => $p['discount_percent'] >= $min)->pluck('slug')->sort()->values()->all();

        $filtered = $this->allCards("discount_min={$min}");

        $this->assertNotEmpty($expected, "the demo catalog has products at {$min}% or more");
        $this->assertSame($expected, $filtered->pluck('slug')->sort()->values()->all());
        $this->assertTrue($filtered->every(fn ($p) => $p['in_stock'] && $p['discount_percent'] >= $min));
    }

    public function test_boundary_products_follow_the_displayed_rounding(): void
    {
        $exact = $this->fixture(1000, 900);   // 10%
        $roundsUp = $this->fixture(1000, 905); // 9.5% → 10%
        $roundsDown = $this->fixture(1000, 906); // 9.4% → 9%
        $quarter = $this->fixture(2000, 1510); // 24.5% → 25%
        $soldOut = $this->fixture(1000, 100, stock: 0); // would be 90%, but nothing in stock

        $ten = $this->allCards('discount_min=10&q=boundary')->keyBy('slug');
        $this->assertTrue($ten->has($exact->slug));
        $this->assertTrue($ten->has($roundsUp->slug));
        $this->assertFalse($ten->has($roundsDown->slug));
        $this->assertSame(10, $ten[$roundsUp->slug]['discount_percent'], 'the card shows -10% too');
        $this->assertTrue($this->allCards('discount_min=25&q=boundary')->pluck('slug')->contains($quarter->slug));
        $this->assertFalse($this->allCards('discount_min=1&q=boundary')->pluck('slug')->contains($soldOut->slug), 'unavailable products have no discount');
        $this->assertSame(0, $this->allCards('q=boundary')->firstWhere('slug', $soldOut->slug)['discount_percent']);
    }

    public function test_the_card_discount_and_the_filter_agree_for_every_product(): void
    {
        // For each product, the lowest threshold it passes is exactly its displayed discount.
        foreach ($this->allCards() as $card) {
            $d = $card['discount_percent'];
            $q = 'q='.urlencode($card['title']);
            $atD = $d > 0 && $this->allCards("discount_min=1&{$q}")->pluck('slug')->contains($card['slug']);
            $this->assertSame($d > 0, $atD, "{$card['slug']} ({$d}%)");
        }
    }

    public function test_it_combines_with_every_other_filter_and_sort(): void
    {
        $base = $this->allCards();
        $cases = [
            'q=witcher' => fn ($p) => str_contains(strtolower($p['title']), 'witcher'),
            'platform[]=steam' => fn ($p) => $p['platform']['slug'] === 'steam',
            'region[]=europe' => fn ($p) => $p['region']['slug'] === 'europe',
            'price_max=3000' => fn ($p) => $p['lowest_price_cents'] !== null && $p['lowest_price_cents'] <= 3000,
            'in_stock=1' => fn ($p) => $p['in_stock'],
        ];
        foreach ($cases as $query => $match) {
            $expected = $base->filter(fn ($p) => $match($p) && $p['discount_percent'] >= 25)->pluck('slug')->sort()->values()->all();
            $this->assertSame($expected, $this->allCards("{$query}&discount_min=25")->pluck('slug')->sort()->values()->all(), $query);
        }

        $genre = $this->getJson('/api/products?genre[]=rpg&discount_min=25&per_page=48')->assertOk()->json('data');
        $this->assertTrue(collect($genre)->every(fn ($p) => $p['discount_percent'] >= 25));
        $rpg = Product::whereHas('genres', fn ($q) => $q->where('slug', 'rpg'))->pluck('slug');
        $this->assertTrue(collect($genre)->every(fn ($p) => $rpg->contains($p['slug'])));

        foreach (['price_asc', 'price_desc', 'newest', 'bestselling'] as $sort) {
            $this->assertCount($base->where('discount_percent', '>=', 10)->count(), $this->allCards("discount_min=10&sort={$sort}"), $sort);
        }
        $prices = $this->allCards('discount_min=10&sort=price_asc', perPage: 5)->pluck('lowest_price_cents')->all();
        $sorted = $prices;
        sort($sorted);
        $this->assertSame($sorted, $prices, 'sorted across pages');
    }

    public function test_paging_through_a_filtered_list_has_no_duplicates_or_gaps(): void
    {
        $all = $this->allCards('discount_min=10&sort=bestselling', perPage: 48)->pluck('slug')->all();
        $paged = $this->allCards('discount_min=10&sort=bestselling', perPage: 4)->pluck('slug')->all();

        $this->assertSame($all, $paged);
        $this->assertSame(count($paged), count(array_unique($paged)));
    }

    /** @return array<string, array{string}> */
    public static function invalidValues(): array
    {
        return ['zero' => ['0'], 'not offered' => ['30'], 'hundred' => ['100'], 'negative' => ['-10'], 'text' => ['any'], 'decimal' => ['10.5']];
    }

    #[DataProvider('invalidValues')]
    public function test_only_the_offered_options_are_accepted(string $value): void
    {
        $this->getJson("/api/products?discount_min={$value}")->assertUnprocessable()->assertJsonValidationErrors('discount_min');
    }

    public function test_filter_counts_match_the_listing_and_follow_the_other_filters_counting(): void
    {
        $filters = $this->getJson('/api/products/filters')->assertOk()->json('discounts');

        $this->assertSame(ProductCatalog::DISCOUNT_OPTIONS, array_column($filters, 'min_percent'));
        foreach ($filters as $option) {
            $total = $this->getJson("/api/products?discount_min={$option['min_percent']}&per_page=1")->json('meta.total');
            $this->assertSame($total, $option['product_count'], "{$option['min_percent']}%");
        }
        // Like platform counts: the whole active catalog, independent of other selections.
        $platforms = array_sum(array_column($this->getJson('/api/products/filters')->json('platforms'), 'product_count'));
        $this->assertSame(Product::where('is_active', true)->count(), $platforms);
    }

    public function test_winter_sale_and_top_deals_links_show_discounted_products(): void
    {
        $banner = collect($this->getJson('/api/home/banners')->json('data'))->firstWhere('slug', 'winter-deals');
        $deals = collect($this->getJson('/api/home')->json('data'))->firstWhere('type', 'deals');
        $this->assertSame('/store?discount_min=1', $banner['cta_url']);
        $this->assertSame('/store?discount_min=1', $deals['see_all_url']);

        $cards = $this->allCards('discount_min=1');
        $this->assertGreaterThan(0, $cards->count());
        $this->assertTrue($cards->every(fn ($p) => $p['discount_percent'] >= 1));
    }

    // ---- helpers ----------------------------------------------------------------------------------

    /** Every card of a listing, following pagination. */
    private function allCards(string $query = '', int $perPage = 48): Collection
    {
        $cards = collect();
        $page = 1;
        do {
            $response = $this->getJson("/api/products?per_page={$perPage}&page={$page}".($query ? "&{$query}" : ''))->assertOk();
            $cards = $cards->concat($response->json('data'));
        } while ($page++ < $response->json('meta.last_page'));

        return $cards;
    }

    /** A product with one offer at $price (and $stock keys) against a retail price. */
    private function fixture(int $retail, int $price, int $stock = 1): Product
    {
        $suffix = Str::lower(Str::random(6));
        $product = Product::create([
            'slug' => "boundary-{$suffix}", 'title' => "Boundary Test {$suffix}", 'description' => 'Test fixture.',
            'platform_id' => Platform::firstOrFail()->id, 'region_id' => Region::firstOrFail()->id, 'retail_price_cents' => $retail,
        ]);
        $offer = Offer::create(['product_id' => $product->id, 'seller_id' => Seller::firstOrFail()->id, 'price_cents' => $price]);
        for ($i = 0; $i < $stock; $i++) {
            ProductKey::create(['offer_id' => $offer->id, 'code' => 'DEMO-'.Str::upper(Str::random(12))]);
        }

        return $product;
    }
}
