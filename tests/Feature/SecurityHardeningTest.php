<?php

namespace Tests\Feature;

use App\Http\Middleware\SecurityHeaders;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Vite;
use Tests\TestCase;

/** Security headers, the general API rate limit and the public health answer (docs/AUTH.md). */
class SecurityHardeningTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        // As in production: the Vite dev server isn't running (no public/hot file).
        Vite::useHotFile(storage_path('framework/testing-no-vite.hot'));
        $this->withHeaders(['Accept' => 'application/json']);
    }

    public function test_pages_and_api_responses_carry_the_csp_and_permissions_policy(): void
    {
        foreach (['/', '/product/anything', '/api/products?per_page=1', '/api/auth/user', '/up'] as $uri) {
            $response = $this->get($uri);
            $this->assertSame(SecurityHeaders::CSP, $response->headers->get('Content-Security-Policy'), $uri);
            $this->assertSame(SecurityHeaders::PERMISSIONS, $response->headers->get('Permissions-Policy'), $uri);
            $this->assertSame('nosniff', $response->headers->get('X-Content-Type-Options'), $uri);
            $this->assertSame('SAMEORIGIN', $response->headers->get('X-Frame-Options'), $uri);
        }
    }

    public function test_the_csp_is_strict_where_it_matters(): void
    {
        $csp = collect(explode(';', SecurityHeaders::CSP))->map(fn ($d) => trim($d))->keyBy(fn ($d) => strtok($d, ' '));
        $this->assertSame("script-src 'self'", $csp['script-src'], 'no inline or remote scripts');
        $this->assertSame("connect-src 'self'", $csp['connect-src'], 'API calls only to our own origin');
        $this->assertSame("object-src 'none'", $csp['object-src']);
        $this->assertSame("frame-ancestors 'self'", $csp['frame-ancestors']);
        $this->assertSame("base-uri 'self'", $csp['base-uri']);
        $this->assertStringContainsString('clipboard-write=(self)', SecurityHeaders::PERMISSIONS, 'the Copy button keeps working');
        $this->assertStringContainsString('camera=()', SecurityHeaders::PERMISSIONS);
    }

    public function test_https_requests_also_upgrade_insecure_requests(): void
    {
        $this->get('https://localhost/api/auth/user')->assertHeader('Content-Security-Policy', SecurityHeaders::CSP.'; upgrade-insecure-requests');
    }

    public function test_a_general_api_limit_applies_on_top_of_the_endpoint_limits(): void
    {
        for ($i = 0; $i < 240; $i++) {
            $this->getJson('/api/auth/user')->assertOk();
        }
        $this->getJson('/api/auth/user')->assertStatus(429)->assertJsonPath('code', 'rate_limited');
        // Pages (not /api) aren't affected.
        $this->get('/')->assertOk();
    }

    public function test_the_public_health_answer_reveals_only_the_status(): void
    {
        $this->getJson('/api/health')->assertOk()->assertExactJson(['status' => 'ok']);
    }

    public function test_the_local_environment_still_gets_the_details(): void
    {
        $this->app['env'] = 'local';
        $this->getJson('/api/health')->assertOk()
            ->assertJsonPath('status', 'ok')
            ->assertJsonPath('database.extensions.pg_trgm', 'installed');
    }
}
