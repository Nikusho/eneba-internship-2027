<?php

namespace Tests\Feature\Database;

use App\Models\Genre;
use App\Models\Offer;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Platform;
use App\Models\Product;
use App\Models\ProductKey;
use App\Models\Region;
use App\Models\Seller;
use App\Models\User;
use Closure;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * The inventory and money rules that PostgreSQL itself enforces (see docs/ARCHITECTURE.md §2).
 * Runs on the Neon test branch only (TestDatabaseGuard).
 */
class InventoryConsistencyTest extends TestCase
{
    use RefreshDatabase;

    private const UNIQUE_VIOLATION = '23505';

    private const CHECK_VIOLATION = '23514';

    private const FOREIGN_KEY_VIOLATION = '23503';

    private const RESTRICT_VIOLATION = '23001'; // ON DELETE RESTRICT (NO ACTION would be 23503)

    // ---- keys: available vs sold --------------------------------------------------------------

    public function test_a_new_key_is_available_and_counts_as_stock(): void
    {
        $offer = $this->offer();
        $this->keys($offer, 3);

        $this->assertSame(ProductKey::STATUS_AVAILABLE, $offer->keys()->first()->status);
        $this->assertSame(3, Offer::withCount('availableKeys')->find($offer->id)->available_keys_count);
    }

    public function test_selling_a_key_for_the_matching_order_item_works_and_reduces_stock(): void
    {
        $offer = $this->offer();
        [$key] = $this->keys($offer, 2);
        $item = $this->orderItem($offer);

        $this->sell($key, $item);

        $this->assertSame(ProductKey::STATUS_SOLD, $key->fresh()->status);
        $this->assertSame(1, Offer::withCount('availableKeys')->find($offer->id)->available_keys_count);
        $this->assertTrue($item->keys()->whereKey($key->id)->exists());
    }

    public function test_a_sold_key_must_record_its_order_item_and_sale_time(): void
    {
        [$key] = $this->keys($this->offer(), 1);

        $this->assertViolates(self::CHECK_VIOLATION, fn () => $key->forceFill(['status' => ProductKey::STATUS_SOLD])->save());
    }

    public function test_an_available_key_cannot_be_linked_to_an_order(): void
    {
        $offer = $this->offer();
        [$key] = $this->keys($offer, 1);
        $item = $this->orderItem($offer);

        $this->assertViolates(self::CHECK_VIOLATION, fn () => $key->forceFill(['order_item_id' => $item->id, 'sold_at' => now()])->save());
    }

    public function test_a_key_cannot_have_an_unknown_status(): void
    {
        [$key] = $this->keys($this->offer(), 1);

        $this->assertViolates(self::CHECK_VIOLATION, fn () => $key->forceFill(['status' => 'reserved'])->save());
    }

    public function test_a_key_cannot_be_delivered_for_an_order_item_of_a_different_offer(): void
    {
        $offerA = $this->offer();
        $offerB = $this->offer();
        [$keyFromA] = $this->keys($offerA, 1);
        $itemForB = $this->orderItem($offerB);

        // Composite FK (order_item_id, offer_id) → order_items (id, offer_id).
        $this->assertViolates(self::FOREIGN_KEY_VIOLATION, fn () => $this->sell($keyFromA, $itemForB));
    }

    public function test_key_codes_are_unique_across_all_offers(): void
    {
        $code = 'DEMO-'.Str::upper(Str::random(12));
        ProductKey::create(['offer_id' => $this->offer()->id, 'code' => $code]);

        $this->assertViolates(self::UNIQUE_VIOLATION, fn () => ProductKey::create(['offer_id' => $this->offer()->id, 'code' => $code]));
    }

    public function test_key_codes_are_hidden_from_json(): void
    {
        [$key] = $this->keys($this->offer(), 1);

        $this->assertArrayNotHasKey('code', $key->toArray());
    }

    // ---- deletes that would lose inventory or history -----------------------------------------

    public function test_an_order_with_delivered_keys_cannot_be_deleted(): void
    {
        $offer = $this->offer();
        [$key] = $this->keys($offer, 1);
        $item = $this->orderItem($offer);
        $this->sell($key, $item);

        // Deleting the order cascades to its items, which the delivered key's foreign key restricts.
        $this->assertViolates(self::RESTRICT_VIOLATION, fn () => $item->order->delete());
    }

    public function test_an_offer_with_keys_cannot_be_deleted(): void
    {
        $offer = $this->offer();
        $this->keys($offer, 1);

        $this->assertViolates(self::RESTRICT_VIOLATION, fn () => $offer->delete());
    }

    // ---- money and uniqueness -----------------------------------------------------------------

    public function test_offer_prices_must_be_positive(): void
    {
        $offer = $this->offer();

        $this->assertViolates(self::CHECK_VIOLATION, fn () => $offer->update(['price_cents' => 0]));
    }

    public function test_a_seller_can_have_only_one_offer_per_product(): void
    {
        $offer = $this->offer();

        $this->assertViolates(self::UNIQUE_VIOLATION, fn () => Offer::create([
            'product_id' => $offer->product_id, 'seller_id' => $offer->seller_id, 'price_cents' => 999,
        ]));
    }

