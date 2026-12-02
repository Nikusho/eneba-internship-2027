<?php

namespace Database\Seeders;

use App\Catalog\BannerManifest;
use App\Models\Banner;
use App\Models\HomeBlock;
use Illuminate\Database\Seeder;

/**
 * Homepage layout and banner content (docs/HOMEPAGE.md). Repeatable: blocks are matched by type,
 * banners by slug. Banner artwork comes from public/banners/manifest.json; a banner without
 * artwork shows our gradient fallback. Headlines and links were checked against the demo catalog.
 */
class HomepageSeeder extends Seeder
{
    public function run(): void
    {
        $blocks = [
            ['type' => HomeBlock::TYPE_BANNER, 'title' => 'Featured', 'position' => 1, 'settings' => null],
            ['type' => HomeBlock::TYPE_BEST_SELLERS, 'title' => 'Best sellers', 'position' => 2, 'settings' => ['limit' => 10, 'days' => 30, 'see_all_url' => '/store?sort=bestselling']],
            ['type' => HomeBlock::TYPE_DEALS, 'title' => 'Top deals', 'position' => 3, 'settings' => ['limit' => 10, 'see_all_url' => '/store?sort=price_asc']],
        ];
        foreach ($blocks as $block) {
            HomeBlock::updateOrCreate(['type' => $block['type']], $block + ['is_active' => true]);
        }

        $artwork = BannerManifest::load();
        $banners = [
            // Hero carousel. Winter sale: switch the link to the discount filter once it exists (docs/PROGRESS.md).
            ['slug' => 'winter-deals', 'placement' => 'hero', 'position' => 1, 'eyebrow' => 'Winter sale', 'title' => 'Winter deals are here',
                'subtitle' => 'Save up to 60% on hand-picked games.', 'cta_label' => 'Browse deals', 'cta_url' => '/store?sort=price_asc&in_stock=1'],
            ['slug' => 'new-releases', 'placement' => 'hero', 'position' => 2, 'eyebrow' => 'New releases', 'title' => 'The newest releases',
                'subtitle' => 'Recently released games, newest first.', 'cta_label' => 'See what’s new', 'cta_url' => '/store?sort=newest'],
            ['slug' => 'best-sellers', 'placement' => 'hero', 'position' => 3, 'eyebrow' => 'Trending', 'title' => 'Best sellers',
                'subtitle' => 'The games players buy most.', 'cta_label' => 'Shop best sellers', 'cta_url' => '/store?sort=bestselling'],
            ['slug' => 'rpg-adventures', 'placement' => 'hero', 'position' => 4, 'eyebrow' => 'Role-playing', 'title' => 'Epic RPG adventures',
                'subtitle' => 'Lose yourself in vast worlds.', 'cta_label' => 'Explore RPGs', 'cta_url' => '/store?genre[]=rpg'],
            // Secondary banners
            ['slug' => 'indie-gems', 'placement' => 'side', 'position' => 1, 'eyebrow' => null, 'title' => 'Indie gems',
                'subtitle' => 'Small studios, big adventures.', 'cta_label' => 'Explore', 'cta_url' => '/store?genre[]=indie'],
            ['slug' => 'racing-games', 'placement' => 'side', 'position' => 2, 'eyebrow' => null, 'title' => 'Racing games',
                'subtitle' => 'Feel the speed.', 'cta_label' => 'Explore', 'cta_url' => '/store?genre[]=racing'],
        ];
        foreach ($banners as $banner) {
            $image = $artwork[$banner['slug']] ?? ['image_url' => null, 'image_variants' => null, 'image_license' => 'placeholder', 'image_source_url' => null];
            unset($image['placement']);
            Banner::updateOrCreate(['slug' => $banner['slug']], $banner + $image + ['is_active' => true]);
        }
    }
}
