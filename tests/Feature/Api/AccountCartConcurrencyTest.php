<?php

namespace Tests\Feature\Api;

use App\Http\Controllers\Api\AccountCartController;
use App\Models\Offer;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * The account cart's line limit with two real database sessions. Not wrapped in a rolled-back
 * transaction: the second session must see committed data. Cleans up after itself.
 */
class AccountCartConcurrencyTest extends TestCase
{
    private User $user;

    /** @var list<int> */
    private array $offers;

    protected function setUp(): void
    {
        parent::setUp();
        config(['database.connections.second' => config('database.connections.'.config('database.default'))]);
        $this->withHeaders(['Referer' => 'http://localhost/', 'Accept' => 'application/json']);

        $this->user = User::create(['name' => 'Cart Race', 'email' => 'cart-race-'.Str::lower(Str::random(8)).'@example.test', 'password' => 'correct-horse-42']);
        $this->offers = Offer::where('is_active', true)->whereHas('product', fn ($q) => $q->where('is_active', true))
            ->orderBy('id')->limit(AccountCartController::MAX_LINES + 1)->pluck('id')->all();
        // One line short of the limit.
        DB::table('cart_items')->insert(array_map(
            fn ($id) => ['user_id' => $this->user->id, 'offer_id' => $id, 'quantity' => 1],
            array_slice($this->offers, 0, AccountCartController::MAX_LINES - 1),
        ));
    }

    protected function tearDown(): void
    {
        DB::connection('second')->rollBack(0);
        DB::table('cart_items')->where('user_id', $this->user->id)->delete();
        DB::table('users')->where('id', $this->user->id)->delete();
        DB::disconnect('second');

        parent::tearDown();
    }

    public function test_simultaneous_adds_cannot_go_past_the_line_limit(): void
    {
        // Session B: another request for this user is adding the 20th line and hasn't committed.
        $second = DB::connection('second');
        $second->beginTransaction();
        $second->table('users')->where('id', $this->user->id)->lockForUpdate()->first();
        $second->table('cart_items')->insert(['user_id' => $this->user->id, 'offer_id' => $this->offers[19], 'quantity' => 1]);

        // Session A: an add at the same moment must wait for B, not count 19 as well.
        DB::statement("SET lock_timeout = '3s'");
        $this->withoutExceptionHandling();
        try {
            $this->actingAs($this->user, 'web')->putJson("/api/cart/items/{$this->offers[20]}", ['quantity' => 1]);
            $this->fail('A concurrent add must wait for the other one.');
        } catch (QueryException $e) {
            $this->assertSame('55P03', $e->getCode(), 'lock_not_available: it waited for the user lock');
        }
        DB::statement('RESET lock_timeout');

        $second->commit();
        $this->withExceptionHandling();
        $this->actingAs($this->user, 'web')->putJson("/api/cart/items/{$this->offers[20]}", ['quantity' => 1])
            ->assertUnprocessable()->assertJsonPath('code', 'cart_full');
        $this->assertSame(AccountCartController::MAX_LINES, DB::table('cart_items')->where('user_id', $this->user->id)->count());
    }
}
