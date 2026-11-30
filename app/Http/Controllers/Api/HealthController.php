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

    public function __invoke(): JsonResponse
    {
        $database = $this->checkDatabase();

        return response()->json([
            'status' => $database['ok'] ? 'ok' : 'degraded',
            'app' => config('app.name'),
            'environment' => app()->environment(),
            'database' => $database,
        ], $database['ok'] ? 200 : 503);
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
