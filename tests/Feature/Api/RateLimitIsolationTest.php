<?php

namespace Tests\Feature\Api;

use App\Models\Offer;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * Each rate limit counts only its own endpoint. Laravel's plain `throttle:N,1` keys every limiter by the
 * user (or IP) alone, so without a per-route prefix all of them shared one counter: editing the cart
 * could block checkout, and typing in the search box could block registration.
 */
class RateLimitIsolationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withHeaders(['Referer' => 'http://localhost/', 'Accept' => 'application/json']);
    }

    public function test_many_cart_updates_do_not_block_checkout(): void
    {
        $user = User::create(['name' => 'Cart', 'email' => 'limits-cart@example.test', 'password' => 'cart-pass-1']);
        $offer = Offer::where('is_active', true)->whereHas('product', fn ($q) => $q->where('is_active', true))
            ->has('availableKeys', '>=', 2)->orderBy('id')->firstOrFail();

        for ($i = 0; $i < 25; $i++) { // more than checkout's own limit of 20
            $this->actingAs($user)->putJson("/api/cart/items/{$offer->id}", ['quantity' => $i % 2 + 1])->assertSuccessful();
        }

        $this->actingAs($user)->withHeader('Idempotency-Key', (string) Str::uuid())
            ->postJson('/api/checkout', ['items' => [['offer_id' => $offer->id, 'quantity' => 1]], 'expected_total_cents' => $offer->price_cents])
            ->assertCreated();
    }

    public function test_search_suggestions_do_not_block_registration(): void
    {
        for ($i = 0; $i < 15; $i++) { // more than registration's own limit of 10
            $this->getJson('/api/search/suggest?q=elden')->assertOk();
        }

        $this->postJson('/api/auth/register', ['name' => 'New', 'email' => 'limits-new@example.test', 'password' => 'new-pass-123'])
            ->assertCreated();
    }

    public function test_each_limit_still_applies_to_its_own_endpoint(): void
    {
        for ($i = 0; $i < 10; $i++) {
            $this->postJson('/api/auth/register', ['name' => "User {$i}", 'email' => "limits-{$i}@example.test", 'password' => 'new-pass-123']);
            $this->app['auth']->forgetGuards();
            $this->flushSession();
        }
        $this->postJson('/api/auth/register', ['name' => 'Eleventh', 'email' => 'limits-11@example.test', 'password' => 'new-pass-123'])
            ->assertStatus(429);
    }
}
