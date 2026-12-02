<?php

namespace Tests\Feature\Api;

use App\Http\Controllers\Api\WishlistController;
use App\Models\Product;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * The wishlist limit with two real database sessions (docs/WISHLIST.md). Not wrapped in a
 * rolled-back transaction: the second session must see committed data. Cleans up after itself.
 */
class WishlistConcurrencyTest extends TestCase
{
    private User $user;

    /** @var list<int> */
    private array $productIds = [];

    protected function setUp(): void
    {
        parent::setUp();
        config(['database.connections.second' => config('database.connections.'.config('database.default'))]);
        $this->withHeaders(['Referer' => 'http://localhost/', 'Accept' => 'application/json']);

        $suffix = Str::lower(Str::random(8));
        $this->user = User::create(['name' => 'Limit', 'email' => "wishlist-limit-{$suffix}@example.test", 'password' => 'correct-horse-42']);

        // One saved slot short of the limit, plus two more products to race for the last slot.
        $template = Product::where('is_active', true)->orderBy('id')->firstOrFail();
        for ($i = 0; $i < WishlistController::MAX_ITEMS + 1; $i++) {
            $product = $template->replicate()->fill(['slug' => "wl-race-{$suffix}-{$i}", 'title' => "Wishlist Race {$suffix} {$i}"]);
            $product->save();
            $this->productIds[] = $product->id;
        }
        DB::table('wishlist_items')->insert(array_map(
            fn ($id) => ['user_id' => $this->user->id, 'product_id' => $id],
            array_slice($this->productIds, 0, WishlistController::MAX_ITEMS - 1),
        ));
    }

    protected function tearDown(): void
    {
        DB::connection('second')->rollBack(0);
        DB::table('wishlist_items')->where('user_id', $this->user->id)->delete();
        DB::table('users')->where('id', $this->user->id)->delete();
        DB::table('products')->whereIn('id', $this->productIds)->delete();
        DB::disconnect('second');

        parent::tearDown();
    }

    public function test_simultaneous_saves_cannot_go_past_the_limit(): void
    {
        $slug = fn (int $i) => Product::whereKey($this->productIds[$i])->value('slug');

        // Session B: another request for the same user is saving the last free slot, inside the
        // same locked section the controller uses, and hasn't committed yet.
        $second = DB::connection('second');
        $second->beginTransaction();
        $second->table('users')->where('id', $this->user->id)->lockForUpdate()->first();
        $second->table('wishlist_items')->insert(['user_id' => $this->user->id, 'product_id' => $this->productIds[99]]);

        // Session A: a save at the same moment must wait for B instead of counting 99 too.
        // lock_timeout turns that wait into an error we can assert, instead of blocking the test.
        DB::statement("SET lock_timeout = '3s'");
        $this->withoutExceptionHandling();
        try {
            $this->actingAs($this->user, 'web')->putJson('/api/wishlist/'.$slug(100));
            $this->fail('A concurrent save must wait for the other one, not count at the same time.');
        } catch (QueryException $e) {
            $this->assertSame('55P03', $e->getCode(), 'lock_not_available: it waited for the user lock');
        }
        DB::statement('RESET lock_timeout');

        // B commits: the list is now full, and A's retry is refused.
        $second->commit();
        $this->withExceptionHandling();
        $this->actingAs($this->user, 'web')->putJson('/api/wishlist/'.$slug(100))
            ->assertStatus(422)->assertJsonPath('code', 'wishlist_full');

        $this->assertSame(WishlistController::MAX_ITEMS, DB::table('wishlist_items')->where('user_id', $this->user->id)->count());
    }
}
