<?php

namespace App\Catalog;

use App\Models\SystemRequirement;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Applies database/seeders/data/product_details.php (docs/PRODUCT_DETAILS.md): descriptions,
 * features and console details on the listed products, and their system requirements. It writes
 * ONLY products.description, products.features, products.console_details and the
 * system_requirements table; offers, keys, orders and every other product column are untouched.
 * Safe for production (`php artisan catalog:sync-details`). Idempotent.
 */
final class ProductDetails
{
    /** @return array{products: array<string, string>, games: array<string, array{description: string, features: list<string>}>, requirements: array<string, array<string, array<string, array<string, ?string>>>>, console: array<string, list<array{label: string, value: string}>>} */
    public static function data(): array
    {
        return require database_path('seeders/data/product_details.php');
    }

    /**
     * Desired state per listed product slug.
     *
     * @return array<string, array{description: string, features: list<string>, console_details: ?list<array{label: string, value: string}>, requirements: list<array<string, ?string>>}>
     */
    public static function desired(): array
    {
        $data = self::data();
        $desired = [];
        foreach ($data['products'] as $slug => $game) {
            if (! isset($data['games'][$game])) {
                throw new RuntimeException("{$slug}: unknown game {$game}");
            }
            $rows = [];
            foreach ($data['requirements'][$slug] ?? [] as $platform => $tiers) {
                foreach ($tiers as $tier => $fields) {
                    if (! in_array($platform, SystemRequirement::PLATFORMS, true) || ! in_array($tier, SystemRequirement::TIERS, true)) {
                        throw new RuntimeException("{$slug}: invalid requirement {$platform}/{$tier}");
                    }
                    $row = ['platform' => $platform, 'tier' => $tier];
                    foreach (SystemRequirement::FIELDS as $field) {
                        $row[$field] = $fields[$field] ?? null;
                    }
                    $rows[] = $row;
                }
            }
            $desired[$slug] = [
                'description' => $data['games'][$game]['description'],
                'features' => $data['games'][$game]['features'],
                'console_details' => $data['console'][$slug] ?? null,
                'requirements' => $rows,
            ];
        }

        return $desired;
    }

    /** Slugs of listed products whose stored details differ from the data file. @return list<string> */
    public static function changes(): array
    {
        $desired = self::desired();
        $products = DB::table('products')->whereIn('slug', array_keys($desired))->get(['id', 'slug', 'description', 'features', 'console_details'])->keyBy('slug');
        $unknown = array_diff(array_keys($desired), $products->keys()->all());
        if ($unknown !== []) {
            throw new RuntimeException('Unknown product slugs: '.implode(', ', $unknown));
        }
        $stored = DB::table('system_requirements')->whereIn('product_id', $products->pluck('id'))
            ->orderBy('platform')->orderBy('tier')
            ->get(array_merge(['product_id', 'platform', 'tier'], SystemRequirement::FIELDS))
            ->groupBy('product_id');

        $changed = [];
        foreach ($desired as $slug => $want) {
            $product = $products[$slug];
            $rows = collect($stored[$product->id] ?? [])->map(fn ($r) => array_diff_key((array) $r, ['product_id' => 1]))->values()->all();
            $wantRows = collect($want['requirements'])->sortBy(fn ($r) => $r['platform'].'/'.$r['tier'])->values()->all();
            if ($product->description !== $want['description']
                || json_decode($product->features ?? 'null', true) !== $want['features']
                || json_decode($product->console_details ?? 'null', true) !== $want['console_details']
                || $rows !== $wantRows) {
                $changed[] = $slug;
            }
        }

        return $changed;
    }

    /** Apply the data file in one transaction. Returns the number of products changed. */
    public static function sync(): int
    {
        $desired = self::desired();
        $changed = self::changes();
        if ($changed === []) {
            return 0;
        }

        DB::transaction(function () use ($desired, $changed) {
            $now = now();
            $ids = DB::table('products')->whereIn('slug', $changed)->pluck('id', 'slug');
            foreach ($changed as $slug) {
                $want = $desired[$slug];
                DB::table('products')->where('id', $ids[$slug])->update([
                    'description' => $want['description'],
                    'features' => json_encode($want['features'], JSON_UNESCAPED_UNICODE),
                    'console_details' => $want['console_details'] === null ? null : json_encode($want['console_details'], JSON_UNESCAPED_UNICODE),
                    'updated_at' => $now,
                ]);
            }
            DB::table('system_requirements')->whereIn('product_id', $ids->values())->delete();
            $rows = [];
            foreach ($changed as $slug) {
                foreach ($desired[$slug]['requirements'] as $row) {
                    $rows[] = $row + ['product_id' => $ids[$slug], 'created_at' => $now, 'updated_at' => $now];
                }
            }
            if ($rows !== []) {
                DB::table('system_requirements')->insert($rows);
            }
        });

        return count($changed);
    }
}
