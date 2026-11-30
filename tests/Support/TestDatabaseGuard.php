<?php

namespace Tests\Support;

use Dotenv\Dotenv;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Foundation\Testing\DatabaseTruncation;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\ConfigurationUrlParser;
use RuntimeException;

/**
 * Stops automated tests from ever running against the development or production database.
 *
 * check() runs right after the test application boots and before any test trait
 * (RefreshDatabase, …) touches the database. The decision itself is the pure
 * function evaluate(), which is unit-tested in tests/Unit/TestDatabaseGuardTest.php.
 * No check opens a database connection, and messages never include hosts or credentials.
 * See docs/TESTING.md.
 */
final class TestDatabaseGuard
{
    public const DATABASE_TRAITS = [
        RefreshDatabase::class,
        DatabaseMigrations::class,
        DatabaseTransactions::class,
        DatabaseTruncation::class,
    ];

    /** @param class-string $testClass */
    public static function check(Application $app, string $testClass): void
    {
        $reason = self::evaluate(
            environment: (string) $app->environment(),
            environmentFile: $app->environmentFile(),
            configCached: $app->configurationIsCached(),
            testConnection: config('database.connections.'.config('database.default')),
            developmentUrl: self::developmentUrl($app),
            testEndpoint: (string) env('DB_TEST_ENDPOINT', ''),
            usesDatabase: array_intersect(self::DATABASE_TRAITS, class_uses_recursive($testClass)) !== [],
        );

        if ($reason !== null) {
            throw new RuntimeException("Test database guard: {$reason} No tests were run against any database. See docs/TESTING.md.");
        }
    }

    /**
     * Returns why tests must not run, or null when it is safe.
     *
     * @param  array<string, mixed>|null  $testConnection  the test run's database connection config
     * @param  string|null  $developmentUrl  DB_URL from .env (the development database)
     */
    public static function evaluate(
        string $environment,
        string $environmentFile,
        bool $configCached,
        ?array $testConnection,
        ?string $developmentUrl,
        string $testEndpoint,
        bool $usesDatabase,
    ): ?string {
        // 1. Settings must come from .env.testing. If that file is missing, Laravel
        //    silently falls back to .env, which points at the development database.
        if ($environment !== 'testing') {
            return 'APP_ENV is not "testing".';
        }
        if ($environmentFile !== '.env.testing') {
            return '.env.testing was not loaded. Create it from .env.testing.example.';
        }

        // 2. A cached config ignores .env.testing entirely.
        if ($configCached) {
            return 'The configuration is cached. Run "php artisan config:clear" first.';
        }

        $test = self::target($testConnection);

        // 3. Database tests need an explicitly configured test database.
        if ($test === null) {
            return $usesDatabase
                ? 'DB_URL is empty in .env.testing. Add the Neon test branch connection string.'
                : null; // Tests that don't use the database can still run.
        }

        // 4. Never the development database from .env.
        $development = self::target(['url' => $developmentUrl]);
        if ($development !== null && $development === $test) {
            return '.env.testing points at the same database as .env (development).';
        }

        // 5. Must be the declared Neon test branch (protects against pasting the
        //    production or development URL by mistake).
        $endpoint = strtolower(trim($testEndpoint));
        if ($endpoint === '') {
            return 'DB_TEST_ENDPOINT is empty in .env.testing. Set it to the test branch endpoint ID (ep-…).';
        }
        if (! str_starts_with($test['host'], $endpoint.'.') && ! str_starts_with($test['host'], $endpoint.'-pooler.')) {
            return 'The DB_URL host does not belong to DB_TEST_ENDPOINT (the declared test branch).';
        }

        return null;
    }

    /**
     * Normalised identity (host + database) of a connection config, or null when it has no URL.
     *
     * @param  array<string, mixed>|null  $config
     * @return array{host: string, database: string}|null
     */
    public static function target(?array $config): ?array
    {
        if (! $config || empty($config['url'])) {
            return null;
        }

        $parsed = (new ConfigurationUrlParser)->parseConfiguration($config);

        return [
            'host' => strtolower((string) ($parsed['host'] ?? '')),
            'database' => (string) ($parsed['database'] ?? ''),
        ];
    }

    private static function developmentUrl(Application $app): ?string
    {
        $path = $app->environmentPath().DIRECTORY_SEPARATOR.'.env';

        return is_file($path)
            ? (Dotenv::parse((string) file_get_contents($path))['DB_URL'] ?? null)
            : null;
    }
}
