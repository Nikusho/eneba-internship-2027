<?php

namespace Tests\Feature\Api;

use App\Http\Controllers\Api\AccountCartController;
use App\Models\Offer;
use App\Models\Product;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * The signed-in user's cart (docs/CHECKOUT.md). Requests carry a same-site Referer so Sanctum
 * uses the session, like the SPA. (Laravel skips CSRF checks in tests; CSRF is checked in the browser.)
 */
class AccountCartTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withHeaders(['Referer' => 'http://localhost/', 'Accept' => 'application/json']);
    }

    private function user(string $name = 'Ana'): User
    {
        return User::create(['name' => $name, 'email' => strtolower($name).'-cart-'.Str::random(6).'@example.test', 'password' => 'correct-horse-42']);
    }

    /** Switching users resets guards and session (the app rejects another user's session). */
    private function as(User $user): static
    {
        if ($this->app['auth']->guard('web')->id() !== $user->id) {
            $this->app['auth']->forgetGuards();
            $this->flushSession();
        }

        return $this->actingAs($user, 'web');
    }

    /** @return list<int> ids of active, in-stock offers of active products */
    private function offers(int $count): array
    {
        return Offer::where('is_active', true)->whereHas('product', fn ($q) => $q->where('is_active', true))
            ->whereHas('availableKeys')->orderBy('id')->limit($count)->pluck('id')->all();
    }

    private function cart(User $user): array
    {
        return $this->as($user)->getJson('/api/cart')->assertOk()->json('data.items');
    }

    public function test_guests_cannot_use_the_account_cart(): void
    {
        $this->getJson('/api/cart')->assertUnauthorized();
        $this->putJson('/api/cart/items/1', ['quantity' => 1])->assertUnauthorized();
        $this->deleteJson('/api/cart/items/1')->assertUnauthorized();
        $this->postJson('/api/cart/merge', ['items' => []])->assertUnauthorized();
        // The guest quote keeps working.
        $this->postJson('/api/cart/quote', ['items' => [['offer_id' => $this->offers(1)[0], 'quantity' => 1]]])->assertOk();
    }

    public function test_set_quantities_and_remove_lines_idempotently(): void
    {
        $user = $this->user();
        [$a, $b] = $this->offers(2);

        $this->as($user)->putJson("/api/cart/items/{$a}", ['quantity' => 2])->assertNoContent();
        $this->as($user)->putJson("/api/cart/items/{$a}", ['quantity' => 2])->assertNoContent();
        $this->as($user)->putJson("/api/cart/items/{$b}", ['quantity' => 1])->assertNoContent();
        $this->assertSame([['offer_id' => $a, 'quantity' => 2], ['offer_id' => $b, 'quantity' => 1]], $this->cart($user));

        $this->as($user)->putJson("/api/cart/items/{$a}", ['quantity' => 5])->assertNoContent();
        $this->as($user)->deleteJson("/api/cart/items/{$b}")->assertNoContent();
        $this->as($user)->deleteJson("/api/cart/items/{$b}")->assertNoContent();
        $this->assertSame([['offer_id' => $a, 'quantity' => 5]], $this->cart($user));
    }

    public function test_quantities_must_be_1_to_10_in_the_api_and_the_database(): void
    {
        $user = $this->user();
        $offer = $this->offers(1)[0];
        foreach ([0, 11, -1, 'two', null] as $bad) {
            $this->as($user)->putJson("/api/cart/items/{$offer}", ['quantity' => $bad])->assertUnprocessable();
        }
        $this->assertSame([], $this->cart($user));

        $this->expectException(QueryException::class);
        DB::table('cart_items')->insert(['user_id' => $user->id, 'offer_id' => $offer, 'quantity' => 11]);
    }

    public function test_unknown_and_unavailable_offers_cannot_be_added_but_existing_lines_can_be_changed(): void
    {
        $user = $this->user();
        $this->as($user)->putJson('/api/cart/items/999999', ['quantity' => 1])->assertNotFound();
        $inactive = Offer::where('is_active', false)->value('id');
        $this->as($user)->putJson("/api/cart/items/{$inactive}", ['quantity' => 1])->assertNotFound();

        // A line whose offer stops being sold stays (the quote flags it) and can still be changed.
        $offer = $this->offers(1)[0];
        $this->as($user)->putJson("/api/cart/items/{$offer}", ['quantity' => 1])->assertNoContent();
        Offer::whereKey($offer)->update(['is_active' => false]);
        $this->as($user)->putJson("/api/cart/items/{$offer}", ['quantity' => 3])->assertNoContent();
        $this->as($user)->postJson('/api/cart/quote', ['items' => $this->cart($user)])->assertOk()->assertJsonPath('data.lines.0.problem', 'unavailable');
    }

    public function test_the_cart_stores_no_prices(): void
    {
        $this->assertEqualsCanonicalizing(['id', 'user_id', 'offer_id', 'quantity', 'created_at', 'updated_at'], \Schema::getColumnListing('cart_items'));
    }

    public function test_accounts_have_separate_carts(): void
    {
        [$ana, $ben] = [$this->user('Ana'), $this->user('Ben')];
        [$a, $b] = $this->offers(2);
        $this->as($ana)->putJson("/api/cart/items/{$a}", ['quantity' => 2])->assertNoContent();
        $this->as($ben)->putJson("/api/cart/items/{$b}", ['quantity' => 1])->assertNoContent();
        $this->as($ben)->deleteJson("/api/cart/items/{$a}")->assertNoContent(); // only Ben's (absent) line

        $this->assertSame([['offer_id' => $a, 'quantity' => 2]], $this->cart($ana));
        $this->assertSame([['offer_id' => $b, 'quantity' => 1]], $this->cart($ben));
    }

    public function test_the_line_limit_is_enforced(): void
    {
        $user = $this->user();
        $offers = $this->offers(AccountCartController::MAX_LINES + 1);
        $this->assertCount(AccountCartController::MAX_LINES + 1, $offers, 'enough demo offers');
        DB::table('cart_items')->insert(array_map(fn ($id) => ['user_id' => $user->id, 'offer_id' => $id, 'quantity' => 1], array_slice($offers, 0, AccountCartController::MAX_LINES)));

        $this->as($user)->putJson('/api/cart/items/'.end($offers), ['quantity' => 1])
            ->assertUnprocessable()->assertJsonPath('code', 'cart_full')->assertJsonPath('limit', AccountCartController::MAX_LINES);
        // Changing a line that is already there still works when full.
        $this->as($user)->putJson("/api/cart/items/{$offers[0]}", ['quantity' => 4])->assertNoContent();
        $this->assertCount(AccountCartController::MAX_LINES, $this->cart($user));
    }

    public function test_merge_keeps_the_higher_quantity_and_is_idempotent(): void
    {
        $user = $this->user();
        [$a, $b, $c] = $this->offers(3);
        $this->as($user)->putJson("/api/cart/items/{$a}", ['quantity' => 3])->assertNoContent();
        $this->as($user)->putJson("/api/cart/items/{$b}", ['quantity' => 1])->assertNoContent();

        $guest = [['offer_id' => $a, 'quantity' => 1], ['offer_id' => $b, 'quantity' => 4], ['offer_id' => $c, 'quantity' => 2]];
        $expected = [['offer_id' => $a, 'quantity' => 3], ['offer_id' => $b, 'quantity' => 4], ['offer_id' => $c, 'quantity' => 2]];

        for ($i = 0; $i < 2; $i++) { // the same merge twice (retry): same result
            $this->as($user)->postJson('/api/cart/merge', ['items' => $guest])->assertOk()
                ->assertJsonPath('data.items', $expected)
                ->assertJsonPath('data.not_added', [])->assertJsonPath('data.reduced', [])->assertJsonPath('data.unavailable', []);
        }
        $this->assertSame($expected, $this->cart($user));
    }

    public function test_merge_reports_what_could_not_be_added(): void
    {
        $user = $this->user();
        $offers = $this->offers(AccountCartController::MAX_LINES + 2);
        // The account already has 19 lines.
        DB::table('cart_items')->insert(array_map(fn ($id) => ['user_id' => $user->id, 'offer_id' => $id, 'quantity' => 1], array_slice($offers, 0, 19)));
        $inactive = Offer::where('is_active', false)->value('id');
        [$first, $second] = array_slice($offers, 19, 2);

        $response = $this->as($user)->postJson('/api/cart/merge', ['items' => [
            ['offer_id' => $offers[0], 'quantity' => 15], // already there: higher, capped at 10
            ['offer_id' => $inactive, 'quantity' => 1],    // not on sale
            ['offer_id' => 999999, 'quantity' => 1],       // doesn't exist
            ['offer_id' => $first, 'quantity' => 1],       // fills line 20
            ['offer_id' => $second, 'quantity' => 1],      // no room
        ]])->assertOk();

        $response->assertJsonPath('data.reduced', [$offers[0]])
            ->assertJsonPath('data.unavailable', [$inactive, 999999])
            ->assertJsonPath('data.not_added', [$second]);
        $items = collect($response->json('data.items'));
        $this->assertCount(AccountCartController::MAX_LINES, $items);
        $this->assertSame(10, $items->firstWhere('offer_id', $offers[0])['quantity']);
        $this->assertNotNull($items->firstWhere('offer_id', $first));
    }

    public function test_merge_validates_its_input(): void
    {
        $user = $this->user();
        $this->as($user)->postJson('/api/cart/merge', [])->assertUnprocessable();
        $this->as($user)->postJson('/api/cart/merge', ['items' => [['offer_id' => 'x', 'quantity' => 1]]])->assertUnprocessable();
        $this->as($user)->postJson('/api/cart/merge', ['items' => [['offer_id' => 1, 'quantity' => 0]]])->assertUnprocessable();
        $this->as($user)->postJson('/api/cart/merge', ['items' => array_map(fn ($i) => ['offer_id' => $i, 'quantity' => 1], range(1, 21))])->assertUnprocessable();
        $this->as($user)->postJson('/api/cart/merge', ['items' => []])->assertOk()->assertJsonPath('data.items', []);
    }

    public function test_checkout_removes_the_purchased_lines_and_a_replay_does_not(): void
    {
        $user = $this->user();
        [$a, $b] = $this->offers(2);
        $this->as($user)->putJson("/api/cart/items/{$a}", ['quantity' => 1])->assertNoContent();
        $this->as($user)->putJson("/api/cart/items/{$b}", ['quantity' => 1])->assertNoContent();

        $items = [['offer_id' => $a, 'quantity' => 1]];
        $total = $this->as($user)->postJson('/api/cart/quote', ['items' => $items])->json('data.total_cents');
        $key = (string) Str::uuid();
        $this->as($user)->withHeader('Idempotency-Key', $key)->postJson('/api/checkout', ['items' => $items, 'expected_total_cents' => $total])->assertCreated();
        $this->assertSame([['offer_id' => $b, 'quantity' => 1]], $this->cart($user));

        // The user adds A again; replaying the same checkout returns the order and leaves the cart alone.
        $this->as($user)->putJson("/api/cart/items/{$a}", ['quantity' => 1])->assertNoContent();
        $this->as($user)->withHeader('Idempotency-Key', $key)->postJson('/api/checkout', ['items' => $items, 'expected_total_cents' => $total])->assertOk();
        $this->assertCount(2, $this->cart($user));
    }

    public function test_a_failed_checkout_keeps_the_cart(): void
    {
        $user = $this->user();
        $offer = $this->offers(1)[0];
        $this->as($user)->putJson("/api/cart/items/{$offer}", ['quantity' => 1])->assertNoContent();

        $this->as($user)->withHeader('Idempotency-Key', (string) Str::uuid())
            ->postJson('/api/checkout', ['items' => [['offer_id' => $offer, 'quantity' => 1]], 'expected_total_cents' => 1])
            ->assertStatus(409)->assertJsonPath('code', 'price_changed');
        $this->assertSame([['offer_id' => $offer, 'quantity' => 1]], $this->cart($user));
    }

    public function test_deleting_a_user_deletes_their_cart(): void
    {
        $user = $this->user();
        $this->as($user)->putJson('/api/cart/items/'.$this->offers(1)[0], ['quantity' => 1])->assertNoContent();
        $user->delete();
        $this->assertSame(0, DB::table('cart_items')->where('user_id', $user->id)->count());
    }

    public function test_demo_catalog_has_enough_offers_for_these_tests(): void
    {
        $this->assertGreaterThan(AccountCartController::MAX_LINES + 2, count($this->offers(100)));
        $this->assertTrue(Product::where('is_active', false)->exists());
    }
}
