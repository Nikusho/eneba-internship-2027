<?php

namespace Tests\Feature\Api;

use App\Catalog\Compatibility;
use App\Models\Product;
use Database\Seeders\SellerProfileSeeder;
use Illuminate\Database\Events\TransactionBeginning;
use Illuminate\Database\Events\TransactionCommitted;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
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
        $this->assertSame(['devices' => 0, 'products' => 0], Compatibility::sync());

        // A wrong link (as if edited by hand) is corrected by the next sync.
        $product = Product::where('slug', 'starfield-xbox-global')->firstOrFail();
        DB::table('product_device')->insert(['product_id' => $product->id, 'device_id' => DB::table('devices')->where('slug', 'xbox-one')->value('id')]);
        $this->assertArrayHasKey('starfield-xbox-global', Compatibility::changes());
        $this->assertSame(['devices' => 0, 'products' => 1], Compatibility::sync());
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

    public function test_devices_are_stored_with_positions_one_to_eight_in_data_file_order(): void
    {
        $this->assertSame(
            array_combine(array_keys(Compatibility::data()['devices']), range(1, 8)),
            DB::table('devices')->orderBy('position')->orderBy('id')->pluck('position', 'slug')->all(),
        );
    }

    public function test_the_api_orders_devices_by_position_not_by_link_insertion_order(): void
    {
        $product = Product::where('slug', 'stardew-valley-steam-global')->firstOrFail();
        DB::table('product_device')->where('product_id', $product->id)->delete();
        foreach (['linux', 'macos', 'windows'] as $slug) {
            DB::table('product_device')->insert(['product_id' => $product->id, 'device_id' => DB::table('devices')->where('slug', $slug)->value('id')]);
        }

        $this->assertSame(['windows', 'macos', 'linux'], $this->getJson('/api/products/stardew-valley-steam-global')->json('data.works_on.*.slug'));
    }

    public function test_the_dry_run_reports_wrong_device_positions_even_when_every_link_is_correct(): void
    {
        DB::table('devices')->update(['position' => 1]); // the state the original bug produced
        $this->assertSame([], Compatibility::changes(), 'product links are correct');

        $wrong = Compatibility::deviceChanges();
        $this->assertSame(['macos', 'linux', 'ps4', 'ps5', 'xbox-one', 'xbox-series', 'switch'], array_keys($wrong));
        $this->assertSame([['macOS', 1], ['macOS', 2]], $wrong['macos']);

        $this->artisan('compatibility:sync', ['--dry-run' => true])
            ->expectsOutputToContain('8 devices listed, 7 to update.')
            ->expectsOutputToContain('Dry run')
            ->assertSuccessful();
        $this->assertSame(1, DB::table('devices')->where('slug', 'switch')->value('position'), 'dry run writes nothing');
    }

    public function test_the_sync_repairs_device_positions_once_and_touches_nothing_else(): void
    {
        DB::table('devices')->update(['position' => 1]);
        $snapshot = fn () => [
            DB::table('products')->orderBy('id')->get()->toArray(),
            DB::table('product_device')->orderBy('product_id')->orderBy('device_id')->get()->toArray(),
            DB::table('offers')->orderBy('id')->get()->toArray(),
            DB::table('product_keys')->orderBy('id')->get(['id', 'status', 'order_item_id'])->toArray(),
            DB::table('orders')->orderBy('id')->get()->toArray(),
        ];
        $before = $snapshot();
        $windowsUpdatedAt = DB::table('devices')->where('slug', 'windows')->value('updated_at');

        $this->artisan('compatibility:sync')->expectsOutputToContain('Updated 7 devices.')->assertSuccessful();

        $this->assertSame(range(1, 8), DB::table('devices')->orderBy('position')->pluck('position')->all());
        $this->assertSame($windowsUpdatedAt, DB::table('devices')->where('slug', 'windows')->value('updated_at'), 'a correct device is not rewritten');
        $this->assertEquals($before, $snapshot(), 'links, products, offers, keys and orders are untouched');
        $this->assertSame([], Compatibility::deviceChanges());
        $this->artisan('compatibility:sync')->expectsOutputToContain('already up to date')->assertSuccessful();
    }

    public function test_device_and_link_corrections_are_applied_in_one_transaction(): void
    {
        DB::table('devices')->update(['position' => 1]);
        $product = Product::where('slug', 'hades-steam-global')->firstOrFail();
        DB::table('product_device')->where('product_id', $product->id)->delete();
        $events = [];
        Event::listen(TransactionBeginning::class, function () use (&$events) {
            $events[] = 'begin';
        });
        Event::listen(TransactionCommitted::class, function () use (&$events) {
            $events[] = 'commit';
        });

        $this->assertSame(['devices' => 7, 'products' => 1], Compatibility::sync());

        $this->assertSame(['begin', 'commit'], $events);
        $this->assertSame([], Compatibility::deviceChanges());
        $this->assertSame([], Compatibility::changes());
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
