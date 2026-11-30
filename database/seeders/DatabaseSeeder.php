<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

/**
 * Demo data: catalog, homepage content and synthetic purchase history.
 * Safe to run repeatedly (see each seeder). Everything is fictional apart from game titles,
 * publishers, developers and release dates.
 */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            CatalogSeeder::class,
            HomepageSeeder::class,
            DemoOrderSeeder::class,
        ]);
    }
}
