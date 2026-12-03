<?php

namespace Tests\Feature\Api;

use App\Catalog\Compatibility;
use App\Models\Product;
use Database\Seeders\SellerProfileSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** Device compatibility per product edition (docs/COMPATIBILITY.md). */
class CompatibilityTest extends TestCase
{
    use RefreshDatabase;

    public function test_every_entry_names_a_real_product_and_known_devices(): void
    {
        $data = Compatibility::data();

        $this->assertSame(count($data['products']), Product::whereIn('slug', array_keys($data['products']))->count());
        foreach ($data['products'] as $slug => $devices) {
            $this->assertNotEmpty($devices, $slug);
            $this->assertSame([], array_diff($devices, array_keys($data['devices'])), $slug);
            $this->assertSame(count($devices), count(array_unique($devices)), "{$slug}: duplicate device");
        }
    }

    public function test_no_product_lists_a_device_its_store_cannot_have(): void
    {
        $data = Compatibility::data();
        $platforms = Product::whereIn('slug', array_keys($data['products']))->with('platform')->get()->pluck('platform.slug', 'slug');

        foreach ($data['products'] as $slug => $devices) {
            $allowed = $data['allowed'][$platforms[$slug]] ?? [];
            $this->assertSame([], array_values(array_diff($devices, $allowed)), "{$slug} ({$platforms[$slug]})");
        }
    }

    public function test_the_api_returns_each_editions_devices_in_display_order(): void
    {
        $data = Compatibility::data();
        $order = array_keys($data['devices']);

        foreach (['cyberpunk-2077-steam-global', 'cyberpunk-2077-xbox-na', 'stardew-valley-steam-global', 'marvels-spider-man-2-playstation-na', 'starfield-xbox-global', 'mario-kart-8-deluxe-nintendo-eshop-uk'] as $slug) {
            $expected = $data['products'][$slug];
            usort($expected, fn ($a, $b) => array_search($a, $order) <=> array_search($b, $order));
            $this->assertSame($expected, $this->getJson("/api/products/{$slug}")->assertOk()->json('data.works_on.*.slug'), $slug);
        }
        $this->assertSame(
            [['name' => 'Windows', 'slug' => 'windows'], ['name' => 'macOS', 'slug' => 'macos']],
            $this->getJson('/api/products/cyberpunk-2077-steam-global')->json('data.works_on'),
        );
    }

    public function test_a_product_without_verified_devices_shows_none(): void
    {
        $product = Product::where('slug', 'elden-ring-steam-global')->firstOrFail();
        DB::table('product_device')->where('product_id', $product->id)->delete();

        $this->getJson('/api/products/elden-ring-steam-global')->assertOk()->assertJsonPath('data.works_on', []);
    }

    public function test_sync_is_idempotent_and_restores_corrections(): void
    {
        $this->assertSame([], Compatibility::changes(), 'the seeded database matches the data file');
        $this->assertSame(0, Compatibility::sync());

        // A wrong link (as if edited by hand) is corrected by the next sync.
        $product = Product::where('slug', 'starfield-xbox-global')->firstOrFail();
        DB::table('product_device')->insert(['product_id' => $product->id, 'device_id' => DB::table('devices')->where('slug', 'xbox-one')->value('id')]);
        $this->assertArrayHasKey('starfield-xbox-global', Compatibility::changes());
        $this->assertSame(1, Compatibility::sync());
        $this->assertSame(['windows', 'xbox-series'], $this->getJson('/api/products/starfield-xbox-global')->json('data.works_on.*.slug'));
    }

    public function test_the_targeted_command_only_touches_device_tables(): void
    {
        $product = Product::where('slug', 'hades-steam-global')->firstOrFail();
        DB::table('product_device')->where('product_id', $product->id)->delete();
        $snapshot = fn () => [
            DB::table('products')->orderBy('id')->get()->toArray(),
            DB::table('offers')->orderBy('id')->get()->toArray(),
            DB::table('product_keys')->orderBy('id')->get(['id', 'status', 'order_item_id'])->toArray(),
            DB::table('orders')->orderBy('id')->get()->toArray(),
        ];
        $before = $snapshot();

        $this->artisan('compatibility:sync', ['--dry-run' => true])->expectsOutputToContain('hades-steam-global')->expectsOutputToContain('Dry run')->assertSuccessful();
        $this->assertSame([], $this->getJson('/api/products/hades-steam-global')->json('data.works_on'), 'dry run writes nothing');

        $this->artisan('compatibility:sync')->expectsOutputToContain('Updated 1 products.')->assertSuccessful();
        $this->assertSame(['windows', 'macos'], $this->getJson('/api/products/hades-steam-global')->json('data.works_on.*.slug'));
        $this->assertEquals($before, $snapshot(), 'products, offers, keys and orders are untouched');

        $this->artisan('compatibility:sync')->expectsOutputToContain('already up to date')->assertSuccessful();
    }

    public function test_the_seller_profile_seeder_only_updates_seller_profile_fields(): void
    {
        DB::table('sellers')->where('slug', 'pixelvault')->update(['about' => null, 'member_since' => null, 'reviews_count' => 18240]);
        $snapshot = fn () => [
            DB::table('products')->orderBy('id')->get()->toArray(),
            DB::table('offers')->orderBy('id')->get()->toArray(),
            DB::table('product_keys')->orderBy('id')->get(['id', 'status', 'order_item_id'])->toArray(),
            DB::table('orders')->orderBy('id')->get()->toArray(),
            DB::table('sellers')->orderBy('id')->get(['id', 'name', 'slug'])->toArray(),
        ];
        $before = $snapshot();

        $this->seed(SellerProfileSeeder::class);

        $seller = DB::table('sellers')->where('slug', 'pixelvault')->first();
        $this->assertSame([48, '2019-03-14'], [$seller->reviews_count, substr((string) $seller->member_since, 0, 10)]);
        $this->assertNotNull($seller->about);
        $this->assertEquals($before, $snapshot(), 'nothing else changed');
    }

    public function test_the_product_page_loads_devices_in_a_fixed_number_of_queries(): void
    {
        $count = function (string $slug) {
            DB::flushQueryLog();
            DB::enableQueryLog();
            $this->getJson("/api/products/{$slug}")->assertOk();
            $queries = count(DB::getQueryLog());
            DB::disableQueryLog();

            return $queries;
        };

        $this->assertSame($count('elden-ring-steam-global'), $count('stardew-valley-steam-global'), 'one device vs three');
    }
}
