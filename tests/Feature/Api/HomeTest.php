<?php

namespace Tests\Feature\Api;

use App\Models\Banner;
use App\Models\HomeBlock;
use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** Homepage layout and its independent block endpoints (docs/HOMEPAGE.md). */
class HomeTest extends TestCase
{
    use RefreshDatabase;

    // ---- layout -------------------------------------------------------------------------------

    public function test_layout_lists_active_blocks_in_order_each_with_its_own_endpoint(): void
    {
        $blocks = $this->getJson('/api/home')->assertOk()->json('data');

        $this->assertSame(['banner', 'best_sellers', 'deals'], array_column($blocks, 'type'));
        $this->assertSame('/api/home/banners', $blocks[0]['endpoint']);
        $this->assertSame('/api/home/best-sellers?days=30&limit=10', $blocks[1]['endpoint']);
        $this->assertSame('/api/home/deals?limit=10', $blocks[2]['endpoint']);

        // "See all" targets come from the database too, so the frontend holds no link targets.
        $this->assertSame([null, '/store?sort=bestselling', '/store?discount_min=1'], array_column($blocks, 'see_all_url'));

        // Every endpoint the layout hands out actually works.
        foreach ($blocks as $block) {
            $this->getJson($block['endpoint'])->assertOk();
        }
    }

    public function test_layout_follows_the_database_order_and_hides_inactive_blocks(): void
    {
        HomeBlock::where('type', 'deals')->update(['position' => 0]);
        HomeBlock::where('type', 'best_sellers')->update(['is_active' => false]);

        $this->assertSame(['deals', 'banner'], $this->getJson('/api/home')->assertOk()->json('data.*.type'));
    }

    public function test_see_all_links_only_accept_same_site_paths(): void
    {
        HomeBlock::where('type', 'deals')->update(['settings' => ['limit' => 10, 'see_all_url' => 'https://evil.example/']]);
        HomeBlock::where('type', 'best_sellers')->update(['settings' => ['limit' => 10, 'see_all_url' => '//evil.example/']]);

        $this->assertSame([null, null, null], $this->getJson('/api/home')->json('data.*.see_all_url'));
    }

    // ---- banners ------------------------------------------------------------------------------

    public function test_banners_respect_active_flag_and_schedule(): void
    {
        Banner::create(['title' => 'Expired', 'position' => 0, 'ends_at' => now()->subDay()]);
        Banner::create(['title' => 'Future', 'position' => 0, 'starts_at' => now()->addDay()]);
        Banner::create(['title' => 'Running', 'position' => 0, 'starts_at' => now()->subDay(), 'ends_at' => now()->addDay()]);
        Banner::create(['title' => 'Inactive', 'position' => 0, 'is_active' => false]);

        $titles = $this->getJson('/api/home/banners')->assertOk()->json('data.*.title');

        $this->assertSame('Running', $titles[0]); // position 0 first
        $this->assertNotContains('Expired', $titles);
        $this->assertNotContains('Future', $titles);
        $this->assertNotContains('Inactive', $titles);
        $this->assertContains('Winter deals are here', $titles); // the seeded banners
    }

    // ---- best sellers -------------------------------------------------------------------------

    public function test_best_sellers_rank_recent_sales_and_only_show_buyable_products(): void
    {
        $response = $this->getJson('/api/home/best-sellers?limit=10&days=30')->assertOk()->assertJsonPath('meta.period', 'recent');
        $items = $response->json('data');

        $this->assertCount(10, $items);
        $recent = $this->unitsSoldSince(now()->subDays(30));
        $units = array_map(fn ($item) => $recent[$item['slug']] ?? 0, $items);
        $this->assertSame($units, $this->sortedDesc($units), 'Not ordered by recent units sold.');
        foreach ($items as $item) {
            $this->assertTrue($item['in_stock'], "{$item['slug']} is out of stock");
        }
        $this->assertSame(array_key_first($recent), $items[0]['slug'], 'The top seller of the window comes first.');
    }

    public function test_best_sellers_fall_back_to_all_time_sales_when_the_window_is_empty(): void
    {
        // The demo orders age over time: with no sales in the window, the block must not go empty.
        DB::table('orders')->update(['paid_at' => now()->subYears(2)]);

        $response = $this->getJson('/api/home/best-sellers?limit=4&days=30')->assertOk()->assertJsonPath('meta.period', 'all_time');

        $this->assertCount(4, $response->json('data'));
        $allTime = $this->unitsSoldSince(now()->subYears(10));
        $this->assertSame(array_key_first($allTime), $response->json('data.0.slug'));
    }

    // ---- deals --------------------------------------------------------------------------------

    public function test_deals_are_in_stock_discounted_and_biggest_discount_first(): void
    {
        $items = $this->getJson('/api/home/deals?limit=10')->assertOk()->json('data');

        $this->assertCount(10, $items);
        $exact = [];
        foreach ($items as $item) {
            $this->assertTrue($item['in_stock']);
            $this->assertGreaterThan(0, $item['discount_percent']);
            $exact[] = ($item['retail_price_cents'] - $item['lowest_price_cents']) / $item['retail_price_cents'];
        }
        $this->assertSame($exact, $this->sortedDesc($exact), 'Not ordered by discount.');
    }

    // ---- shared -------------------------------------------------------------------------------

    public function test_limits_are_validated_and_delisted_products_never_appear(): void
    {
        $this->getJson('/api/home/deals?limit=500')->assertStatus(422)->assertJsonPath('code', 'validation_failed');
        $this->getJson('/api/home/best-sellers?days=0')->assertStatus(422);

        $delisted = Product::where('is_active', false)->pluck('slug')->all();
        $slugs = [...$this->getJson('/api/home/deals?limit=24')->json('data.*.slug'), ...$this->getJson('/api/home/best-sellers?limit=24')->json('data.*.slug')];
        $this->assertSame([], array_intersect($delisted, $slugs));
    }

    public function test_no_key_codes_in_any_homepage_response(): void
    {
        foreach (['/api/home', '/api/home/banners', '/api/home/best-sellers', '/api/home/deals'] as $url) {
            $this->assertStringNotContainsString('DEMO-', $this->getJson($url)->assertOk()->getContent(), $url);
        }
    }

    /** @return array<string, int> slug => units sold since $since, highest first */
    private function unitsSoldSince($since): array
    {
        return DB::table('order_items')
            ->join('orders', 'orders.id', '=', 'order_items.order_id')
            ->join('offers', 'offers.id', '=', 'order_items.offer_id')
            ->join('products', 'products.id', '=', 'offers.product_id')
            ->where('orders.paid_at', '>=', $since)->where('products.is_active', true)
            ->groupBy('products.slug', 'products.id')
            ->selectRaw('products.slug, sum(order_items.quantity) as units')
            ->orderByDesc('units')->orderBy('products.id')
            ->pluck('units', 'slug')
            ->map(fn ($v) => (int) $v)->all();
    }

    private function sortedDesc(array $values): array
    {
        rsort($values);

        return $values;
    }
}
