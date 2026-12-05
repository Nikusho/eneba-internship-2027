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

    /**
     * Devices whose stored name or display position differs from the data file, independently of any
     * product links: slug => [[current name, current position] or null if missing, [name, position]].
     * Positions are 1, 2, 3… in the data file's order.
     *
     * @return array<string, array{0: array{0: string, 1: int}|null, 1: array{0: string, 1: int}}>
     */
    public static function deviceChanges(): array
    {
        $stored = DB::table('devices')->get(['slug', 'name', 'position'])->keyBy('slug');

        $changes = [];
        $position = 0;
        foreach (self::data()['devices'] as $slug => $name) {
            $position++;
            $current = $stored->get($slug);
            $before = $current ? [$current->name, (int) $current->position] : null;
            if ($before !== [$name, $position]) {
                $changes[$slug] = [$before, [$name, $position]];
            }
        }

        return $changes;
    }

    /**
     * Write the differing devices and replace the changed products' links, in one transaction.
     * Nothing is written when both are already correct.
     *
     * @return array{devices: int, products: int} the number of devices and products changed
     */
    public static function sync(): array
    {
        $data = self::data();
        foreach ($data['products'] as $slug => $devices) {
            if ($unknown = array_diff($devices, array_keys($data['devices']))) {
                throw new RuntimeException("{$slug}: unknown devices ".implode(', ', $unknown));
            }
        }
        $deviceChanges = self::deviceChanges();
        $changes = self::changes();
        if ($deviceChanges === [] && $changes === []) {
            return ['devices' => 0, 'products' => 0];
        }

        DB::transaction(function () use ($deviceChanges, $changes) {
            $now = now();
            // A plain loop: the old arrow function incremented a copy of the counter, so every device got position 1.
            $rows = [];
            foreach ($deviceChanges as $slug => [, [$name, $position]]) {
                $rows[] = ['slug' => $slug, 'name' => $name, 'position' => $position, 'created_at' => $now, 'updated_at' => $now];
            }
            if ($rows !== []) {
                DB::table('devices')->upsert($rows, ['slug'], ['name', 'position', 'updated_at']);
            }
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

        return ['devices' => count($deviceChanges), 'products' => count($changes)];
    }
}
