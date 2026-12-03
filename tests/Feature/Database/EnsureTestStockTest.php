<?php

namespace Tests\Feature\Database;

use App\Console\Commands\EnsureTestStock;
use App\Models\Offer;
use App\Models\ProductKey;
use App\Support\DevelopmentDatabaseGuard;
use Database\Seeders\CatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** The browser-test stock fixture: local only, adds available keys, never touches anything else. */
class EnsureTestStockTest extends TestCase
{
    use RefreshDatabase;

    /** The write tests run on the test database, which the real guard (correctly) refuses: stand in for it. */
    private function allowFixtureWrites(): void
    {
        $this->app->instance(DevelopmentDatabaseGuard::class, new class($this->app) extends DevelopmentDatabaseGuard
        {
            public function reason(): ?string
            {
                return null;
            }
        });
    }

    public function test_the_real_guard_refuses_here_even_with_app_env_local(): void
    {
        $before = ProductKey::count();
        $this->app['env'] = 'local'; // still .env.testing and no DB_DEV_ENDPOINT match: refused
        $this->artisan('e2e:stock')->expectsOutputToContain('Refused')->assertFailed();
        $this->assertSame($before, ProductKey::count());
    }

    public function test_it_refuses_outside_the_local_environment(): void
    {
        $before = ProductKey::count();
        foreach (['production', 'testing', 'staging'] as $env) {
            $this->app['env'] = $env;
            $this->artisan('e2e:stock')->expectsOutputToContain('Refused')->assertFailed();
        }
        $this->assertSame($before, ProductKey::count());
    }

    public function test_out_of_stock_and_low_stock_products_keep_their_designed_stock(): void
    {
        $this->allowFixtureWrites();
        $out = Offer::whereHas('product', fn ($q) => $q->where('slug', 'cities-skylines-ii-steam-global'))->where('is_active', true)->firstOrFail();
        // A key an earlier version of the fixture added to a designed "out of stock" offer.
        DB::table('product_keys')->insert(['offer_id' => $out->id, 'code' => EnsureTestStock::code($out->id, 0), 'status' => 'available', 'created_at' => now(), 'updated_at' => now()]);
        $lowStockBefore = DB::table('offers')->join('products', 'products.id', '=', 'offers.product_id')
            ->whereIn('products.slug', $this->lowSlugs())
            ->pluck('offers.id')->mapWithKeys(fn ($id) => [$id => ProductKey::where('offer_id', $id)->where('status', 'available')->count()])->all();

        $this->artisan('e2e:stock', ['--min' => 10])->assertSuccessful();

        $this->assertSame(0, ProductKey::where('offer_id', $out->id)->where('status', 'available')->count(), 'designed out-of-stock stays out of stock');
        foreach ($lowStockBefore as $id => $count) {
            $this->assertSame($count, ProductKey::where('offer_id', $id)->where('status', 'available')->count(), "low-stock offer {$id} unchanged");
        }
    }

    /** @return list<string> */
    private function lowSlugs(): array
    {
        return $this->slugsWithProfile(['low']);
    }

    /** @return list<string> product slugs whose seed profile is one of $profiles */
    private function slugsWithProfile(array $profiles): array
    {
        $data = require database_path('seeders/data/catalog.php');
        $codes = array_column($data['regions'], 'code', 'slug');

        return collect($data['products'])->filter(fn ($r) => in_array($r[8] ?? null, $profiles, true))
            ->map(fn ($r) => CatalogSeeder::productSlug($r[0], $r[1], $codes[$r[2]]))->values()->all();
    }

    public function test_it_tops_up_only_available_keys_and_is_idempotent(): void
    {
        $this->allowFixtureWrites();
        $offer = Offer::where('is_active', true)->whereHas('product', fn ($q) => $q->where('is_active', true))->orderBy('id')->firstOrFail();
        ProductKey::where('offer_id', $offer->id)->where('status', 'available')->orderBy('id')->skip(1)->take(1000)->get()->each->delete();
        $sold = DB::table('product_keys')->where('status', 'sold')->orderBy('id')->get(['id', 'code', 'order_item_id', 'sold_at'])->toArray();
        $snapshot = fn () => [DB::table('orders')->count(), DB::table('offers')->orderBy('id')->get(['id', 'price_cents', 'is_active'])->toArray()];
        $before = $snapshot();

        $this->artisan('e2e:stock', ['--min' => 6])->assertSuccessful();
        $this->assertSame(6, ProductKey::where('offer_id', $offer->id)->where('status', 'available')->count());
        $this->assertSame(0, DB::table('offers')->join('products', 'products.id', '=', 'offers.product_id')
            ->where('offers.is_active', true)->where('products.is_active', true)
            ->whereNotIn('products.slug', $this->slugsWithProfile(['out', 'low'])) // left as designed
            ->whereRaw("(select count(*) from product_keys k where k.offer_id = offers.id and k.status = 'available') < 6")->count());

        $count = ProductKey::count();
        $this->artisan('e2e:stock', ['--min' => 6])->expectsOutputToContain('Added 0')->assertSuccessful();
        $this->assertSame($count, ProductKey::count(), 'a second run adds nothing');

        $this->assertEquals($sold, DB::table('product_keys')->where('status', 'sold')->orderBy('id')->get(['id', 'code', 'order_item_id', 'sold_at'])->toArray(), 'sold keys untouched');
        $this->assertEquals($before, $snapshot(), 'orders and offers untouched');
        $this->assertSame(0, ProductKey::where('code', 'not like', 'DEMO-____-____-____')->count(), 'codes keep the demo format');
    }
}
