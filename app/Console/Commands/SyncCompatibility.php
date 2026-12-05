<?php

namespace App\Console\Commands;

use App\Catalog\Compatibility;
use Illuminate\Console\Command;
use Illuminate\Console\ConfirmableTrait;
use RuntimeException;

/**
 * Targeted update of device compatibility (docs/COMPATIBILITY.md): only the `devices` and
 * `product_device` tables change. Products, offers, keys and orders are never touched.
 */
class SyncCompatibility extends Command
{
    use ConfirmableTrait;

    protected $signature = 'compatibility:sync
        {--dry-run : List the changes without writing anything}
        {--force : Skip the confirmation prompt in production}';

    protected $description = 'Update product device compatibility from database/seeders/data/compatibility.php';

    public function handle(): int
    {
        try {
            $changes = Compatibility::changes();
            $deviceChanges = Compatibility::deviceChanges();
        } catch (RuntimeException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        // Devices are checked on their own, so a wrong name or position shows even when every link is correct.
        $this->line(sprintf('%d devices listed, %d to update.', count(Compatibility::data()['devices']), count($deviceChanges)));
        if ($deviceChanges !== []) {
            $show = fn (?array $device) => $device === null ? '(missing)' : "{$device[0]}, position {$device[1]}";
            $this->table(['Device', 'Current', 'New'], array_map(
                fn ($slug, $change) => [$slug, $show($change[0]), $show($change[1])],
                array_keys($deviceChanges), $deviceChanges,
            ));
        }
        $this->line(sprintf('%d products listed, %d to update.', count(Compatibility::data()['products']), count($changes)));
        if ($changes !== []) {
            $this->table(['Product', 'Current', 'New'], array_map(
                fn ($slug, $change) => [$slug, implode(', ', $change[0]) ?: '(none)', implode(', ', $change[1])],
                array_keys($changes), $changes,
            ));
        }
        if ($this->option('dry-run')) {
            $this->info('Dry run: nothing was written.');

            return self::SUCCESS;
        }
        if (! $this->confirmToProceed()) {
            return self::FAILURE;
        }

        try {
            $updated = Compatibility::sync();
        } catch (RuntimeException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }
        if ($updated['devices'] === 0 && $updated['products'] === 0) {
            $this->info('Compatibility is already up to date.');
        }
        if ($updated['devices'] > 0) {
            $this->info("Updated {$updated['devices']} devices.");
        }
        if ($updated['products'] > 0) {
            $this->info("Updated {$updated['products']} products.");
        }

        return self::SUCCESS;
    }
}
