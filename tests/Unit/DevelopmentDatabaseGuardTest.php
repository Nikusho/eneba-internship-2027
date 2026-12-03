<?php

namespace Tests\Unit;

use App\Support\DevelopmentDatabaseGuard;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/** The development-only write guard behind `php artisan e2e:stock` (docs/TESTING.md). */
class DevelopmentDatabaseGuardTest extends TestCase
{
    // Fictional hosts for the cases below.
    private const DEV = ['url' => 'postgresql://user:pw@ep-dev-branch-222222.eu-central-1.aws.neon.tech/neondb?sslmode=require'];

    private const DEV_POOLER = ['url' => 'postgresql://user:pw@ep-dev-branch-222222-pooler.eu-central-1.aws.neon.tech/neondb'];

    private const PROD = ['url' => 'postgresql://user:pw@ep-prod-branch-333333.eu-central-1.aws.neon.tech/neondb?sslmode=require'];

    private const LOCAL_PG = ['host' => '127.0.0.1', 'database' => 'marketplace'];

    private static function check(array $overrides = []): ?string
    {
        $args = array_merge([
            'environment' => 'local',
            'environmentFile' => '.env',
            'configCached' => false,
            'connection' => self::DEV,
            'declaredEndpoint' => 'ep-dev-branch-222222',
        ], $overrides);

        return DevelopmentDatabaseGuard::evaluate(...$args);
    }

    public function test_the_declared_development_database_is_allowed(): void
    {
        $this->assertNull(self::check());
        $this->assertNull(self::check(['connection' => self::DEV_POOLER]));
        $this->assertNull(self::check(['declaredEndpoint' => ' EP-Dev-Branch-222222 ']), 'case and spaces');
        $this->assertNull(self::check(['connection' => self::LOCAL_PG, 'declaredEndpoint' => '127.0.0.1']), 'a local PostgreSQL');
    }

    /** @return array<string, array{array<string, mixed>, string}> */
    public static function refusals(): array
    {
        return [
            'production environment' => [['environment' => 'production'], 'APP_ENV'],
            'testing environment' => [['environment' => 'testing'], 'APP_ENV'],
            '.env.production loaded' => [['environmentFile' => '.env.production'], '.env'],
            '.env.testing loaded' => [['environmentFile' => '.env.testing'], '.env'],
            'cached configuration' => [['configCached' => true], 'cached'],
            'no declared endpoint' => [['declaredEndpoint' => ''], 'DB_DEV_ENDPOINT is not set'],
            'production URL pasted into .env' => [['connection' => self::PROD], 'does not belong'],
            'endpoint is only a prefix of another' => [['declaredEndpoint' => 'ep-dev-branch-22'], 'does not belong'],
            'no connection' => [['connection' => null], 'host could not be determined'],
            'local host not declared' => [['connection' => self::LOCAL_PG], 'does not belong'],
        ];
    }

    #[DataProvider('refusals')]
    public function test_it_refuses(array $overrides, string $expected): void
    {
        $reason = self::check($overrides);
        $this->assertNotNull($reason);
        $this->assertStringContainsString($expected, $reason);
        $this->assertStringNotContainsString('neon.tech', $reason, 'messages never include hosts');
    }
}
