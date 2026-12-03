<?php

namespace Tests\Feature\Api;

use App\Models\Offer;
use App\Models\Order;
use App\Models\ProductKey;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/** "Display key": codes only on explicit request, owner only, first reveal recorded once (docs/CHECKOUT.md § Key reveal). */
class OrderKeysTest extends TestCase
{
    use RefreshDatabase;

    private User $buyer;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withHeaders(['Referer' => 'http://localhost/', 'Accept' => 'application/json']);
        $this->buyer = User::create(['name' => 'Buyer', 'email' => 'keys-buyer@example.test', 'password' => 'buyer-pass-1']);
    }

    private function as(User $user): static
    {
        if ($this->app['auth']->guard('web')->id() !== $user->id) {
            $this->app['auth']->forgetGuards();
            $this->flushSession();
        }

        return $this->actingAs($user, 'web');
    }

    /** A paid order with two lines (quantity 2 and 1) for the buyer. Returns [checkout response, order]. */
    private function order(): array
    {
        $offers = Offer::where('is_active', true)->whereHas('product', fn ($q) => $q->where('is_active', true))
            ->has('availableKeys', '>=', 2)->orderBy('id')->limit(2)->get();
        $response = $this->as($this->buyer)->withHeader('Idempotency-Key', (string) Str::uuid())->postJson('/api/checkout', [
            'items' => [['offer_id' => $offers[0]->id, 'quantity' => 2], ['offer_id' => $offers[1]->id, 'quantity' => 1]],
            'expected_total_cents' => $offers[0]->price_cents * 2 + $offers[1]->price_cents,
        ])->assertCreated();

        return [$response, Order::where('reference', $response->json('data.reference'))->firstOrFail()];
    }

    /** Codes of an order line, in the order the API returns them (by key id). */
    private function codes(Order $order, int $line): array
    {
        $item = $order->items()->orderBy('id')->skip($line - 1)->firstOrFail();

        return ProductKey::where('order_item_id', $item->id)->orderBy('id')->pluck('code')->all();
    }

    public function test_no_response_contains_a_key_code_before_an_explicit_reveal(): void
    {
        [$checkout, $order] = $this->order();
        $codes = [...$this->codes($order, 1), ...$this->codes($order, 2)];
        $bodies = [
            $checkout->getContent(),
            $this->as($this->buyer)->getJson("/api/orders/{$order->reference}")->assertOk()->getContent(),
            $this->as($this->buyer)->getJson('/api/orders')->assertOk()->getContent(),
        ];

        foreach ($bodies as $body) {
            foreach ($codes as $code) {
                $this->assertStringNotContainsString($code, $body);
            }
            $this->assertStringNotContainsString('"keys"', $body);
        }
        $this->assertSame([2, 1], array_column($checkout->json('data.items'), 'key_count'));
        $this->assertSame([null, null], array_column($checkout->json('data.items'), 'first_revealed_at'));
        $this->assertSame(0, ProductKey::whereNotNull('revealed_at')->count(), 'buying does not count as displaying');
    }

    public function test_the_owner_displays_one_line_and_its_first_reveal_is_recorded_per_key(): void
    {
        [, $order] = $this->order();
        $this->travelTo(now()->startOfSecond());

        $response = $this->as($this->buyer)->postJson("/api/orders/{$order->reference}/items/1/keys")->assertOk()
            ->assertHeader('Pragma', 'no-cache');
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        $this->assertSame($this->codes($order, 1), $response->json('data.keys'));
        $this->assertSame(now()->toIso8601String(), $response->json('data.first_revealed_at'));

        // Every key of line 1 is marked; line 2 is still undisplayed.
        $line1 = $order->items()->orderBy('id')->first();
        $this->assertSame(2, ProductKey::where('order_item_id', $line1->id)->whereNotNull('revealed_at')->count());
        $this->assertSame(2, ProductKey::whereNotNull('revealed_at')->count());
        $this->as($this->buyer)->getJson("/api/orders/{$order->reference}")
            ->assertJsonPath('data.items.0.first_revealed_at', now()->toIso8601String())
            ->assertJsonPath('data.items.1.first_revealed_at', null);
    }

    public function test_displaying_again_is_unlimited_and_never_changes_the_first_reveal_time(): void
    {
        [, $order] = $this->order();
        $this->travelTo(now()->startOfSecond());
        $first = now()->toIso8601String();
        $this->as($this->buyer)->postJson("/api/orders/{$order->reference}/items/1/keys")->assertOk();

        $this->travel(3)->hours();
        for ($i = 0; $i < 3; $i++) {
            $this->as($this->buyer)->postJson("/api/orders/{$order->reference}/items/1/keys")->assertOk()
                ->assertJsonPath('data.first_revealed_at', $first)
                ->assertJsonPath('data.keys', $this->codes($order, 1));
        }
        $line1 = $order->items()->orderBy('id')->first();
        $this->assertSame([$first], ProductKey::where('order_item_id', $line1->id)->pluck('revealed_at')->map->toIso8601String()->unique()->values()->all());
    }

    public function test_a_key_already_marked_by_a_concurrent_request_is_not_overwritten(): void
    {
        // The reveal only updates keys WHERE revealed_at IS NULL. Simulate another request having just
        // marked one of the two keys: only the other key gets the new time, the marked one keeps its own.
        [, $order] = $this->order();
        $line1 = $order->items()->orderBy('id')->first();
        $marked = ProductKey::where('order_item_id', $line1->id)->orderBy('id')->first();
        $earlier = now()->subMinutes(5)->startOfSecond();
        DB::table('product_keys')->where('id', $marked->id)->update(['revealed_at' => $earlier]);

        $this->as($this->buyer)->postJson("/api/orders/{$order->reference}/items/1/keys")->assertOk()
            ->assertJsonPath('data.first_revealed_at', $earlier->toIso8601String());
        $this->assertTrue($marked->fresh()->revealed_at->equalTo($earlier));
    }

    public function test_only_the_signed_in_owner_can_display_keys(): void
    {
        [, $order] = $this->order();
        $other = User::create(['name' => 'Other', 'email' => 'keys-other@example.test', 'password' => 'other-pass-1']);

        $this->as($other)->postJson("/api/orders/{$order->reference}/items/1/keys")->assertNotFound()->assertJsonMissingPath('data');
        $this->app['auth']->forgetGuards();
        $this->flushSession();
        $this->postJson("/api/orders/{$order->reference}/items/1/keys")->assertUnauthorized();

        $this->as($this->buyer)->postJson("/api/orders/{$order->reference}/items/3/keys")->assertNotFound();
        $this->as($this->buyer)->postJson("/api/orders/{$order->reference}/items/0/keys")->assertNotFound();
        $this->as($this->buyer)->postJson('/api/orders/01NOTAREALREFERENCE00000000/items/1/keys')->assertNotFound();
        $this->as($this->buyer)->getJson("/api/orders/{$order->reference}/items/1/keys")->assertStatus(405);
        $this->assertSame(0, ProductKey::whereNotNull('revealed_at')->count(), 'refused requests record nothing');
    }

    public function test_reveals_are_rate_limited(): void
    {
        [, $order] = $this->order();
        for ($i = 0; $i < 30; $i++) {
            $this->as($this->buyer)->postJson("/api/orders/{$order->reference}/items/1/keys")->assertOk();
        }
        $this->as($this->buyer)->postJson("/api/orders/{$order->reference}/items/1/keys")->assertStatus(429);
    }

    public function test_the_database_refuses_a_reveal_time_on_an_unsold_key(): void
    {
        $available = ProductKey::where('status', 'available')->firstOrFail();

        try {
            DB::transaction(fn () => DB::table('product_keys')->where('id', $available->id)->update(['revealed_at' => now()]));
            $this->fail('An available key must not get a reveal time.');
        } catch (QueryException $e) {
            $this->assertSame('23514', $e->errorInfo[0]); // check_violation
        }
    }
}
