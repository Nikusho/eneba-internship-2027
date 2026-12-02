<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Targeted update of seller profile fields (docs/SELLERS.md) from data/catalog.php, for production:
 * only rating, reviews_count, is_verified, member_since and about of existing sellers, matched by
 * slug. No other table is touched, so products, offers, keys and orders stay exactly as they are.
 *
 *   php artisan db:seed --class=SellerProfileSeeder
 */
class SellerProfileSeeder extends Seeder
{
    public function run(): void
    {
        $sellers = (require __DIR__.'/data/catalog.php')['sellers'];

        DB::transaction(function () use ($sellers) {
            foreach ($sellers as $seller) {
                DB::table('sellers')->where('slug', $seller['slug'])->update([
                    'rating' => $seller['rating'],
                    'reviews_count' => $seller['reviews_count'],
                    'is_verified' => $seller['is_verified'],
                    'member_since' => $seller['member_since'],
                    'about' => $seller['about'],
                    'updated_at' => now(),
                ]);
            }
        });
    }
}
