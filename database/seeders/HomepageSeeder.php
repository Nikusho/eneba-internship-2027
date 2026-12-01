<?php

namespace Database\Seeders;

use App\Models\Banner;
use App\Models\HomeBlock;
use Illuminate\Database\Seeder;

/**
 * Homepage layout and banner content. Repeatable: rows are matched by block type / banner title.
 * Banner images are placeholders until the authorised assets are reviewed.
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

        $banners = [
            ['title' => 'Winter deals are here', 'subtitle' => 'Save up to 60% on hand-picked games.', 'cta_label' => 'Browse deals', 'cta_url' => '/store?sort=price_asc', 'position' => 1],
            ['title' => 'New on the marketplace', 'subtitle' => 'The latest releases from verified sellers.', 'cta_label' => 'See what\'s new', 'cta_url' => '/store?sort=newest', 'position' => 2],
            ['title' => 'Indie gems', 'subtitle' => 'Small studios, big adventures.', 'cta_label' => 'Explore indie', 'cta_url' => '/store?genre[]=indie', 'position' => 3],
        ];
        foreach ($banners as $banner) {
            Banner::updateOrCreate(['title' => $banner['title']], $banner + [
                'image_url' => null, 'image_source_url' => null, 'image_license' => 'placeholder', 'is_active' => true,
            ]);
        }
    }
}
