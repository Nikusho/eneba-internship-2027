<?php

namespace Tests\Feature\Api;

use App\Http\Controllers\Api\WishlistController;
use App\Models\Product;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * The wishlist API (docs/WISHLIST.md). Requests carry a same-site Referer, so Sanctum uses the
 * session cookie like the SPA. (Laravel skips CSRF checks in tests; CSRF is checked in the browser.)
 */
class WishlistTest extends TestCase
{
    use RefreshDatabase;

    private const ELDEN = 'elden-ring-steam-global';

    private const CYBERPUNK = 'cyberpunk-2077-steam-global';

    private const DELISTED = 'halo-the-master-chief-collection-xbox-global';

    protected function setUp(): void
    {
        parent::setUp();
        $this->withHeaders(['Referer' => 'http://localhost/', 'Accept' => 'application/json']);
    }

    private function user(string $name = 'Ana'): User
    {
        return User::create(['name' => $name, 'email' => strtolower($name).'-wishlist@example.test', 'password' => 'correct-horse-42']);
    }

    /**
     * Sign in as this user. Switching users resets the guards and the session: the app rejects a
     * session that belongs to someone else (as it should), and tests reuse one application instance.
     */
    private function as(User $user): static
    {
        if ($this->app['auth']->guard('web')->id() !== $user->id) {
            $this->app['auth']->forgetGuards();
            $this->flushSession();
        }

        return $this->actingAs($user, 'web');
    }

    /** @return list<string> */
    private function listed(User $user): array
    {
        return $this->as($user)->getJson('/api/wishlist')->assertOk()->json('data.*.slug');
    }

    private function rows(User $user): int
    {
        return DB::table('wishlist_items')->where('user_id', $user->id)->count();
    }

    public function test_guests_cannot_use_the_wishlist(): void
    {
        $this->getJson('/api/wishlist')->assertUnauthorized();
        $this->putJson('/api/wishlist/'.self::ELDEN)->assertUnauthorized();
        $this->deleteJson('/api/wishlist/'.self::ELDEN)->assertUnauthorized();
        $this->assertSame(0, DB::table('wishlist_items')->count());
    }

    public function test_save_list_and_remove(): void
    {
        $user = $this->user();
        $this->assertSame([], $this->listed($user));

        $this->as($user)->putJson('/api/wishlist/'.self::ELDEN)->assertNoContent();
        $this->travel(1)->seconds();
        $this->as($user)->putJson('/api/wishlist/'.self::CYBERPUNK)->assertNoContent();

        $this->assertSame([self::CYBERPUNK, self::ELDEN], $this->listed($user), 'newest first');

        $this->as($user)->deleteJson('/api/wishlist/'.self::ELDEN)->assertNoContent();
        $this->assertSame([self::CYBERPUNK], $this->listed($user));
    }

    public function test_items_are_product_cards_with_the_cheapest_offer(): void
    {
        $user = $this->user();
        $this->as($user)->putJson('/api/wishlist/'.self::ELDEN)->assertNoContent();

        $item = $this->as($user)->getJson('/api/wishlist')->assertOk()->json('data.0');
        $card = collect($this->getJson('/api/products?q=elden&per_page=48')->json('data'))->firstWhere('slug', self::ELDEN);

        $this->assertSame($card, $item, 'the same shape and values as the store listing');
        $this->assertNotNull($item['cheapest_offer_id']);
    }

    public function test_repeated_saves_and_removes_are_idempotent(): void
    {
        $user = $this->user();
        for ($i = 0; $i < 3; $i++) {
            $this->as($user)->putJson('/api/wishlist/'.self::ELDEN)->assertNoContent();
        }
        $this->assertSame(1, $this->rows($user));

        for ($i = 0; $i < 2; $i++) {
            $this->as($user)->deleteJson('/api/wishlist/'.self::ELDEN)->assertNoContent();
        }
        $this->assertSame(0, $this->rows($user));
        $this->as($user)->deleteJson('/api/wishlist/no-such-game')->assertNoContent();
    }

    public function test_the_database_refuses_duplicate_rows(): void
    {
        $user = $this->user();
        $productId = Product::where('slug', self::ELDEN)->value('id');
        DB::table('wishlist_items')->insert(['user_id' => $user->id, 'product_id' => $productId]);

        $this->expectException(UniqueConstraintViolationException::class);
        DB::table('wishlist_items')->insert(['user_id' => $user->id, 'product_id' => $productId]);
    }

