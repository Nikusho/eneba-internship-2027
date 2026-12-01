<?php

namespace Tests\Feature\Api;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Registration, login, logout and the current user (docs/AUTH.md).
 * Requests carry a Referer from a stateful domain, like the same-origin SPA, so Sanctum
 * uses the session cookie path. (Laravel skips CSRF checks in tests; CSRF is verified
 * against the running app, see docs/AUTH.md.)
 */
class AuthTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORD = 'correct-horse-42';

    protected function setUp(): void
    {
        parent::setUp();
        $this->withHeaders(['Referer' => 'http://localhost/', 'Accept' => 'application/json']);
    }

    private function user(string $email = 'ana@example.test'): User
    {
        return User::create(['name' => 'Ana', 'email' => $email, 'password' => self::PASSWORD]);
    }

    // ---- registration -------------------------------------------------------------------------

    public function test_register_creates_the_account_signs_in_and_never_returns_the_password(): void
    {
        $response = $this->postJson('/api/auth/register', ['name' => '  Ana   Doe ', 'email' => 'ana@example.test', 'password' => self::PASSWORD])
            ->assertCreated()
            ->assertExactJson(['data' => ['name' => 'Ana Doe', 'email' => 'ana@example.test', 'member_since' => now()->toDateString()]]);

        $user = User::where('email', 'ana@example.test')->firstOrFail();
        $this->assertAuthenticatedAs($user, 'web');
        $this->assertNotSame(self::PASSWORD, $user->getRawOriginal('password'));
        $this->assertTrue(Hash::check(self::PASSWORD, $user->password), 'Password must be stored hashed.');
        $this->assertStringNotContainsString('password', $response->getContent());
    }

    public function test_emails_are_case_insensitive_so_one_address_is_one_account(): void
    {
        $this->postJson('/api/auth/register', ['name' => 'Ana', 'email' => ' Ana@Example.TEST ', 'password' => self::PASSWORD])->assertCreated();
        $this->assertDatabaseHas('users', ['email' => 'ana@example.test']);

        $this->app['auth']->guard('web')->logout();
        $this->postJson('/api/auth/register', ['name' => 'Copy', 'email' => 'ANA@example.test', 'password' => self::PASSWORD])
            ->assertStatus(422)
            ->assertJsonPath('code', 'validation_failed')
            ->assertJsonPath('errors.email.0', 'An account with this email already exists.');
    }

    /** @return array<string, array{array<string, string>, string}> */
    public static function invalidRegistrations(): array
    {
        $ok = ['name' => 'Ana', 'email' => 'ana@example.test', 'password' => self::PASSWORD];

        return [
            'missing name' => [['name' => ''] + $ok, 'name'],
            'invalid email' => [['email' => 'not-an-email'] + $ok, 'email'],
            'short password' => [['password' => 'abc12'] + $ok, 'password'],
            'password without numbers' => [['password' => 'onlyletters'] + $ok, 'password'],
            'password without letters' => [['password' => '1234567890'] + $ok, 'password'],
            'password over 72 bytes' => [['password' => str_repeat('a1', 37)] + $ok, 'password'],
        ];
    }

    #[DataProvider('invalidRegistrations')]
    public function test_registration_is_validated(array $payload, string $field): void
    {
        $this->postJson('/api/auth/register', $payload)
            ->assertStatus(422)
            ->assertJsonPath('code', 'validation_failed')
            ->assertJsonValidationErrors([$field]);
        $this->assertGuest('web');
    }

    // ---- login --------------------------------------------------------------------------------

    public function test_login_with_correct_credentials_signs_in_and_renews_the_session_id(): void
    {
        $user = $this->user();
        $before = $this->app['session.store']->getId();

        $this->postJson('/api/auth/login', ['email' => 'ANA@example.test', 'password' => self::PASSWORD])
            ->assertOk()
            ->assertJsonPath('data.email', 'ana@example.test');

        $this->assertAuthenticatedAs($user, 'web');
        $this->assertNotSame($before, $this->app['session.store']->getId(), 'Session id must change on login (session fixation).');
    }

    public function test_wrong_password_and_unknown_email_give_the_same_answer(): void
    {
        $this->user();

        $wrongPassword = $this->postJson('/api/auth/login', ['email' => 'ana@example.test', 'password' => 'wrong-password-1'])->assertStatus(422);
        $unknownEmail = $this->postJson('/api/auth/login', ['email' => 'nobody@example.test', 'password' => self::PASSWORD])->assertStatus(422);

        $this->assertSame($wrongPassword->json(), $unknownEmail->json());
        $this->assertGuest('web');
    }

    public function test_login_is_rate_limited_per_email(): void
    {
        $this->user();
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/auth/login', ['email' => 'ana@example.test', 'password' => "wrong-{$i}"])->assertStatus(422);
        }

        // Even the correct password is refused until the limit resets.
        $this->postJson('/api/auth/login', ['email' => 'ana@example.test', 'password' => self::PASSWORD])
            ->assertStatus(429)
            ->assertJsonPath('code', 'too_many_requests');
        $this->assertGuest('web');
    }

    public function test_spoofed_forwarded_ips_cannot_reset_the_login_limit(): void
    {
        // The app trusts proxy headers (Render's load balancer), so the limit must not depend on the IP.
        $this->user();
        for ($i = 0; $i < 5; $i++) {
            $this->withHeader('X-Forwarded-For', "203.0.113.{$i}")
                ->postJson('/api/auth/login', ['email' => 'ana@example.test', 'password' => "wrong-{$i}"])
                ->assertStatus(422);
        }

        $this->withHeader('X-Forwarded-For', '198.51.100.77')
            ->postJson('/api/auth/login', ['email' => 'ana@example.test', 'password' => self::PASSWORD])
            ->assertStatus(429);
        $this->assertGuest('web');
    }

    // ---- current user and logout --------------------------------------------------------------

    public function test_current_user_is_null_for_guests(): void
    {
        $this->getJson('/api/auth/user')->assertOk()->assertExactJson(['data' => null]);

        $this->actingAs($this->user(), 'web')
            ->getJson('/api/auth/user')
            ->assertOk()
            ->assertExactJson(['data' => ['name' => 'Ana', 'email' => 'ana@example.test', 'member_since' => now()->toDateString()]]);
    }

    public function test_logout_ends_the_session(): void
    {
        $this->user();
        $this->postJson('/api/auth/login', ['email' => 'ana@example.test', 'password' => self::PASSWORD])->assertOk();

        $this->postJson('/api/auth/logout')->assertNoContent();
        $this->assertGuest('web');

        // Tests reuse one application instance, and Sanctum's guard caches the user it resolved
        // for the previous request. Real requests start fresh; reset the guards to match that.
        // (Logout is also verified end-to-end over HTTP against the running app: docs/AUTH.md.)
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/auth/user')->assertOk()->assertExactJson(['data' => null]);
        $this->postJson('/api/auth/logout')->assertUnauthorized()->assertJsonPath('code', 'unauthenticated');
    }

    public function test_logout_requires_a_session(): void
    {
        $this->postJson('/api/auth/logout')->assertUnauthorized();
    }
}
