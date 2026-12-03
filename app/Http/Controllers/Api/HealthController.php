<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Throwable;

/**
 * Reports whether the app can reach its database and whether the Postgres
 * extensions that search depends on are available. Used for local checks and
 * as Render's health check.
 */
class HealthController extends Controller
{
    private const REQUIRED_EXTENSIONS = ['pg_trgm', 'unaccent'];

    /**
     * Public answer: only `status` (ok / degraded, 200 / 503), so the endpoint doesn't describe the
     * environment, database driver or extensions to anyone who asks (docs/AUTH.md § Security headers).
     * The details are added only in the local environment, for development checks.
     */
    public function __invoke(): JsonResponse
    {
        $database = $this->checkDatabase();
        $body = ['status' => $database['ok'] ? 'ok' : 'degraded'];
        if (app()->environment('local')) {
            $body += ['app' => config('app.name'), 'environment' => app()->environment(), 'database' => $database];
        }

        return response()->json($body, $database['ok'] ? 200 : 503);
    }

    /** @return array<string, mixed> */
    private function checkDatabase(): array
    {
        try {
            $connection = DB::connection();
            $connection->select('select 1');
        } catch (Throwable) {
            // Never expose connection details or credentials in the response.
            return ['ok' => false, 'error' => 'Database connection failed'];
        }

        if ($connection->getDriverName() !== 'pgsql') {
            return ['ok' => false, 'driver' => $connection->getDriverName(), 'error' => 'PostgreSQL is required'];
        }

        $rows = $connection->select(
            'select name, installed_version from pg_available_extensions where name = any(?)',
            ['{'.implode(',', self::REQUIRED_EXTENSIONS).'}'],
        );

        $extensions = [];
        foreach (self::REQUIRED_EXTENSIONS as $name) {
            $row = collect($rows)->firstWhere('name', $name);
            $extensions[$name] = match (true) {
                $row === null => 'unavailable',
                $row->installed_version === null => 'available',
                default => 'installed',
            };
        }

        return [
            'ok' => ! in_array('unavailable', $extensions, true),
            'driver' => 'pgsql',
            'extensions' => $extensions,
        ];
    }
}
