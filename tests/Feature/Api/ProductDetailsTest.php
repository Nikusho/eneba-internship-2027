<?php

namespace Tests\Feature\Api;

use App\Catalog\Compatibility;
use App\Catalog\ProductDetails;
use App\Models\Product;
use App\Models\SystemRequirement;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** Descriptions, features, system requirements and console details (docs/PRODUCT_DETAILS.md). */
class ProductDetailsTest extends TestCase
{
    use RefreshDatabase;

    public function test_every_product_has_an_original_multi_paragraph_description_and_features(): void
    {
        $data = ProductDetails::data();
        $this->assertSame(Product::count(), count($data['products']), 'every catalogue product is covered');
        $this->assertSame([], array_diff(array_unique(array_values($data['products'])), array_keys($data['games'])));

        foreach ($data['games'] as $key => $game) {
            $paragraphs = preg_split('/\n\s*\n/', $game['description']);
            $this->assertGreaterThanOrEqual(2, count($paragraphs), $key);
            $this->assertGreaterThan(250, mb_strlen($game['description']), $key);
            $this->assertStringNotContainsStringIgnoringCase('eneba', $game['description'], $key);
            $this->assertGreaterThanOrEqual(3, count($game['features']), $key);
            $this->assertSame(count($game['features']), count(array_unique($game['features'])), $key);
        }
        // Each game has its own text: no two descriptions are the same.
        $texts = array_column($data['games'], 'description');
        $this->assertSame(count($texts), count(array_unique($texts)));
    }

    public function test_pc_requirements_exist_only_for_verified_pc_platforms(): void
    {
        $data = ProductDetails::data();
        $devices = Compatibility::data()['products'];
        $platformToDevice = ['windows' => 'windows', 'macos' => 'macos', 'linux' => 'linux'];
        $products = Product::with('platform')->get()->keyBy('slug');

        foreach ($data['requirements'] as $slug => $platforms) {
            $this->assertArrayHasKey($slug, $products, $slug);
            $this->assertContains($products[$slug]->platform->slug, ['steam', 'ea-app', 'ubisoft-connect'], "{$slug}: PC store only");
            $this->assertArrayHasKey('windows', $platforms, "{$slug}: Windows listed");
            $this->assertNotNull($platforms['windows']['minimum'] ?? null, "{$slug}: Windows minimum");
            foreach ($platforms as $platform => $tiers) {
                // A requirements tab only for an OS the edition is verified to run on.
                $this->assertContains($platformToDevice[$platform], $devices[$slug], "{$slug}: {$platform}");
                foreach ($tiers as $tier => $fields) {
                    $this->assertContains($tier, SystemRequirement::TIERS);
                    $this->assertSame([], array_diff(array_keys($fields), SystemRequirement::FIELDS), "{$slug} {$platform} {$tier}");
                    $this->assertNotEmpty($fields['memory'] ?? null, "{$slug} {$platform} {$tier}: memory");
                }
            }
        }
        // Every PC-store product has requirements; consoles and Xbox editions have none.
        foreach ($products as $slug => $product) {
            $isPc = in_array($product->platform->slug, ['steam', 'ea-app', 'ubisoft-connect'], true);
            $this->assertSame($isPc, isset($data['requirements'][$slug]), $slug);
            $this->assertSame(! $isPc, isset($data['console'][$slug]), "{$slug}: console details");
        }
    }

    public function test_the_api_returns_pc_requirements_by_platform_in_order(): void
    {
        $data = $this->getJson('/api/products/hollow-knight-steam-global')->assertOk()->json('data');

        $this->assertSame(['windows', 'macos', 'linux'], array_keys($data['system_requirements']));
        $this->assertSame(['minimum', 'recommended'], array_keys($data['system_requirements']['windows']));
        $this->assertSame('4 GB RAM', $data['system_requirements']['windows']['minimum']['memory']);
        $this->assertSame(['os', 'processor', 'memory', 'graphics', 'directx', 'storage', 'notes'], array_keys($data['system_requirements']['linux']['minimum']));
        $this->assertSame([], $data['console_details']);
        $this->assertCount(4, $data['features']);
        $this->assertStringContainsString("\n\n", $data['description']);

        // A platform with only a minimum tier returns recommended: null.
        $stardew = $this->getJson('/api/products/stardew-valley-steam-global')->json('data.system_requirements');
        $this->assertNull($stardew['macos']['recommended']);
        // A value the store doesn't list stays null rather than being guessed.
        $this->assertNull($this->getJson('/api/products/resident-evil-4-steam-global')->json('data.system_requirements.windows.minimum.storage'));
    }

