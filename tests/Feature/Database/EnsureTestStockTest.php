<?php

namespace Tests\Feature\Database;

use App\Models\Offer;
use App\Models\ProductKey;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** The browser-test stock fixture: local only, adds available keys, never touches anything else. */
class EnsureTestStockTest extends TestCase
{
    use RefreshDatabase;

    public function test_it_refuses_outside_the_local_environment(): void
    {
        $before = ProductKey::count();
        foreach (['production', 'testing', 'staging'] as $env) {
            $this->app['env'] = $env;
            $this->artisan('e2e:stock')->expectsOutputToContain('Refused')->assertFailed();
        }
        $this->assertSame($before, ProductKey::count());
    }

    public function test_it_tops_up_only_available_keys_and_is_idempotent(): void
    {
        $this->app['env'] = 'local';
        $offer = Offer::where('is_active', true)->whereHas('product', fn ($q) => $q->where('is_active', true))->orderBy('id')->firstOrFail();
        ProductKey::where('offer_id', $offer->id)->where('status', 'available')->orderBy('id')->skip(1)->take(1000)->get()->each->delete();
        $sold = DB::table('product_keys')->where('status', 'sold')->orderBy('id')->get(['id', 'code', 'order_item_id', 'sold_at'])->toArray();
        $snapshot = fn () => [DB::table('orders')->count(), DB::table('offers')->orderBy('id')->get(['id', 'price_cents', 'is_active'])->toArray()];
        $before = $snapshot();

        $this->artisan('e2e:stock', ['--min' => 6])->assertSuccessful();
        $this->assertSame(6, ProductKey::where('offer_id', $offer->id)->where('status', 'available')->count());
        $this->assertSame(0, DB::table('offers')->join('products', 'products.id', '=', 'offers.product_id')
            ->where('offers.is_active', true)->where('products.is_active', true)
            ->whereRaw("(select count(*) from product_keys k where k.offer_id = offers.id and k.status = 'available') < 6")->count());

        $count = ProductKey::count();
        $this->artisan('e2e:stock', ['--min' => 6])->expectsOutputToContain('Added 0')->assertSuccessful();
        $this->assertSame($count, ProductKey::count(), 'a second run adds nothing');

        $this->assertEquals($sold, DB::table('product_keys')->where('status', 'sold')->orderBy('id')->get(['id', 'code', 'order_item_id', 'sold_at'])->toArray(), 'sold keys untouched');
        $this->assertEquals($before, $snapshot(), 'orders and offers untouched');
        $this->assertSame(0, ProductKey::where('code', 'not like', 'DEMO-____-____-____')->count(), 'codes keep the demo format');
    }
}
