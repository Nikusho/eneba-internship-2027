<?php

namespace Tests\Feature\Api;

use App\Auth\SessionRevocation;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Logout is final (docs/AUTH.md § Logout): a session that was logged out can't authenticate again, even
 * when a delayed request saves its old (signed-in) data back and the browser sends the old cookie.
 * Uses the real database session driver and real, encrypted session cookies.
 */
class LogoutRevocationTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        config(['session.driver' => 'database']);
        $this->withHeaders(['Referer' => 'http://localhost/', 'Accept' => 'application/json'])->withCredentials();
        $this->user = User::create(['name' => 'Revoke', 'email' => 'revoke@example.test', 'password' => 'revoke-pass-1']);
    }

    /** Forget everything the test app remembers between "browser" requests: guards and session attributes. */
    private function fresh(): static
    {
        $this->app['auth']->forgetGuards()->shouldUse('web'); // a fresh app per request in real life
        $this->flushSession();
        $this->defaultCookies = [];

        return $this;
    }

    private function sessionIdFrom(TestResponse $response): string
    {
        return $response->getCookie(config('session.cookie'))->getValue();
    }

    /** Sign in like a separate browser and return its session ID. */
    private function signIn(): string
    {
        $response = $this->fresh()->postJson('/api/auth/login', ['email' => 'revoke@example.test', 'password' => 'revoke-pass-1'])->assertOk();

        return $this->sessionIdFrom($response);
    }

    private function as(string $sessionId): static
    {
        return $this->fresh()->withCookie(config('session.cookie'), $sessionId);
    }

    public function test_a_restored_copy_of_a_logged_out_session_cannot_authenticate(): void
    {
        $old = $this->signIn();
        $this->as($old)->getJson('/api/cart')->assertOk();
        // What a request still in flight holds: the signed-in session data.
        $payload = DB::table('sessions')->where('id', $old)->value('payload');
        $this->assertNotNull($payload);

        $this->as($old)->postJson('/api/auth/logout')->assertNoContent();
        $this->assertDatabaseMissing('sessions', ['id' => $old]);
        $this->assertDatabaseHas('revoked_sessions', ['id_hash' => SessionRevocation::hash($old)]);

        // The delayed request finishes after logout: it saves the old session again and returns the old cookie.
        DB::table('sessions')->insert(['id' => $old, 'user_id' => $this->user->id, 'payload' => $payload, 'last_activity' => now()->timestamp]);

        // Every protected endpoint refuses it; "who am I" says nobody; the restored session is destroyed.
        $this->as($old)->getJson('/api/cart')->assertUnauthorized();
        $this->as($old)->getJson('/api/orders')->assertUnauthorized();
        $this->as($old)->getJson('/api/wishlist')->assertUnauthorized();
        $this->as($old)->getJson('/api/auth/user')->assertOk()->assertJsonPath('data', null);
        $this->assertDatabaseMissing('sessions', ['id' => $old]);
    }

    public function test_logging_out_one_session_keeps_the_users_other_sessions(): void
    {
        $laptop = $this->signIn();
        $phone = $this->signIn();
        $this->assertNotSame($laptop, $phone);

        $this->as($laptop)->postJson('/api/auth/logout')->assertNoContent();

        $this->as($phone)->getJson('/api/cart')->assertOk();
        $this->as($phone)->getJson('/api/auth/user')->assertJsonPath('data.email', 'revoke@example.test');
        $this->assertDatabaseMissing('revoked_sessions', ['id_hash' => SessionRevocation::hash($phone)]);
    }

    public function test_signing_in_again_after_logout_gets_a_new_working_session(): void
    {
        $first = $this->signIn();
        $this->as($first)->postJson('/api/auth/logout')->assertNoContent();

        $second = $this->signIn();
        $this->assertNotSame($first, $second);
        $this->as($second)->getJson('/api/cart')->assertOk();
        $this->as($first)->getJson('/api/cart')->assertUnauthorized();
    }

    public function test_guest_sessions_are_not_affected(): void
    {
        $response = $this->fresh()->getJson('/api/auth/user')->assertOk()->assertJsonPath('data', null);
        $guest = $this->sessionIdFrom($response);
        SessionRevocation::revoke($guest); // even a revoked ID only matters when it carries a signed-in user

        $this->as($guest)->getJson('/api/products?per_page=1')->assertOk();
    }

    public function test_revocations_expire_after_the_session_lifetime_and_are_pruned(): void
    {
        SessionRevocation::revoke('old-session-id');
        $this->assertTrue(SessionRevocation::isRevoked('old-session-id'));

        $this->travel(SessionRevocation::ttlMinutes() + 1)->minutes();
        $this->assertFalse(SessionRevocation::isRevoked('old-session-id'), 'an expired row no longer counts');

        SessionRevocation::revoke('newer-session-id'); // housekeeping on the next logout
        $this->assertDatabaseMissing('revoked_sessions', ['id_hash' => SessionRevocation::hash('old-session-id')]);
        $this->assertDatabaseHas('revoked_sessions', ['id_hash' => SessionRevocation::hash('newer-session-id')]);
        $this->assertSame(64, strlen(DB::table('revoked_sessions')->value('id_hash')), 'only a SHA-256 hash is stored');
    }

    public function test_logout_needs_a_signed_in_session(): void
    {
        $this->fresh()->postJson('/api/auth/logout')->assertUnauthorized();
        $this->assertSame(0, DB::table('revoked_sessions')->count());
    }
}
