<?php

namespace App\Catalog;

use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Applies database/seeders/data/compatibility.php to the database (docs/COMPATIBILITY.md):
 * upserts the devices, then replaces the device links of every listed product. It touches ONLY
 * the `devices` and `product_device` tables, never products, offers, keys or orders, so it is
 * safe to run on production (`php artisan compatibility:sync`). Products not in the file keep
 * no links, so nothing unverified is ever shown.
 */
final class Compatibility
{
    /** @return array{devices: array<string, string>, products: array<string, list<string>>, allowed: array<string, list<string>>} */
    public static function data(): array
    {
        return require database_path('seeders/data/compatibility.php');
    }

    /**
     * Products whose links would change: slug => [current device slugs, new device slugs].
     *
     * @return array<string, array{0: list<string>, 1: list<string>}>
     */
    public static function changes(): array
    {
        $data = self::data();
        $products = DB::table('products')->whereIn('slug', array_keys($data['products']))->pluck('id', 'slug');
        $unknown = array_diff(array_keys($data['products']), $products->keys()->all());
        if ($unknown !== []) {
            throw new RuntimeException('Unknown product slugs: '.implode(', ', $unknown));
        }
        $current = DB::table('product_device')->join('devices', 'devices.id', '=', 'product_device.device_id')
            ->whereIn('product_device.product_id', $products->values())
            ->select('product_device.product_id', 'devices.slug')->get()
            ->groupBy('product_id')->map(fn ($rows) => $rows->pluck('slug')->sort()->values()->all());

        $changes = [];
        foreach ($data['products'] as $slug => $devices) {
            $before = $current[$products[$slug]] ?? [];
            $after = collect($devices)->sort()->values()->all();
            if ($before !== $after) {
                $changes[$slug] = [$before, $after];
            }
        }

        return $changes;
    }

    /** Upsert devices and replace the listed products' links, in one transaction. Returns the number of products changed. */
    public static function sync(): int
    {
        $data = self::data();
        foreach ($data['products'] as $slug => $devices) {
            if ($unknown = array_diff($devices, array_keys($data['devices']))) {
                throw new RuntimeException("{$slug}: unknown devices ".implode(', ', $unknown));
            }
        }
        $changes = self::changes();

        DB::transaction(function () use ($data, $changes) {
            $now = now();
            $position = 0;
            DB::table('devices')->upsert(
                array_map(fn ($slug, $name) => ['slug' => $slug, 'name' => $name, 'position' => ++$position, 'created_at' => $now, 'updated_at' => $now], array_keys($data['devices']), $data['devices']),
                ['slug'],
                ['name', 'position', 'updated_at'],
            );
            if ($changes === []) {
                return;
            }
            $deviceIds = DB::table('devices')->pluck('id', 'slug');
            $productIds = DB::table('products')->whereIn('slug', array_keys($changes))->pluck('id', 'slug');
            DB::table('product_device')->whereIn('product_id', $productIds->values())->delete();
            $links = [];
            foreach ($changes as $slug => [, $devices]) {
                foreach ($devices as $device) {
                    $links[] = ['product_id' => $productIds[$slug], 'device_id' => $deviceIds[$device]];
                }
            }
            DB::table('product_device')->insert($links);
        });

        return count($changes);
    }
}
