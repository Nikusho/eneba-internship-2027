<?php

namespace App\Console\Commands;

use App\Catalog\CoverManifest;
use Illuminate\Console\Command;
use Illuminate\Console\ConfirmableTrait;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Applies public/covers/manifest.json to existing products without re-seeding (docs/ARTWORK.md).
 *
 * Only image columns change; nothing else is touched. Listed slugs get their manifest image. Products
 * that are no longer listed but still point into /covers/ (a cover that was withdrawn) are reset to the
 * placeholder; any other image URL is left alone. Refuses the whole update if the manifest is invalid,
 * an image file is missing, or a slug doesn't exist. Runs in one transaction and is idempotent: a
 * second run reports nothing to change.
 */
class SyncCovers extends Command
{
    use ConfirmableTrait;

    protected $signature = 'covers:sync
        {--dry-run : List the changes without writing anything}
        {--manifest= : Manifest path (default: public/covers/manifest.json)}
        {--force : Skip the confirmation prompt in production}';

    protected $description = 'Update product cover images from the covers manifest';

    private const COLUMNS = ['cover_image_url', 'image_license', 'image_source_url'];

    private const PLACEHOLDER = ['cover_image_url' => null, 'image_license' => 'placeholder', 'image_source_url' => null];

    public function handle(): int
    {
        try {
            $covers = CoverManifest::load($this->option('manifest') ?: null, checkFiles: true);
        } catch (RuntimeException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        $current = DB::table('products')->whereIn('slug', array_keys($covers))
            ->get(['slug', ...self::COLUMNS])->keyBy('slug');

        $unknown = array_values(array_diff(array_keys($covers), $current->keys()->all()));
        if ($unknown !== []) {
            $this->error('Unknown product slugs, nothing changed: '.implode(', ', $unknown));

            return self::FAILURE;
        }

        $changes = [];
        foreach ($covers as $slug => $image) {
            $row = $current[$slug];
            if (array_any(self::COLUMNS, fn ($column) => $row->{$column} !== $image[$column])) {
                $changes[$slug] = ['from' => $row->cover_image_url, 'image' => $image];
            }
        }

        // Withdrawn covers: unlisted products still pointing at a generated cover file.
        $withdrawn = DB::table('products')->whereNotIn('slug', array_keys($covers))
            ->where('cover_image_url', 'like', '/covers/%')->orderBy('slug')->get(['slug', 'cover_image_url']);
        foreach ($withdrawn as $row) {
            $changes[$row->slug] = ['from' => $row->cover_image_url, 'image' => self::PLACEHOLDER];
        }

        $this->line(sprintf('%d products in the manifest, %d to update (%d reset to the placeholder).', count($covers), count($changes), $withdrawn->count()));
        if ($changes !== []) {
            $this->table(['Product', 'Current cover', 'New cover'], array_map(
                fn ($slug, $change) => [$slug, $change['from'] ?? '(placeholder)', $change['image']['cover_image_url'] ?? '(placeholder)'],
                array_keys($changes), $changes,
            ));
        }

        if ($this->option('dry-run')) {
            $this->info('Dry run: nothing was written.');

            return self::SUCCESS;
        }
        if ($changes === []) {
            $this->info('Covers are already up to date.');

            return self::SUCCESS;
        }
        if (! $this->confirmToProceed()) {
            return self::FAILURE;
        }

        DB::transaction(function () use ($changes) {
            $now = now();
            foreach ($changes as $slug => $change) {
                DB::table('products')->where('slug', $slug)->update($change['image'] + ['updated_at' => $now]);
            }
        });

        $this->info(sprintf('Updated %d products.', count($changes)));

        return self::SUCCESS;
    }
}