    public function test_an_order_line_total_must_equal_price_times_quantity(): void
    {
        $offer = $this->offer(priceCents: 750);

        // 2 × 750 = 1500, so 1499 is wrong by one cent.
        $this->assertViolates(self::CHECK_VIOLATION, fn () => $this->orderItem($offer, quantity: 2, lineTotal: 1499));
        // The correct total is accepted.
        $this->assertNotNull($this->orderItem($offer, quantity: 2, lineTotal: 1500)->id);
    }

    public function test_an_order_line_quantity_must_be_positive(): void
    {
        $this->assertViolates(self::CHECK_VIOLATION, fn () => $this->orderItem($this->offer(), quantity: 0, lineTotal: 0));
    }

    public function test_the_same_idempotency_key_cannot_create_two_orders_for_one_user(): void
    {
        $user = $this->user();
        $key = (string) Str::uuid();
        $this->order($user, $key);

        $this->assertViolates(self::UNIQUE_VIOLATION, fn () => $this->order($user, $key));
        // A different user may (coincidentally) use the same key.
        $this->assertNotNull($this->order($this->user(), $key)->id);
    }

    // ---- search column ------------------------------------------------------------------------

    public function test_search_text_is_normalised_on_save_and_fuzzy_search_finds_typos(): void
    {
        $product = $this->product('Pokémon: Scarlet (Switch)');
        $this->product('Elden Ring (PC) Steam Key');

        $this->assertSame('pokemon scarlet switch', $product->fresh()->search_text);

        $hits = Product::query()
            ->whereRaw('? <% search_text', ['pokemn scarlet'])
            ->orderByRaw('word_similarity(?, search_text) desc', ['pokemn scarlet'])
            ->pluck('title');
        $this->assertContains('Pokémon: Scarlet (Switch)', $hits);
        $this->assertNotContains('Elden Ring (PC) Steam Key', $hits);
    }

    // ---- helpers ------------------------------------------------------------------------------

    /** Runs $statement in a savepoint and asserts PostgreSQL rejects it with the given SQLSTATE. */
    private function assertViolates(string $sqlState, Closure $statement): void
    {
        try {
            DB::transaction($statement); // nested inside RefreshDatabase's transaction: a savepoint
        } catch (QueryException $e) {
            $this->assertSame($sqlState, $e->errorInfo[0] ?? $e->getCode(), 'Rejected, but with an unexpected error: '.$e->getMessage());

            return;
        }

        $this->fail("Expected PostgreSQL to reject the statement with SQLSTATE {$sqlState}, but it succeeded.");
    }

    private function product(string $title = 'Test Game (PC) Steam Key'): Product
    {
        $n = Str::lower(Str::random(8));
        $platform = Platform::firstOrCreate(['slug' => 'steam'], ['name' => 'Steam']);
        $region = Region::firstOrCreate(['slug' => 'global'], ['name' => 'Global', 'code' => 'GLOBAL']);
        $product = Product::create([
            'slug' => Str::slug($title).'-'.$n, 'title' => $title, 'description' => 'Test product.',
            'platform_id' => $platform->id, 'region_id' => $region->id, 'retail_price_cents' => 5999,
        ]);
        $product->genres()->attach(Genre::firstOrCreate(['slug' => 'rpg'], ['name' => 'RPG']));

        return $product;
    }

    private function offer(int $priceCents = 750): Offer
    {
        $n = Str::lower(Str::random(8));
        $seller = Seller::create(['name' => "Seller {$n}", 'slug' => "seller-{$n}", 'rating' => 4.5]);

        return Offer::create(['product_id' => $this->product()->id, 'seller_id' => $seller->id, 'price_cents' => $priceCents]);
    }

    /** @return list<ProductKey> */
    private function keys(Offer $offer, int $count): array
    {
        return array_map(
            fn () => ProductKey::create(['offer_id' => $offer->id, 'code' => 'DEMO-'.Str::upper(Str::random(12))]),
            range(1, $count),
        );
    }

    private function user(): User
    {
        $n = Str::lower(Str::random(8));

        return User::create(['name' => "Buyer {$n}", 'email' => "buyer-{$n}@example.test", 'password' => 'password']);
    }

    private function order(?User $user = null, ?string $idempotencyKey = null): Order
    {
        return Order::create([
            'user_id' => ($user ?? $this->user())->id, 'status' => Order::STATUS_PAID,
            'subtotal_cents' => 750, 'total_cents' => 750,
            'payment_reference' => 'SIM-'.Str::ulid(), 'idempotency_key' => $idempotencyKey ?? (string) Str::uuid(),
            'request_hash' => hash('sha256', Str::random()), 'paid_at' => now(),
        ]);
    }

    private function orderItem(Offer $offer, int $quantity = 1, ?int $lineTotal = null): OrderItem
    {
        return OrderItem::create([
            'order_id' => $this->order()->id, 'offer_id' => $offer->id,
            'product_title' => 'Test Game', 'seller_name' => 'Test Seller',
            'unit_price_cents' => $offer->price_cents, 'quantity' => $quantity,
            'line_total_cents' => $lineTotal ?? $offer->price_cents * $quantity,
        ]);
    }

    private function sell(ProductKey $key, OrderItem $item): void
    {
        $key->forceFill(['status' => ProductKey::STATUS_SOLD, 'order_item_id' => $item->id, 'sold_at' => now()])->save();
    }
}
