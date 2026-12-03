<?php

namespace Tests\Feature\Api;

use App\Checkout\CheckoutRejected;
use App\Checkout\PaymentGateway;
use App\Models\Offer;
use App\Models\Order;
use App\Models\ProductKey;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Cart quote, checkout and order history against the seeded catalog (docs/CHECKOUT.md).
 * Concurrent checkouts (two database connections) are in CheckoutConcurrencyTest.
 */
class CheckoutTest extends TestCase
{
    use RefreshDatabase;

    private User $buyer;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withHeaders(['Referer' => 'http://localhost/', 'Accept' => 'application/json']);
        $this->buyer = User::create(['name' => 'Buyer', 'email' => 'buyer@example.test', 'password' => 'buyer-pass-1']);
    }

    /** An active offer of an active product with at least $stock available keys. */
    private function offer(int $stock = 2): Offer
    {
        return Offer::where('is_active', true)
            ->whereHas('product', fn ($q) => $q->where('is_active', true))
            ->has('availableKeys', '>=', $stock)
            ->withCount('availableKeys')
            ->orderBy('id')
            ->firstOrFail();
    }

    /** An offer whose stock is exactly one key: extra available keys are deleted (rolled back after the test). */
    private function offerWithOneKey(): Offer
    {
        $offer = $this->offer(1);
        $keep = $offer->availableKeys()->orderBy('id')->value('id');
        $offer->availableKeys()->where('id', '!=', $keep)->delete();

        return $offer->loadCount('availableKeys');
    }

    /**
     * Act as $user with their own session, like a separate browser. Needed when switching users:
     * Sanctum's AuthenticateSession middleware stores the user's password hash in the session and
     * (correctly) rejects a session that belongs to someone else. Guards are reset because tests
     * reuse one application instance.
     */
    private function as(User $user): static
    {
        if ($this->app['auth']->guard('web')->id() !== $user->id) {
            $this->app['auth']->forgetGuards();
            $this->flushSession();
        }

        return $this->actingAs($user, 'web');
    }

    private function checkout(array $items, int $expectedTotal, ?string $key = null, ?User $as = null)
    {
        return $this->as($as ?? $this->buyer)
            ->withHeader('Idempotency-Key', $key ?? (string) Str::uuid())
            ->postJson('/api/checkout', ['items' => $items, 'expected_total_cents' => $expectedTotal]);
    }

    private function counts(): array
    {
        return [Order::count(), DB::table('order_items')->count(), ProductKey::where('status', 'sold')->count()];
    }

    // ---- quote --------------------------------------------------------------------------------

    public function test_quote_uses_current_prices_and_stock(): void
    {
        $offer = $this->offer();

        $this->postJson('/api/cart/quote', ['items' => [['offer_id' => $offer->id, 'quantity' => 2]]])
            ->assertOk()
            ->assertJsonPath('data.total_cents', $offer->price_cents * 2)
            ->assertJsonPath('data.has_problems', false)
            ->assertJsonPath('data.lines.0.unit_price_cents', $offer->price_cents)
            ->assertJsonPath('data.lines.0.stock', $offer->available_keys_count)
            ->assertJsonPath('data.lines.0.problem', null);
    }

    public function test_quote_flags_unavailable_offers_and_reduces_quantities_to_stock(): void
    {
        $inactive = Offer::where('is_active', false)->firstOrFail();
        $lowStock = $this->offerWithOneKey();

        $lines = $this->postJson('/api/cart/quote', ['items' => [
            ['offer_id' => $inactive->id, 'quantity' => 1],
            ['offer_id' => $lowStock->id, 'quantity' => 3],
            ['offer_id' => 999999, 'quantity' => 1],
        ]])->assertOk()->json('data.lines');

        $this->assertSame(['unavailable', 0], [$lines[0]['problem'], $lines[0]['quantity']]);
        $this->assertSame(['quantity_reduced', 1], [$lines[1]['problem'], $lines[1]['quantity']]);
        $this->assertSame(['unavailable', null], [$lines[2]['problem'], $lines[2]['product']]);
    }

    public function test_quote_never_contains_key_codes(): void
    {
        $offer = $this->offer();
        $body = $this->postJson('/api/cart/quote', ['items' => [['offer_id' => $offer->id, 'quantity' => 1]]])->getContent();

        $this->assertStringNotContainsString('DEMO-', $body);
    }

    /** @return array<string, array{array<string, mixed>}> */
    public static function invalidCarts(): array
    {
        return [
            'empty' => [['items' => []]],
            'quantity 0' => [['items' => [['offer_id' => 1, 'quantity' => 0]]]],
            'quantity 11' => [['items' => [['offer_id' => 1, 'quantity' => 11]]]],
            'same offer twice' => [['items' => [['offer_id' => 1, 'quantity' => 1], ['offer_id' => 1, 'quantity' => 1]]]],
            'too many lines' => [['items' => array_map(fn ($i) => ['offer_id' => $i, 'quantity' => 1], range(1, 21))]],
        ];
    }

    #[DataProvider('invalidCarts')]
    public function test_invalid_carts_are_rejected(array $payload): void
    {
        $this->postJson('/api/cart/quote', $payload)->assertStatus(422)->assertJsonPath('code', 'validation_failed');
    }

    // ---- checkout: success ---------------------------------------------------------------------

    public function test_checkout_creates_a_paid_order_and_delivers_keys(): void
    {
        $offer = $this->offer(2);
        $stockBefore = $offer->available_keys_count;

        $response = $this->checkout([['offer_id' => $offer->id, 'quantity' => 2]], $offer->price_cents * 2)
            ->assertCreated()
            ->assertJsonPath('data.status', 'paid')
            ->assertJsonPath('data.total_cents', $offer->price_cents * 2)
            ->assertJsonPath('data.items.0.quantity', 2)
            ->assertJsonPath('data.items.0.key_count', 2)
            ->assertJsonMissingPath('data.items.0.keys'); // codes only after an explicit reveal

        $order = Order::where('reference', $response->json('data.reference'))->firstOrFail();
        $this->assertSame($this->buyer->id, $order->user_id);
        $this->assertStringStartsWith('SIM-', $order->payment_reference);

        // The delivered codes (displayed on request) are exactly the keys now sold for this order, and stock went down by 2.
        $sold = ProductKey::where('order_item_id', $order->items()->first()->id)->pluck('code')->sort()->values()->all();
        $revealed = $this->as($this->buyer)->postJson("/api/orders/{$order->reference}/items/1/keys")->assertOk()->json('data.keys');
        $this->assertEqualsCanonicalizing($sold, $revealed);
        $this->assertSame(2, ProductKey::whereIn('code', $sold)->where('status', 'sold')->whereNotNull('sold_at')->count());
        $this->assertSame($stockBefore - 2, $offer->availableKeys()->count());
    }

    public function test_order_items_include_artwork_platform_and_region_for_the_confirmation(): void
    {
        $offer = $this->offer(2);
        $product = $offer->product()->with('platform', 'region')->first();

        $reference = $this->checkout([['offer_id' => $offer->id, 'quantity' => 1]], $offer->price_cents)
            ->assertCreated()
            ->assertJsonPath('data.items.0.cover_image_url', $product->cover_image_url)
            ->assertJsonPath('data.items.0.platform', ['name' => $product->platform->name, 'slug' => $product->platform->slug])
            ->assertJsonPath('data.items.0.region', $product->region->name)
            ->assertJsonPath('data.items.0.line', 1)
            ->assertJsonPath('data.items.0.activation.steps', config("activation.{$product->platform->slug}.steps"))
            ->json('data.reference');

        // The same fields on the order detail and in the order list, without a query per item.
        $this->as($this->buyer)->getJson("/api/orders/{$reference}")->assertOk()
            ->assertJsonPath('data.items.0.platform.name', $product->platform->name)
            ->assertJsonPath('data.items.0.key_count', 1)
            ->assertJsonMissingPath('data.items.0.keys');
        $this->as($this->buyer)->getJson('/api/orders')->assertOk()
            ->assertJsonPath('data.0.items.0.region', $product->region->name)
            ->assertJsonMissingPath('data.0.items.0.keys');
    }

    public function test_checkout_requires_sign_in_and_an_idempotency_key(): void
    {
        $offer = $this->offer();
        $payload = ['items' => [['offer_id' => $offer->id, 'quantity' => 1]], 'expected_total_cents' => $offer->price_cents];

        $this->postJson('/api/checkout', $payload)->assertUnauthorized();
        $this->as($this->buyer)->postJson('/api/checkout', $payload)
            ->assertStatus(422)->assertJsonPath('code', 'idempotency_key_missing');
        $this->assertSame(0, Order::where('user_id', $this->buyer->id)->count());
    }

    // ---- checkout: the three guarantees ---------------------------------------------------------

    public function test_an_outdated_price_is_never_charged(): void
    {
        $offer = $this->offer();
        $before = $this->counts();

        // The buyer saw the old price; the seller has since raised it.
        $oldPrice = $offer->price_cents;
        $offer->update(['price_cents' => $oldPrice + 500]);

        $this->checkout([['offer_id' => $offer->id, 'quantity' => 1]], $oldPrice)
            ->assertStatus(409)
            ->assertJsonPath('code', 'price_changed')
            ->assertJsonPath('quote.total_cents', $oldPrice + 500); // the fresh total to show the buyer

        $this->assertSame($before, $this->counts(), 'Nothing may be created or sold.');
    }

    public function test_a_lower_price_is_not_silently_charged_either(): void
    {
        $offer = $this->offer();
        $offer->update(['price_cents' => $offer->price_cents - 100]);

        $this->checkout([['offer_id' => $offer->id, 'quantity' => 1]], $offer->price_cents + 100)
            ->assertStatus(409)->assertJsonPath('code', 'price_changed');
    }

    public function test_more_than_the_stock_cannot_be_bought(): void
    {
        $offer = $this->offerWithOneKey();
        $before = $this->counts();

        $this->checkout([['offer_id' => $offer->id, 'quantity' => 2]], $offer->price_cents * 2)
            ->assertStatus(409)
            ->assertJsonPath('code', 'cart_changed')
            ->assertJsonPath('quote.lines.0.quantity', 1);

        $this->assertSame($before, $this->counts());
    }

    public function test_the_same_keys_are_never_sold_twice(): void
    {
        $offer = $this->offerWithOneKey();
        $other = User::create(['name' => 'Other', 'email' => 'other@example.test', 'password' => 'other-pass-1']);

        $this->checkout([['offer_id' => $offer->id, 'quantity' => 1]], $offer->price_cents)->assertCreated();
        $this->checkout([['offer_id' => $offer->id, 'quantity' => 1]], $offer->price_cents, as: $other)
            ->assertStatus(409)->assertJsonPath('code', 'cart_changed');

        $this->assertSame(0, $offer->availableKeys()->count());
        $this->assertSame(1, Order::whereIn('user_id', [$this->buyer->id, $other->id])->count());
    }

    public function test_clicking_pay_twice_creates_one_order(): void
    {
        $offer = $this->offer();
        $items = [['offer_id' => $offer->id, 'quantity' => 1]];
        $key = (string) Str::uuid();

        $first = $this->checkout($items, $offer->price_cents, $key)->assertCreated();
        $before = $this->counts();
        $second = $this->checkout($items, $offer->price_cents, $key)->assertOk(); // 200: already done

        $this->assertSame($first->json('data.reference'), $second->json('data.reference'));
        $this->assertSame($first->json('data.items'), $second->json('data.items'), 'The repeat returns the same order lines (no codes).');
        $this->assertSame($before, $this->counts(), 'The repeat must not sell more keys or create another order.');
    }

    public function test_an_idempotency_key_cannot_be_reused_for_a_different_cart(): void
    {
        $offer = $this->offer(2);
        $key = (string) Str::uuid();
        $this->checkout([['offer_id' => $offer->id, 'quantity' => 1]], $offer->price_cents, $key)->assertCreated();

        $this->checkout([['offer_id' => $offer->id, 'quantity' => 2]], $offer->price_cents * 2, $key)
            ->assertStatus(422)->assertJsonPath('code', 'idempotency_key_reused');
    }

    public function test_a_declined_payment_saves_nothing(): void
    {
        $this->app->bind(PaymentGateway::class, fn () => new class implements PaymentGateway
        {
            public function charge(int $amountCents, string $currency, string $description): string
            {
                throw new CheckoutRejected('payment_declined', 'The payment was declined.', 402);
            }
        });
        $offer = $this->offer();
        $before = $this->counts();

        $this->checkout([['offer_id' => $offer->id, 'quantity' => 1]], $offer->price_cents)
            ->assertStatus(402)->assertJsonPath('code', 'payment_declined');

        $this->assertSame($before, $this->counts(), 'A declined payment must roll back the reserved keys.');
    }

    public function test_unavailable_offers_cannot_be_bought(): void
    {
        $inactive = Offer::where('is_active', false)->firstOrFail();

        $this->checkout([['offer_id' => $inactive->id, 'quantity' => 1]], $inactive->price_cents)
            ->assertStatus(409)->assertJsonPath('code', 'cart_changed');
    }

    // ---- order history --------------------------------------------------------------------------

    public function test_order_history_shows_only_your_own_orders_and_keys_only_on_request(): void
    {
        $offer = $this->offer(2);
        $reference = $this->checkout([['offer_id' => $offer->id, 'quantity' => 1]], $offer->price_cents)->json('data.reference');

        $list = $this->as($this->buyer)->getJson('/api/orders')->assertOk();
        $this->assertSame([$reference], $list->json('data.*.reference'));
        $this->assertArrayNotHasKey('keys', $list->json('data.0.items.0'), 'Lists never include key codes.');

        $this->as($this->buyer)->getJson("/api/orders/{$reference}")
            ->assertOk()->assertJsonPath('data.items.0.key_count', 1)->assertJsonMissingPath('data.items.0.keys');
        $this->as($this->buyer)->postJson("/api/orders/{$reference}/items/1/keys")->assertOk()->assertJsonCount(1, 'data.keys');

        // Someone else: 404 (not 403, so references can't be probed). A guest: 401.
        $other = User::create(['name' => 'Other', 'email' => 'other@example.test', 'password' => 'other-pass-1']);
        $this->as($other)->getJson("/api/orders/{$reference}")->assertNotFound();
        $this->as($other)->getJson('/api/orders')->assertOk()->assertJsonCount(0, 'data');
        $this->app['auth']->forgetGuards();
        $this->flushSession();
        $this->getJson("/api/orders/{$reference}")->assertUnauthorized();
    }
}