    public function test_unknown_and_delisted_products_cannot_be_saved(): void
    {
        $user = $this->user();
        $this->as($user)->putJson('/api/wishlist/no-such-game')->assertNotFound();
        $this->as($user)->putJson('/api/wishlist/'.self::DELISTED)->assertNotFound();
        $this->assertSame(0, $this->rows($user));
    }

    public function test_a_product_delisted_after_saving_is_hidden_until_it_returns(): void
    {
        $user = $this->user();
        $this->as($user)->putJson('/api/wishlist/'.self::ELDEN)->assertNoContent();

        Product::where('slug', self::ELDEN)->update(['is_active' => false]);
        $this->assertSame([], $this->listed($user));
        $this->assertSame(1, $this->rows($user), 'kept, not deleted');

        Product::where('slug', self::ELDEN)->update(['is_active' => true]);
        $this->assertSame([self::ELDEN], $this->listed($user));
    }

    public function test_accounts_never_see_or_change_each_others_lists(): void
    {
        [$ana, $ben] = [$this->user('Ana'), $this->user('Ben')];
        $this->as($ana)->putJson('/api/wishlist/'.self::ELDEN)->assertNoContent();
        $this->as($ben)->putJson('/api/wishlist/'.self::CYBERPUNK)->assertNoContent();

        $this->assertSame([self::ELDEN], $this->listed($ana));
        $this->assertSame([self::CYBERPUNK], $this->listed($ben));

        // Ben removing Elden Ring only touches his own (empty) entry for it.
        $this->as($ben)->deleteJson('/api/wishlist/'.self::ELDEN)->assertNoContent();
        $this->assertSame([self::ELDEN], $this->listed($ana));
    }

    public function test_the_limit_is_enforced_and_saving_an_existing_item_still_works_when_full(): void
    {
        $user = $this->user();
        $ids = Product::where('is_active', true)->where('slug', '!=', self::ELDEN)->orderBy('id')->pluck('id');
        // Fill to the limit: real products first, then fixture products for the rest.
        $rows = $ids->map(fn ($id) => ['user_id' => $user->id, 'product_id' => $id])->all();
        $template = Product::where('slug', self::ELDEN)->firstOrFail();
        for ($i = count($rows); $i < WishlistController::MAX_ITEMS; $i++) {
            $extra = $template->replicate()->fill(['slug' => "limit-fixture-{$i}", 'title' => "Limit Fixture {$i}"]);
            $extra->save();
            $rows[] = ['user_id' => $user->id, 'product_id' => $extra->id];
        }
        DB::table('wishlist_items')->insert($rows);
        $this->assertSame(WishlistController::MAX_ITEMS, $this->rows($user));

        $this->as($user)->putJson('/api/wishlist/'.self::ELDEN)
            ->assertStatus(422)->assertJsonPath('code', 'wishlist_full')->assertJsonPath('limit', WishlistController::MAX_ITEMS);
        $this->assertSame(WishlistController::MAX_ITEMS, $this->rows($user));

        // Re-saving something already saved is not "adding": still fine when full.
        $this->as($user)->putJson('/api/wishlist/limit-fixture-'.(WishlistController::MAX_ITEMS - 1))->assertNoContent();

        // After removing one, there is room again.
        $this->as($user)->deleteJson('/api/wishlist/limit-fixture-'.(WishlistController::MAX_ITEMS - 1))->assertNoContent();
        $this->as($user)->putJson('/api/wishlist/'.self::ELDEN)->assertNoContent();
        $this->assertSame(WishlistController::MAX_ITEMS, $this->rows($user));
    }

    public function test_listing_uses_a_fixed_number_of_queries(): void
    {
        $user = $this->user();
        $count = function (int $items) use ($user) {
            DB::table('wishlist_items')->where('user_id', $user->id)->delete();
            $ids = Product::where('is_active', true)->orderBy('id')->limit($items)->pluck('id');
            DB::table('wishlist_items')->insert($ids->map(fn ($id) => ['user_id' => $user->id, 'product_id' => $id])->all());
            DB::flushQueryLog();
            DB::enableQueryLog();
            $this->as($user)->getJson('/api/wishlist')->assertOk()->assertJsonCount($items, 'data');
            $queries = count(DB::getQueryLog());
            DB::disableQueryLog();

            return $queries;
        };

        $this->assertSame($count(2), $count(30), 'Possible N+1 query.');
    }

    public function test_deleting_a_user_deletes_their_wishlist(): void
    {
        $user = $this->user();
        $this->as($user)->putJson('/api/wishlist/'.self::ELDEN)->assertNoContent();

        $user->delete();

        $this->assertSame(0, DB::table('wishlist_items')->where('user_id', $user->id)->count());
    }
}
