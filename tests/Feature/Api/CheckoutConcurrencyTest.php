<?php

namespace Tests\Feature\Api;

use App\Checkout\CheckoutRejected;
use App\Checkout\CheckoutService;
use App\Models\Genre;
use App\Models\Offer;
use App\Models\Platform;
use App\Models\Product;
use App\Models\ProductKey;
use App\Models\Region;
use App\Models\Seller;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * Two checkouts at the same moment, using two real database connections (two sessions).
 *
 * The other tests run inside one rolled-back transaction, which a second connection can't see,
 * so this test commits its own small fixture and deletes it again afterwards. It only ever runs
 * on the test branch (TestDatabaseGuard).
 */
class CheckoutConcurrencyTest extends TestCase
{
    private Offer $offer;

    private array $userIds = [];

    protected function setUp(): void
    {
        parent::setUp();
        config(['database.connections.second' => config('database.connections.'.config('database.default'))]);

        $suffix = Str::lower(Str::random(8));
        $product = Product::create([
            'slug' => "concurrency-{$suffix}", 'title' => "Concurrency Test {$suffix}", 'description' => 'Test fixture.',
            'platform_id' => Platform::firstOrCreate(['slug' => 'steam'], ['name' => 'Steam'])->id,
            'region_id' => Region::firstOrCreate(['slug' => 'global'], ['name' => 'Global', 'code' => 'GLOBAL'])->id,
            'retail_price_cents' => 2000,
        ]);
        $seller = Seller::create(['name' => "Seller {$suffix}", 'slug' => "seller-{$suffix}", 'rating' => 4.5]);
        $this->offer = Offer::create(['product_id' => $product->id, 'seller_id' => $seller->id, 'price_cents' => 1000]);
        // Exactly one key: the last one in stock.
        ProductKey::create(['offer_id' => $this->offer->id, 'code' => 'DEMO-'.Str::upper(Str::random(12))]);
    }

    protected function tearDown(): void
    {
        // Delete the committed fixture in foreign-key order.
        $itemIds = DB::table('order_items')->where('offer_id', $this->offer->id)->pluck('id');
        $orderIds = DB::table('order_items')->whereIn('id', $itemIds)->pluck('order_id');
        DB::table('product_keys')->where('offer_id', $this->offer->id)->delete();
        DB::table('order_items')->whereIn('id', $itemIds)->delete();
        DB::table('orders')->whereIn('id', $orderIds)->delete();
        DB::table('users')->whereIn('id', $this->userIds)->delete();
        $productId = $this->offer->product_id;
        $sellerId = $this->offer->seller_id;
        DB::table('offers')->where('id', $this->offer->id)->delete();
        DB::table('products')->where('id', $productId)->delete();
        DB::table('sellers')->where('id', $sellerId)->delete();
        DB::disconnect('second');

        parent::tearDown();
    }

    private function buyer(): User
    {
        $user = User::create(['name' => 'Buyer', 'email' => 'concurrency-'.Str::lower(Str::random(10)).'@example.test', 'password' => 'buyer-pass-1']);
        $this->userIds[] = $user->id;

        return $user;
    }

    public function test_while_one_checkout_holds_the_last_key_another_cannot_take_it(): void
    {
        $items = [['offer_id' => $this->offer->id, 'quantity' => 1]];
        $checkout = app(CheckoutService::class);

        // Session B: another buyer's checkout is in progress and has locked the last key
        // (exactly the query CheckoutService runs), but hasn't committed yet.
        $second = DB::connection('second');
        $second->beginTransaction();
        $locked = $second->table('product_keys')->where('offer_id', $this->offer->id)->where('status', 'available')
            ->orderBy('id')->limit(1)->lock('for update skip locked')->pluck('id');
        $this->assertCount(1, $locked);

        // Session A: our checkout at the same moment. It must not get the same key, and must not wait:
        // with lock_timeout set, any wait for B's lock would fail with a lock-timeout error instead.
        // (A stopwatch would only measure network latency to the remote database.)
        DB::statement("SET lock_timeout = '5s'");
        try {
            $checkout->checkout($this->buyer(), (string) Str::uuid(), $items, 1000);
            $this->fail('The second checkout must not get a key that another checkout holds.');
        } catch (CheckoutRejected $e) {
            $this->assertSame('insufficient_stock', $e->errorCode);
        }
        DB::statement('RESET lock_timeout');

        // Session B gives up (e.g. its payment failed): the key is free again and can be sold.
        $second->rollBack();
        [$order, $created] = $checkout->checkout($this->buyer(), (string) Str::uuid(), $items, 1000);
        $this->assertTrue($created);
        $this->assertSame(1, $order->items()->first()->keys()->count());

        // And now it's really gone: nobody can buy it again.
        try {
            $checkout->checkout($this->buyer(), (string) Str::uuid(), $items, 1000);
            $this->fail('A sold key must never be sold again.');
        } catch (CheckoutRejected $e) {
            $this->assertSame('cart_changed', $e->errorCode); // stock 0
        }
        $this->assertSame(1, ProductKey::where('offer_id', $this->offer->id)->where('status', 'sold')->count());
    }
}
