<?php

namespace Tests\Feature\Api;

use App\Models\User;
use Illuminate\Auth\Events\Attempting;
use Illuminate\Auth\Events\Login;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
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

    // ---- requests without our frontend's session (docs/AUTH.md § Cross-origin requests) ---------
    // Sanctum starts the session and checks CSRF only for requests whose Referer or Origin is one of our
    // stateful domains. Anything else gets no session, so register and login must refuse it (419) before
    // they create an account, check a password or touch the login limit.

    /** Replace the same-origin headers from setUp() with the given ones. */
    private function requestFrom(array $headers): static
    {
        return $this->flushHeaders()->withHeaders(['Accept' => 'application/json'] + $headers);
    }

    private function assertRefusedWithoutSession($response): void
    {
        $response->assertStatus(419)->assertExactJson(['message' => 'CSRF token mismatch.', 'code' => 'session_expired']);
        $this->assertNull($response->getCookie(config('session.cookie'), false), 'no session cookie');
        $this->assertGuest('web');
    }

    public function test_register_from_a_foreign_origin_is_refused_before_the_account_is_created(): void
    {
        $response = $this->requestFrom(['Origin' => 'https://evil.example'])
            ->postJson('/api/auth/register', ['name' => 'Mallory', 'email' => 'mallory@example.test', 'password' => self::PASSWORD]);

        $this->assertSame(0, User::where('email', 'mallory@example.test')->count(), "account was created (response {$response->status()})");
        $this->assertRefusedWithoutSession($response);
    }

    public function test_login_from_a_foreign_origin_with_the_correct_password_is_refused_without_signing_in(): void
    {
        $this->user();
        Event::fake([Attempting::class, Login::class]);

        $response = $this->requestFrom(['Origin' => 'https://evil.example', 'Sec-Fetch-Site' => 'cross-site'])
            ->postJson('/api/auth/login', ['email' => 'ana@example.test', 'password' => self::PASSWORD]);

        Event::assertNotDispatched(Attempting::class); // the password was never checked
        Event::assertNotDispatched(Login::class);
        $this->assertRefusedWithoutSession($response);
    }

    public function test_login_from_a_foreign_origin_with_a_wrong_password_is_refused_without_using_the_login_limit(): void
    {
        $this->user();
        for ($i = 0; $i < 6; $i++) {
            $this->assertRefusedWithoutSession($this->requestFrom(['Origin' => 'https://evil.example'])
                ->postJson('/api/auth/login', ['email' => 'ana@example.test', 'password' => "wrong-{$i}"]));
        }

        // The 5-per-minute account limit is untouched: our own frontend can still sign in.
        $this->requestFrom(['Referer' => 'http://localhost/'])
            ->postJson('/api/auth/login', ['email' => 'ana@example.test', 'password' => self::PASSWORD])
            ->assertOk();
        $this->assertAuthenticated('web');
    }

    public function test_login_without_origin_or_referer_is_refused(): void
    {
        $this->user();

        $this->assertRefusedWithoutSession($this->requestFrom([])->postJson('/api/auth/login', ['email' => 'ana@example.test', 'password' => self::PASSWORD]));
    }

    public function test_logout_from_a_foreign_origin_stays_unauthenticated(): void
    {
        $this->requestFrom(['Origin' => 'https://evil.example'])->postJson('/api/auth/logout')
            ->assertUnauthorized()->assertJsonPath('code', 'unauthenticated');
    }

    /** Headers that only look like our own frontend. */
    public static function lookalikeHeaders(): array
    {
        return [
            'subdomain of an evil host' => [['Referer' => 'http://localhost.evil.example/']],
            'our host in the path' => [['Referer' => 'http://evil.example/localhost/']],
            'our host as user info' => [['Referer' => 'http://localhost@evil.example/']],
            'opaque origin (sandboxed frame)' => [['Origin' => 'null']],
            'production host as a prefix' => [['Origin' => 'https://nevio-marketplace.onrender.com.evil.example']],
        ];
    }

    #[DataProvider('lookalikeHeaders')]
    public function test_lookalike_origins_and_referers_get_no_session(array $headers): void
    {
        config(['sanctum.stateful' => ['localhost', 'nevio-marketplace.onrender.com']]);
        $this->user();

        $this->assertRefusedWithoutSession($this->requestFrom($headers)->postJson('/api/auth/login', ['email' => 'ana@example.test', 'password' => self::PASSWORD]));
        $this->assertSame(0, User::where('email', 'eve@example.test')->count());
        $this->assertRefusedWithoutSession($this->requestFrom($headers)->postJson('/api/auth/register', ['name' => 'Eve', 'email' => 'eve@example.test', 'password' => self::PASSWORD]));
        $this->assertSame(0, User::where('email', 'eve@example.test')->count());
    }

    public function test_the_production_host_keeps_working_with_a_production_style_stateful_list(): void
    {
        // Production: APP_URL's host is a stateful domain (config/sanctum.php adds it to the defaults).
        config(['sanctum.stateful' => ['nevio-marketplace.onrender.com']]);
        $this->user();

        $this->requestFrom(['Origin' => 'https://evil.example'])
            ->postJson('/api/auth/login', ['email' => 'ana@example.test', 'password' => self::PASSWORD])
            ->assertStatus(419);
        $this->assertGuest('web');

        $this->requestFrom(['Referer' => 'https://nevio-marketplace.onrender.com/login', 'Origin' => 'https://nevio-marketplace.onrender.com'])
            ->postJson('/api/auth/login', ['email' => 'ana@example.test', 'password' => self::PASSWORD])
            ->assertOk();
        $this->assertAuthenticated('web');
    }
}
