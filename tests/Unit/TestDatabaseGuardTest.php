<?php

namespace Tests\Unit;

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Tests\Support\TestDatabaseGuard;

/**
 * Pure unit tests for the test database guard. All URLs are fake and are never
 * contacted: evaluate() only compares configuration values.
 */
class TestDatabaseGuardTest extends TestCase
{
    private const TEST_URL = 'postgresql://user:secret@ep-test-branch-111111.eu-central-1.aws.neon.tech/neondb?sslmode=require';

    private const DEV_URL = 'postgresql://user:secret@ep-dev-branch-222222.eu-central-1.aws.neon.tech/neondb?sslmode=require';

    private const PROD_URL = 'postgresql://user:secret@ep-prod-branch-333333.eu-central-1.aws.neon.tech/neondb?sslmode=require';

    private const TEST_ENDPOINT = 'ep-test-branch-111111';

    /** @param array<string, mixed> $overrides */
    private function evaluate(array $overrides = []): ?string
    {
        $input = array_merge([
            'environment' => 'testing',
            'environmentFile' => '.env.testing',
            'configCached' => false,
            'testConnection' => ['driver' => 'pgsql', 'url' => self::TEST_URL],
            'developmentUrl' => self::DEV_URL,
            'testEndpoint' => self::TEST_ENDPOINT,
            'usesDatabase' => true,
        ], $overrides);

        return TestDatabaseGuard::evaluate(...$input);
    }

    public function test_allows_the_declared_test_branch(): void
    {
        $this->assertNull($this->evaluate());
    }

    public function test_allows_the_pooled_endpoint_of_the_test_branch(): void
    {
        $url = str_replace(self::TEST_ENDPOINT.'.', self::TEST_ENDPOINT.'-pooler.', self::TEST_URL);

        $this->assertNull($this->evaluate(['testConnection' => ['url' => $url]]));
    }

    public function test_endpoint_comparison_is_case_insensitive(): void
    {
        $this->assertNull($this->evaluate(['testEndpoint' => strtoupper(self::TEST_ENDPOINT)]));
    }

    public function test_rejects_when_app_env_is_not_testing(): void
    {
        $this->assertStringContainsString('APP_ENV', (string) $this->evaluate(['environment' => 'local']));
    }

    public function test_rejects_when_dot_env_was_loaded_instead_of_dot_env_testing(): void
    {
        // What Laravel does when .env.testing is missing: it falls back to .env (development).
        $reason = $this->evaluate(['environmentFile' => '.env', 'testConnection' => ['url' => self::DEV_URL]]);

        $this->assertStringContainsString('.env.testing was not loaded', (string) $reason);
    }

    public function test_rejects_a_cached_configuration(): void
    {
        $this->assertStringContainsString('cached', (string) $this->evaluate(['configCached' => true]));
    }

    public function test_rejects_database_tests_when_db_url_is_empty(): void
    {
        $reason = $this->evaluate(['testConnection' => ['url' => null]]);

        $this->assertStringContainsString('DB_URL is empty', (string) $reason);
    }

    public function test_allows_non_database_tests_when_db_url_is_empty(): void
    {
        $this->assertNull($this->evaluate(['testConnection' => ['url' => ''], 'usesDatabase' => false]));
    }

    public function test_rejects_the_development_database(): void
    {
        // Even if DB_TEST_ENDPOINT were (wrongly) set to the development endpoint.
        $reason = $this->evaluate([
            'testConnection' => ['url' => self::DEV_URL],
            'testEndpoint' => 'ep-dev-branch-222222',
        ]);

        $this->assertStringContainsString('same database as .env', (string) $reason);
    }

    public function test_rejects_the_development_database_regardless_of_host_case(): void
    {
        // Host names are case-insensitive (database names are not, so only the host changes case).
        $url = str_replace('ep-dev-branch-222222.eu-central-1.aws.neon.tech', 'EP-DEV-BRANCH-222222.EU-CENTRAL-1.AWS.NEON.TECH', self::DEV_URL);

        $reason = $this->evaluate([
            'testConnection' => ['url' => $url],
            'developmentUrl' => self::DEV_URL,
            'testEndpoint' => 'ep-dev-branch-222222',
        ]);

        $this->assertNotNull($reason);
    }

    public function test_rejects_a_production_url_pasted_by_mistake(): void
    {
        $reason = $this->evaluate(['testConnection' => ['url' => self::PROD_URL]]);

        $this->assertStringContainsString('does not belong to DB_TEST_ENDPOINT', (string) $reason);
    }

    public function test_rejects_non_database_tests_too_when_the_url_is_wrong(): void
    {
        // A wrong URL is a configuration error, so every test stops, not only database tests.
        $this->assertNotNull($this->evaluate(['testConnection' => ['url' => self::PROD_URL], 'usesDatabase' => false]));
    }

    public function test_rejects_a_host_that_only_starts_with_the_endpoint_name(): void
    {
        $url = str_replace(self::TEST_ENDPOINT.'.', self::TEST_ENDPOINT.'-lookalike.', self::TEST_URL);

        $this->assertStringContainsString('does not belong', (string) $this->evaluate(['testConnection' => ['url' => $url]]));
    }

    public function test_rejects_an_empty_test_endpoint(): void
    {
        $this->assertStringContainsString('DB_TEST_ENDPOINT is empty', (string) $this->evaluate(['testEndpoint' => '  ']));
    }

    public function test_works_when_there_is_no_development_env_file(): void
    {
        $this->assertNull($this->evaluate(['developmentUrl' => null]));
    }

    #[DataProvider('unsafeTargets')]
    public function test_messages_never_contain_hosts_or_credentials(array $overrides): void
    {
        $reason = (string) $this->evaluate($overrides);

        $this->assertNotSame('', $reason);
        foreach (['secret', 'user:', 'neon.tech', 'ep-dev', 'ep-prod', 'ep-test'] as $sensitive) {
            $this->assertStringNotContainsString($sensitive, $reason);
        }
    }

    /** @return array<string, array{array<string, mixed>}> */
    public static function unsafeTargets(): array
    {
        return [
            'development' => [['testConnection' => ['url' => self::DEV_URL], 'testEndpoint' => 'ep-dev-branch-222222']],
            'production' => [['testConnection' => ['url' => self::PROD_URL]]],
            'fallback to .env' => [['environmentFile' => '.env']],
        ];
    }
}
