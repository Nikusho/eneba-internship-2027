<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Browser-test fixture (docs/TESTING.md § Browser tests): make sure every active offer has at least
 * --min available demo keys, so suites that buy keys don't depend on how much earlier runs bought.
 * It only ADDS fictional available keys (deterministic DEMO-… codes); it never resets, deletes or
 * changes sold keys, orders, offers or prices. Local development only: it refuses to run anywhere else.
 */
class EnsureTestStock extends Command
{
    protected $signature = 'e2e:stock {--min=10 : Minimum available keys per active offer}';

    protected $description = 'Local only: top up available demo keys for the browser test suites';

    public function handle(): int
    {
        if (! app()->environment('local')) {
            $this->error('Refused: e2e:stock only runs in the local environment (APP_ENV=local).');

            return self::FAILURE;
        }
        $min = max(1, min(50, (int) $this->option('min')));

        $offers = DB::table('offers')
            ->join('products', 'products.id', '=', 'offers.product_id')
            ->where('offers.is_active', true)->where('products.is_active', true)
            ->select('offers.id')
            ->selectSub(fn ($q) => $q->from('product_keys')->whereColumn('product_keys.offer_id', 'offers.id')->where('status', 'available')->selectRaw('count(*)'), 'available')
            ->get();

        $added = 0;
        $now = now();
        foreach ($offers as $offer) {
            $missing = $min - (int) $offer->available;
            for ($n = 0; $missing > 0 && $n < 10000; $n++) {
                $hash = strtoupper(sha1("e2e-stock|{$offer->id}|{$n}"));
                $code = 'DEMO-'.substr($hash, 0, 4).'-'.substr($hash, 4, 4).'-'.substr($hash, 8, 4);
                $inserted = DB::table('product_keys')->insertOrIgnore([
                    'offer_id' => $offer->id, 'code' => $code, 'status' => 'available', 'created_at' => $now, 'updated_at' => $now,
                ]);
                $missing -= $inserted;
                $added += $inserted;
            }
        }

        $this->info("Active offers: {$offers->count()}. Added {$added} available demo keys (minimum {$min} per offer).");

        return self::SUCCESS;
    }
}