    public function test_console_products_get_console_details_and_no_pc_requirements(): void
    {
        $switch = $this->getJson('/api/products/mario-kart-8-deluxe-nintendo-eshop-uk')->assertOk();
        $switch->assertJsonPath('data.system_requirements', []);
        $this->assertContains(['label' => 'File size', 'value' => '11.3 GB'], $switch->json('data.console_details'));

        // Xbox Play Anywhere: Windows is a verified device, but xbox.com publishes no PC requirements.
        $xbox = $this->getJson('/api/products/starfield-xbox-global')->assertOk();
        $xbox->assertJsonPath('data.system_requirements', []);
        $this->assertContains('windows', $xbox->json('data.works_on.*.slug'));
        $this->assertContains(['label' => 'Xbox Play Anywhere', 'value' => 'Also playable on Windows PC'], $xbox->json('data.console_details'));
    }

    public function test_sync_is_idempotent_restores_corrections_and_only_touches_detail_data(): void
    {
        $this->assertSame([], ProductDetails::changes(), 'the seeded database matches the data file');

        $hades = Product::where('slug', 'hades-steam-global')->firstOrFail();
        DB::table('products')->where('id', $hades->id)->update(['description' => 'Edited by hand', 'features' => null]);
        DB::table('system_requirements')->where('product_id', $hades->id)->where('platform', 'macos')->delete();
        $snapshot = fn () => [
            DB::table('products')->orderBy('id')->get(['id', 'slug', 'title', 'retail_price_cents', 'is_active', 'cover_image_url', 'publisher'])->toArray(),
            DB::table('offers')->orderBy('id')->get()->toArray(),
            DB::table('product_keys')->orderBy('id')->get(['id', 'status', 'order_item_id'])->toArray(),
            DB::table('orders')->orderBy('id')->get()->toArray(),
            DB::table('product_device')->orderBy('product_id')->orderBy('device_id')->get()->toArray(),
        ];
        $before = $snapshot();

        $this->artisan('catalog:sync-details', ['--dry-run' => true])->expectsOutputToContain('hades-steam-global')->expectsOutputToContain('Dry run')->assertSuccessful();
        $this->assertSame('Edited by hand', $hades->fresh()->description, 'dry run writes nothing');

        $this->artisan('catalog:sync-details')->expectsOutputToContain('Updated 1 products.')->assertSuccessful();
        $data = $this->getJson('/api/products/hades-steam-global')->json('data');
        $this->assertStringStartsWith('Hades is a rogue-like', $data['description']);
        $this->assertNotEmpty($data['features']);
        $this->assertArrayHasKey('macos', $data['system_requirements']);
        $this->assertEquals($before, $snapshot(), 'other product columns, offers, keys, orders and compatibility unchanged');

        $this->artisan('catalog:sync-details')->expectsOutputToContain('already up to date')->assertSuccessful();
    }

    public function test_the_product_api_loads_details_in_a_fixed_number_of_queries(): void
    {
        $count = function (string $slug) {
            DB::flushQueryLog();
            DB::enableQueryLog();
            $this->getJson("/api/products/{$slug}")->assertOk();
            $queries = count(DB::getQueryLog());
            DB::disableQueryLog();

            return $queries;
        };

        $this->assertSame($count('mario-kart-8-deluxe-nintendo-eshop-uk'), $count('hollow-knight-steam-global'), '0 vs 6 requirement rows');
    }
}
