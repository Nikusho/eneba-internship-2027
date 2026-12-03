<?php

namespace Tests\Feature\Api;

use App\Catalog\ProductCatalog;
use App\Models\Offer;
use App\Models\Order;
use App\Models\Product;
use App\Models\ProductKey;
use App\Models\Seller;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/** Seller profiles and seller-scoped catalogs (docs/SELLERS.md). */
class SellerTest extends TestCase
{
    use RefreshDatabase;

    private const SELLER = 'pixelvault';

    protected function setUp(): void
    {
        parent::setUp();
        $this->withHeaders(['Referer' => 'http://localhost/', 'Accept' => 'application/json']);
    }

    private function seller(): Seller
    {
        return Seller::where('slug', self::SELLER)->firstOrFail();
    }

    /** Keys sold through paid orders of this seller's offers, computed independently. */
    private function soldBy(Seller $seller): int
    {
        return (int) Order::where('status', Order::STATUS_PAID)->with('items.offer')->get()
            ->flatMap->items->filter(fn ($item) => $item->offer->seller_id === $seller->id)->sum('quantity');
    }

    /** @return list<array<string, mixed>> every card of a listing, following pagination */
    private function cards(string $query): array
    {
        $cards = [];
        $page = 1;
        do {
            $response = $this->getJson("/api/products?per_page=48&page={$page}&{$query}")->assertOk();
            $cards = [...$cards, ...$response->json('data')];
        } while ($page++ < $response->json('meta.last_page'));

        return $cards;
    }

    // ---- profile ------------------------------------------------------------------------------

    public function test_the_profile_returns_the_seller_and_calculated_statistics(): void
    {
        $seller = $this->seller();
        $active = Offer::where('seller_id', $seller->id)->where('is_active', true)->whereHas('product', fn ($q) => $q->where('is_active', true));

        $this->getJson('/api/sellers/'.self::SELLER)->assertOk()->assertExactJson(['data' => [
            'name' => 'PixelVault',
            'slug' => self::SELLER,
            'rating' => 4.9,
            'reviews_count' => 48,
            'is_verified' => true,
            'member_since' => '2019-03-14',
            'about' => $seller->about,
            'stats' => [
                'completed_sales' => $this->soldBy($seller),
                'active_offers' => (clone $active)->count(),
                'offers_in_stock' => (clone $active)->whereHas('availableKeys')->count(),
            ],
        ]]);
    }

    public function test_completed_sales_rise_after_a_paid_checkout_and_ignore_other_sellers(): void
    {
        $seller = $this->seller();
        $before = $this->getJson('/api/sellers/'.self::SELLER)->json('data.stats.completed_sales');
        $this->assertSame($this->soldBy($seller), $before);
        $this->assertGreaterThan(0, $before, 'the demo orders include this seller');

        $offer = Offer::where('seller_id', $seller->id)->where('is_active', true)->whereHas('availableKeys', null, '>=', 2)->firstOrFail();
        $other = Offer::where('seller_id', '!=', $seller->id)->where('is_active', true)->whereHas('availableKeys')->firstOrFail();
        $otherBefore = $this->getJson('/api/sellers/'.$other->seller->slug)->json('data.stats.completed_sales');
        $user = User::create(['name' => 'Buyer', 'email' => 'seller-buyer-'.Str::random(6).'@example.test', 'password' => 'correct-horse-42']);
        $items = [['offer_id' => $offer->id, 'quantity' => 2]];
        $total = $this->postJson('/api/cart/quote', ['items' => $items])->json('data.total_cents');
        $this->actingAs($user, 'web')->withHeader('Idempotency-Key', (string) Str::uuid())
            ->postJson('/api/checkout', ['items' => $items, 'expected_total_cents' => $total])->assertCreated();

        $this->assertSame($before + 2, $this->getJson('/api/sellers/'.self::SELLER)->json('data.stats.completed_sales'));
        $this->assertSame($otherBefore, $this->getJson('/api/sellers/'.$other->seller->slug)->json('data.stats.completed_sales'));
    }

    public function test_an_unknown_seller_is_not_found(): void
    {
        $this->getJson('/api/sellers/no-such-seller')->assertNotFound();
        $this->getJson('/api/products?seller=no-such-seller')->assertUnprocessable()->assertJsonValidationErrors('seller');
        $this->getJson('/api/products/filters?seller=no-such-seller')->assertUnprocessable();
    }

    public function test_review_counts_are_realistic_for_the_demo(): void
    {
        $orders = Order::count();
        foreach (Seller::all() as $seller) {
            $this->assertLessThanOrEqual(100, $seller->reviews_count, $seller->slug);
            $this->assertNotNull($seller->member_since, $seller->slug);
        }
        $this->assertGreaterThan(0, $orders);
    }

    // ---- seller catalog -----------------------------------------------------------------------

    public function test_the_listing_shows_exactly_the_products_this_seller_offers(): void
    {
        $seller = $this->seller();
        $expected = Product::where('is_active', true)
            ->whereHas('offers', fn ($q) => $q->where('seller_id', $seller->id)->where('is_active', true))
            ->pluck('slug')->sort()->values()->all();

        $listed = collect($this->cards('seller='.self::SELLER))->pluck('slug')->sort()->values()->all();

        $this->assertSame($expected, $listed);
    }

