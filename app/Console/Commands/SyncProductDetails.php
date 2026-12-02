<?php

namespace App\Console\Commands;

use App\Catalog\ProductDetails;
use Illuminate\Console\Command;
use Illuminate\Console\ConfirmableTrait;
use RuntimeException;

/**
 * Targeted update of product details (docs/PRODUCT_DETAILS.md): only products.description,
 * features, console_details and the system_requirements table change. Offers, keys and orders
 * are never touched.
 */
class SyncProductDetails extends Command
{
    use ConfirmableTrait;

    protected $signature = 'catalog:sync-details
        {--dry-run : List the products that would change without writing anything}
        {--force : Skip the confirmation prompt in production}';

    protected $description = 'Update product descriptions, features, console details and system requirements from database/seeders/data/product_details.php';

    public function handle(): int
    {
        try {
            $changes = ProductDetails::changes();
        } catch (RuntimeException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        $this->line(sprintf('%d products listed, %d to update.', count(ProductDetails::data()['products']), count($changes)));
        foreach ($changes as $slug) {
            $this->line("  {$slug}");
        }
        if ($this->option('dry-run')) {
            $this->info('Dry run: nothing was written.');

            return self::SUCCESS;
        }
        if (! $this->confirmToProceed()) {
            return self::FAILURE;
        }

        $updated = ProductDetails::sync();
        $this->info($updated === 0 ? 'Product details are already up to date.' : "Updated {$updated} products.");

        return self::SUCCESS;
    }
}
