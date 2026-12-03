<?php

namespace App\Console\Commands;

use App\Support\DevelopmentDatabaseGuard;
use Database\Seeders\CatalogSeeder;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Browser-test fixture (docs/TESTING.md § Browser tests): make sure every active offer has at least
 * --min available demo keys, so suites that buy keys don't depend on how much earlier runs bought.
 *
 * Products whose seed profile is `out` (no stock by design) or `low` (1–2 keys by design) are left as
 * the catalogue intends; any keys this command added to them earlier are removed again (only its own
 * deterministic codes, and only while still available). It never resets or deletes seeded keys and never
 * changes sold keys, orders, offers or prices. Local development only: it refuses to run anywhere else.
 */
class EnsureTestStock extends Command
{
    protected $signature = 'e2e:stock {--min=10 : Minimum available keys per active offer}';

    protected $description = 'Local only: top up available demo keys for the browser test suites';

    private const MAX_GENERATED = 200; // codes per offer this command may ever create

    public function handle(DevelopmentDatabaseGuard $guard): int
    {
        // Writes data: only on the declared development database (APP_ENV=local, .env, DB_DEV_ENDPOINT matching).
        if ($reason = $guard->reason()) {
            $this->error("Refused: {$reason} e2e:stock only writes to the declared development database (docs/TESTING.md).");

            return self::FAILURE;
        }
        $min = max(1, min(50, (int) $this->option('min')));
        $keep = $this->slugsWithIntendedLowStock();

        $offers = DB::table('offers')
            ->join('products', 'products.id', '=', 'offers.product_id')
            ->where('offers.is_active', true)->where('products.is_active', true)
            ->select('offers.id', 'products.slug')
            ->selectSub(fn ($q) => $q->from('product_keys')->whereColumn('product_keys.offer_id', 'offers.id')->where('status', 'available')->selectRaw('count(*)'), 'available')
            ->get();

        $added = 0;
        $removed = 0;
        $now = now();
        foreach ($offers as $offer) {
            if (in_array($offer->slug, $keep, true)) {
                // Keep the intended "out of stock" / "low stock" state: undo only our own unsold keys.
                $removed += DB::table('product_keys')->where('offer_id', $offer->id)->where('status', 'available')
                    ->whereIn('code', array_map(fn ($n) => self::code($offer->id, $n), range(0, self::MAX_GENERATED - 1)))->delete();

                continue;
            }
            $missing = $min - (int) $offer->available;
            for ($n = 0; $missing > 0 && $n < self::MAX_GENERATED; $n++) {
                $inserted = DB::table('product_keys')->insertOrIgnore([
                    'offer_id' => $offer->id, 'code' => self::code($offer->id, $n), 'status' => 'available', 'created_at' => $now, 'updated_at' => $now,
                ]);
                $missing -= $inserted;
                $added += $inserted;
            }
        }

        $this->info("Active offers: {$offers->count()}. Added {$added} available demo keys (minimum {$min} per offer); "
            .'left '.count($keep)." out-of-stock / low-stock products as designed (removed {$removed} earlier test keys).");

        return self::SUCCESS;
    }

    /** Deterministic fictional code, in the seeded format. */
    public static function code(int $offerId, int $n): string
    {
        $hash = strtoupper(sha1("e2e-stock|{$offerId}|{$n}"));

        return 'DEMO-'.substr($hash, 0, 4).'-'.substr($hash, 4, 4).'-'.substr($hash, 8, 4);
    }

    /** @return list<string> product slugs whose seed profile is `out` or `low` */
    private function slugsWithIntendedLowStock(): array
    {
        $data = require database_path('seeders/data/catalog.php');
        $codes = array_column($data['regions'], 'code', 'slug');
        $slugs = [];
        foreach ($data['products'] as $row) {
            if (in_array($row[8] ?? null, ['out', 'low'], true)) {
                $slugs[] = CatalogSeeder::productSlug($row[0], $row[1], $codes[$row[2]]);
            }
        }

        return $slugs;
    }
}