    public function test_cards_show_this_sellers_price_discount_stock_and_offer_even_when_another_is_cheaper(): void
    {
        $seller = $this->seller();
        $offers = Offer::where('seller_id', $seller->id)->where('is_active', true)->withCount('availableKeys')->get()->keyBy('product_id');
        $products = Product::whereIn('id', $offers->keys())->get()->keyBy('slug');
        $cheaperElsewhere = 0;

        foreach ($this->cards('seller='.self::SELLER) as $card) {
            $product = $products[$card['slug']];
            $offer = $offers[$product->id];
            $inStock = $offer->available_keys_count > 0;
            $this->assertSame($inStock, $card['in_stock'], $card['slug']);
            $this->assertSame($inStock ? $offer->price_cents : null, $card['lowest_price_cents'], $card['slug']);
            $this->assertSame($inStock ? $offer->id : null, $card['cheapest_offer_id'], $card['slug']);
            $this->assertSame(ProductCatalog::discountPercent($product->retail_price_cents, $inStock ? $offer->price_cents : null), $card['discount_percent']);
            $this->assertSame($inStock ? 1 : 0, $card['offers_in_stock']);

            $marketplace = collect($this->getJson('/api/products?per_page=48&q='.urlencode($product->title))->json('data'))->firstWhere('slug', $card['slug']);
            if ($marketplace['lowest_price_cents'] !== null && $card['lowest_price_cents'] !== null && $marketplace['lowest_price_cents'] < $card['lowest_price_cents']) {
                $cheaperElsewhere++;
            }
        }
        $this->assertGreaterThan(0, $cheaperElsewhere, 'some products are cheaper from another seller, yet the card shows this seller\'s price');
    }

    public function test_inactive_offers_and_delisted_products_are_left_out_and_sold_out_offers_show_out_of_stock(): void
    {
        $seller = $this->seller();
        [$inactive, $delisted, $soldOut] = Offer::where('seller_id', $seller->id)->where('is_active', true)->orderBy('id')->limit(3)->get()->all();
        $inactive->update(['is_active' => false]);
        Product::whereKey($delisted->product_id)->update(['is_active' => false]);
        ProductKey::where('offer_id', $soldOut->id)->where('status', ProductKey::STATUS_AVAILABLE)->delete();

        $cards = collect($this->cards('seller='.self::SELLER))->keyBy('slug');
        $this->assertFalse($cards->has($inactive->product->slug));
        $this->assertFalse($cards->has($delisted->product->slug));
        $this->assertTrue($cards->has($soldOut->product->slug));
        $this->assertFalse($cards[$soldOut->product->slug]['in_stock']);
        $this->assertNull($cards[$soldOut->product->slug]['cheapest_offer_id']);
    }

    public function test_filters_search_sorting_and_pagination_work_within_the_seller(): void
    {
        $all = collect($this->cards('seller='.self::SELLER));
        $expected = $all->filter(fn ($c) => $c['platform']['slug'] === 'steam' && $c['discount_percent'] >= 10)->pluck('slug')->sort()->values()->all();
        $this->assertSame($expected, collect($this->cards('seller='.self::SELLER.'&platform[]=steam&discount_min=10'))->pluck('slug')->sort()->values()->all());

        $byPrice = collect($this->cards('seller='.self::SELLER.'&in_stock=1&sort=price_asc'))->pluck('lowest_price_cents')->all();
        $sorted = $byPrice;
        sort($sorted);
        $this->assertSame($sorted, $byPrice);

        $paged = [];
        $page = 1;
        do {
            $response = $this->getJson('/api/products?seller='.self::SELLER."&per_page=5&page={$page}&sort=bestselling")->assertOk();
            $paged = [...$paged, ...$response->json('data.*.slug')];
        } while ($page++ < $response->json('meta.last_page'));
        $this->assertSame($all->count(), count($paged));
        $this->assertSame(count($paged), count(array_unique($paged)));
    }

    public function test_filter_counts_are_faceted_within_the_seller(): void
    {
        $facets = $this->getJson('/api/products/filters?seller='.self::SELLER.'&platform[]=steam')->assertOk()->json();
        $total = fn (string $q) => $this->getJson('/api/products?per_page=1&seller='.self::SELLER.'&'.$q)->json('meta.total');

        foreach ($facets['platforms'] as $option) {
            $this->assertSame($total('platform[]='.$option['slug']), $option['product_count'], $option['slug']);
        }
        foreach ($facets['genres'] as $option) {
            $this->assertSame($total('platform[]=steam&genre[]='.$option['slug']), $option['product_count'], $option['slug']);
        }
        foreach ($facets['discounts'] as $option) {
            $this->assertSame($total("platform[]=steam&discount_min={$option['min_percent']}"), $option['product_count']);
        }
        $this->assertSame($total('platform[]=steam'), $facets['discount_all_count']);
        $this->assertLessThan(
            collect($this->getJson('/api/products/filters')->json('platforms'))->sum('product_count'),
            collect($facets['platforms'])->sum('product_count'),
            'scoped to the seller, not the whole catalog',
        );
    }

    public function test_the_product_page_links_each_offer_to_its_own_seller(): void
    {
        $offers = $this->getJson('/api/products/elden-ring-steam-global')->assertOk()->json('data.offers');
        foreach ($offers as $offer) {
            $this->assertSame(Offer::findOrFail($offer['id'])->seller->slug, $offer['seller']['slug']);
        }
    }

    public function test_the_profile_uses_a_fixed_number_of_queries(): void
    {
        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->getJson('/api/sellers/'.self::SELLER)->assertOk();
        $queries = count(DB::getQueryLog());
        DB::disableQueryLog();

        $this->assertLessThanOrEqual(1, $queries);
    }
}
