<?php

namespace Tests\Feature\Api;

use App\Models\Offer;
use App\Models\Order;
use App\Models\Product;
use App\Models\ProductKey;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/** Buy now: an express checkout of one seller's offer that leaves the cart untouched (docs/CHECKOUT.md § Buy now). */
class BuyNowTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withHeaders(['Referer' => 'http://localhost/', 'Accept' => 'application/json']);
    }

    private function user(): User
    {
        return User::create(['name' => 'Buyer', 'email' => 'buy-now-'.Str::random(8).'@example.test', 'password' => 'correct-horse-42']);
    }

    /** An in-stock offer that is NOT the cheapest for its product (another seller is cheaper). */
    private function pricierOffer(): Offer
    {
        foreach (Product::where('is_active', true)->get() as $product) {
            $offers = $product->offers()->where('is_active', true)->whereHas('availableKeys', null, '>=', 2)->orderBy('price_cents')->get();
            if ($offers->count() >= 2 && $offers[1]->price_cents > $offers[0]->price_cents) {
                return $offers[1];
            }
        }
        $this->fail('The demo catalog has a product with two sellers at different prices.');
    }

    private function buyNow(User $user, Offer $offer, int $quantity = 1, ?int $expected = null, ?string $key = null)
    {
        $expected ??= $offer->price_cents * $quantity;

        return $this->actingAs($user, 'web')->withHeader('Idempotency-Key', $key ?? (string) Str::uuid())
            ->postJson('/api/checkout', ['source' => 'buy_now', 'items' => [['offer_id' => $offer->id, 'quantity' => $quantity]], 'expected_total_cents' => $expected]);
    }

    private function cart(User $user): array
    {
        return $this->actingAs($user, 'web')->getJson('/api/cart')->assertOk()->json('data.items');
    }

    public function test_buy_now_charges_that_sellers_offer_even_when_another_seller_is_cheaper(): void
    {
        $offer = $this->pricierOffer();
        $user = $this->user();

        $order = $this->buyNow($user, $offer)->assertCreated()->json('data');

        $this->assertSame($offer->price_cents, $order['total_cents']);
        $this->assertSame($offer->price_cents, $order['items'][0]['unit_price_cents']);
        $this->assertSame($offer->seller->name, $order['items'][0]['seller_name']);
        $this->assertSame(1, $order['items'][0]['key_count']);
        $this->assertArrayNotHasKey('keys', $order['items'][0], 'codes only after an explicit reveal');
    }

    public function test_buy_now_leaves_the_cart_untouched_even_with_the_same_offer_in_it(): void
    {
        $offer = $this->pricierOffer();
        $other = Offer::where('is_active', true)->where('id', '!=', $offer->id)->whereHas('availableKeys')->firstOrFail();
        $user = $this->user();
        $this->actingAs($user, 'web')->putJson("/api/cart/items/{$offer->id}", ['quantity' => 2])->assertNoContent();
        $this->actingAs($user, 'web')->putJson("/api/cart/items/{$other->id}", ['quantity' => 1])->assertNoContent();
        $before = $this->cart($user);

        $this->buyNow($user, $offer)->assertCreated();

        $this->assertSame($before, $this->cart($user));
    }

    public function test_a_normal_checkout_still_removes_the_purchased_lines(): void
    {
        $offer = $this->pricierOffer();
        $user = $this->user();
        $this->actingAs($user, 'web')->putJson("/api/cart/items/{$offer->id}", ['quantity' => 1])->assertNoContent();

        $this->actingAs($user, 'web')->withHeader('Idempotency-Key', (string) Str::uuid())
            ->postJson('/api/checkout', ['items' => [['offer_id' => $offer->id, 'quantity' => 1]], 'expected_total_cents' => $offer->price_cents])->assertCreated();

        $this->assertSame([], $this->cart($user));
    }

    public function test_buy_now_accepts_exactly_one_offer_and_a_valid_quantity(): void
    {
        $user = $this->user();
        [$a, $b] = Offer::where('is_active', true)->whereHas('availableKeys')->limit(2)->get()->all();

        $this->actingAs($user, 'web')->withHeader('Idempotency-Key', (string) Str::uuid())
            ->postJson('/api/checkout', ['source' => 'buy_now', 'items' => [['offer_id' => $a->id, 'quantity' => 1], ['offer_id' => $b->id, 'quantity' => 1]], 'expected_total_cents' => 1])
            ->assertUnprocessable()->assertJsonValidationErrors('items');
        $this->buyNow($user, $a, 11)->assertUnprocessable()->assertJsonValidationErrors('items.0.quantity');
        $this->buyNow($user, $a, 0)->assertUnprocessable();
        $this->actingAs($user, 'web')->withHeader('Idempotency-Key', (string) Str::uuid())
            ->postJson('/api/checkout', ['source' => 'express', 'items' => [['offer_id' => $a->id, 'quantity' => 1]], 'expected_total_cents' => $a->price_cents])
            ->assertUnprocessable()->assertJsonValidationErrors('source');
        $this->assertSame(0, Order::where('user_id', $user->id)->count());
    }

    public function test_buy_now_needs_an_account(): void
    {
        $offer = $this->pricierOffer();
        $this->withHeader('Idempotency-Key', (string) Str::uuid())
            ->postJson('/api/checkout', ['source' => 'buy_now', 'items' => [['offer_id' => $offer->id, 'quantity' => 1]], 'expected_total_cents' => $offer->price_cents])
            ->assertUnauthorized();
    }

    public function test_a_changed_price_is_refused_and_nothing_is_charged(): void
    {
        $offer = $this->pricierOffer();
        $user = $this->user();
        $seen = $offer->price_cents;
        $offer->update(['price_cents' => $seen + 500]);

        $this->buyNow($user, $offer, expected: $seen)->assertStatus(409)->assertJsonPath('code', 'price_changed')
            ->assertJsonPath('quote.total_cents', $seen + 500);
        $this->assertSame(0, Order::where('user_id', $user->id)->count());
    }

    public function test_unavailable_or_short_stock_is_refused(): void
    {
        $user = $this->user();
        $offer = $this->pricierOffer();
        $stock = $offer->availableKeys()->count();

        $this->buyNow($user, $offer, quantity: min(10, $stock + 1))->assertStatus(409)->assertJsonPath('code', 'cart_changed');

        Offer::whereKey($offer->id)->update(['is_active' => false]);
        $this->buyNow($user, $offer)->assertStatus(409)->assertJsonPath('quote.lines.0.problem', 'unavailable');
        $this->assertSame(0, Order::where('user_id', $user->id)->count());
    }

    public function test_repeating_the_payment_with_the_same_key_returns_the_same_order(): void
    {
        $offer = $this->pricierOffer();
        $user = $this->user();
        $key = (string) Str::uuid();
        $sold = ProductKey::where('offer_id', $offer->id)->where('status', 'sold')->count();

        $first = $this->buyNow($user, $offer, key: $key)->assertCreated()->json('data.reference');
        $second = $this->buyNow($user, $offer, key: $key)->assertOk()->json('data.reference');

        $this->assertSame($first, $second);
        $this->assertSame(1, Order::where('user_id', $user->id)->count());
        $this->assertSame($sold + 1, ProductKey::where('offer_id', $offer->id)->where('status', 'sold')->count());
        // The same key for a different purchase is refused, never silently reused.
        $other = Offer::where('is_active', true)->where('id', '!=', $offer->id)->whereHas('availableKeys')->firstOrFail();
        $this->buyNow($user, $other, key: $key)->assertUnprocessable()->assertJsonPath('code', 'idempotency_key_reused');
        $this->assertSame(1, DB::table('orders')->where('user_id', $user->id)->count());
    }
}
