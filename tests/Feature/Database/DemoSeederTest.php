<?php

namespace Tests\Feature\Database;

use App\Models\Offer;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\ProductKey;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/** The demo seeders: coverage of catalog features, consistency, and safe re-runs. */
class DemoSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_demo_data_covers_every_catalog_feature(): void
    {
        $active = Product::where('is_active', true);

        $this->assertBetween(30, 40, (clone $active)->count(), 'active products');
        $this->assertGreaterThanOrEqual(6, (clone $active)->distinct()->count('platform_id'), 'platforms');
        $this->assertGreaterThanOrEqual(4, (clone $active)->distinct()->count('region_id'), 'regions');
        $this->assertGreaterThanOrEqual(10, DB::table('product_genre')->distinct()->count('genre_id'), 'genres');
        $this->assertBetween(3, 5, DB::table('sellers')->count(), 'sellers');

        $lowest = Product::where('is_active', true)
            ->with(['offers' => fn ($q) => $q->where('is_active', true)->withCount('availableKeys')])->get()
            ->map(fn ($p) => [
                'price' => $p->offers->where('available_keys_count', '>', 0)->min('price_cents'),
                'retail' => $p->retail_price_cents,
                'offers' => $p->offers->count(),
                'stock' => $p->offers->sum('available_keys_count'),
            ]);

        $this->assertTrue($lowest->contains(fn ($p) => $p['price'] === null), 'an out-of-stock product');
        $this->assertTrue($lowest->contains(fn ($p) => $p['stock'] > 0 && $p['stock'] <= 2), 'a low-stock product');
        $this->assertTrue($lowest->contains(fn ($p) => $p['price'] && $p['price'] <= $p['retail'] * 0.65), 'a deal of 35% or more');
        $this->assertTrue($lowest->contains(fn ($p) => $p['offers'] === 1), 'a single-seller product');
        $this->assertTrue($lowest->contains(fn ($p) => $p['offers'] >= 3), 'a product with several sellers');
        $this->assertTrue(Offer::where('is_active', false)->exists(), 'an inactive offer');
        $this->assertTrue(Product::where('is_active', false)->exists(), 'a delisted product');
        $this->assertTrue(Product::where('title', 'like', '%é%')->exists(), 'an accented title');
        $this->assertGreaterThanOrEqual(10, Order::count(), 'purchase history');
    }

    public function test_demo_data_is_fictional(): void
    {
        $this->assertSame(0, ProductKey::where('code', 'not like', 'DEMO-%')->count());
        $this->assertSame(0, User::where('email', 'not like', '%@example.test')->count());
        $this->assertSame(0, Order::where('payment_provider', '!=', 'simulated')->count());
    }

    public function test_demo_orders_are_internally_consistent(): void
    {
        foreach (OrderItem::with('keys')->get() as $item) {
            $this->assertCount($item->quantity, $item->keys, "Order item {$item->id}: keys ≠ quantity");
            $this->assertSame($item->unit_price_cents * $item->quantity, $item->line_total_cents);
            foreach ($item->keys as $key) {
                $this->assertSame(ProductKey::STATUS_SOLD, $key->status);
                $this->assertSame($item->offer_id, $key->offer_id);
            }
        }
        foreach (Order::with('items')->get() as $order) {
            $this->assertSame($order->items->sum('line_total_cents'), $order->total_cents);
        }
    }

    public function test_seeding_again_duplicates_nothing_and_leaves_sold_keys_and_customer_orders_alone(): void
    {
        // A real customer's purchase, made outside the seeder.
        $customer = User::create(['name' => 'Real Customer', 'email' => 'customer@example.test', 'password' => 'secret-password']);
        $offer = Offer::where('is_active', true)->whereHas('availableKeys')->orderBy('id')->firstOrFail();
        $key = $offer->availableKeys()->orderBy('id')->firstOrFail();
        $order = Order::create([
            'user_id' => $customer->id, 'status' => Order::STATUS_PAID, 'subtotal_cents' => $offer->price_cents,
            'total_cents' => $offer->price_cents, 'payment_reference' => 'SIM-'.Str::ulid(),
            'idempotency_key' => (string) Str::uuid(), 'request_hash' => str_repeat('a', 64), 'paid_at' => now(),
        ]);
        $item = OrderItem::create([
            'order_id' => $order->id, 'offer_id' => $offer->id, 'product_title' => 'x', 'seller_name' => 'y',
            'unit_price_cents' => $offer->price_cents, 'quantity' => 1, 'line_total_cents' => $offer->price_cents,
        ]);
        $key->forceFill(['status' => ProductKey::STATUS_SOLD, 'order_item_id' => $item->id, 'sold_at' => now()])->save();

        $before = $this->snapshot();
        $this->seed(DatabaseSeeder::class);
        $this->seed(DatabaseSeeder::class);

        $this->assertSame($before, $this->snapshot());
        $this->assertSame(ProductKey::STATUS_SOLD, $key->fresh()->status, "The customer's key was reset.");
        $this->assertSame($item->id, $key->fresh()->order_item_id);
    }

    /** Row counts plus the exact sold keys and order rows, as JSON (compared by value, not object identity). */
    private function snapshot(): string
    {
        $counts = [];
        foreach (['platforms', 'regions', 'genres', 'products', 'product_genre', 'sellers', 'offers', 'product_keys', 'users', 'orders', 'order_items', 'home_blocks', 'banners'] as $table) {
            $counts[$table] = DB::table($table)->count();
        }

        return json_encode([
            'counts' => $counts,
            'sold_keys' => DB::table('product_keys')->where('status', 'sold')->orderBy('id')->get(['id', 'order_item_id', 'sold_at']),
            'orders' => DB::table('orders')->orderBy('id')->get(),
            'order_items' => DB::table('order_items')->orderBy('id')->get(),
        ], JSON_PRETTY_PRINT);
    }

    private function assertBetween(int $min, int $max, int $actual, string $what): void
    {
        $this->assertGreaterThanOrEqual($min, $actual, $what);
        $this->assertLessThanOrEqual($max, $actual, $what);
    }
}
