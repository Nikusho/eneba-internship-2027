<?php

namespace App\Support;

use Illuminate\Foundation\Application;
use Illuminate\Support\ConfigurationUrlParser;

/**
 * Decides whether a development-only command that WRITES data (the browser-test stock fixture,
 * `php artisan e2e:stock`) may run (docs/TESTING.md § Browser tests). It refuses unless every check
 * passes, so a wrong environment file or a production URL pasted into .env can't lead to production
 * data being modified:
 *
 *  1. APP_ENV is "local";
 *  2. the settings came from .env (not .env.production, .env.testing or another file);
 *  3. the configuration isn't cached (a cached config could come from anywhere);
 *  4. DB_DEV_ENDPOINT declares the development database (a Neon endpoint ID such as "ep-…", or a host
 *     such as "127.0.0.1" for a local PostgreSQL);
 *  5. the configured database host belongs to that declaration.
 *
 * The decision is the pure function evaluate(), unit-tested in tests/Unit/DevelopmentDatabaseGuardTest.php.
 * Messages never include hosts or credentials. Production never declares DB_DEV_ENDPOINT.
 */
class DevelopmentDatabaseGuard
{
    public function __construct(private readonly Application $app) {}

    /** Why the command must not run, or null when it is safe. */
    public function reason(): ?string
    {
        return self::evaluate(
            environment: (string) $this->app->environment(),
            environmentFile: $this->app->environmentFile(),
            configCached: $this->app->configurationIsCached(),
            connection: config('database.connections.'.config('database.default')),
            declaredEndpoint: (string) env('DB_DEV_ENDPOINT', ''),
        );
    }

    /** @param  array<string, mixed>|null  $connection  the default database connection's config */
    public static function evaluate(string $environment, string $environmentFile, bool $configCached, ?array $connection, string $declaredEndpoint): ?string
    {
        if ($environment !== 'local') {
            return 'APP_ENV is not "local".';
        }
        if ($environmentFile !== '.env') {
            return 'The settings were not loaded from .env.';
        }
        if ($configCached) {
            return 'The configuration is cached. Run "php artisan config:clear" first.';
        }
        $declared = strtolower(trim($declaredEndpoint));
        if ($declared === '') {
            return 'DB_DEV_ENDPOINT is not set in .env. Set it to the development database endpoint ID (ep-…) or host.';
        }
        $host = self::host($connection);
        if ($host === '') {
            return 'The database host could not be determined.';
        }
        if ($host !== $declared && ! str_starts_with($host, $declared.'.') && ! str_starts_with($host, $declared.'-pooler.')) {
            return 'The database host does not belong to DB_DEV_ENDPOINT (the declared development database).';
        }

        return null;
    }

    /** @param  array<string, mixed>|null  $connection */
    private static function host(?array $connection): string
    {
        if (! $connection) {
            return '';
        }
        $parsed = (new ConfigurationUrlParser)->parseConfiguration($connection);

        return strtolower((string) ($parsed['host'] ?? ''));
    }
}
