<?php

namespace Tests\Feature\Api;

use App\Catalog\BannerManifest;
use App\Models\Banner;
use Database\Seeders\HomepageSeeder;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

/** Homepage banners: content, placement, artwork and accuracy of the promotional copy (docs/HOMEPAGE.md). */
class BannersTest extends TestCase
{
    use RefreshDatabase;

    private const SEEDED = ['winter-deals', 'new-releases', 'best-sellers', 'rpg-adventures', 'indie-gems', 'racing-games'];

    /** @return array<string, array<string, mixed>> slug => banner as the API returns it */
    private function banners(): array
    {
        return collect($this->getJson('/api/home/banners')->assertOk()->json('data'))->keyBy('slug')->all();
    }

    public function test_four_hero_slides_and_two_side_banners_in_order_with_their_content(): void
    {
        $data = $this->getJson('/api/home/banners')->assertOk()->json('data');
        $hero = array_values(array_filter($data, fn ($b) => $b['placement'] === 'hero'));
        $side = array_values(array_filter($data, fn ($b) => $b['placement'] === 'side'));

        $this->assertSame(['winter-deals', 'new-releases', 'best-sellers', 'rpg-adventures'], array_column($hero, 'slug'));
        $this->assertSame(['indie-gems', 'racing-games'], array_column($side, 'slug'));
        $this->assertSame(
            ['Winter sale', 'Winter deals are here', 'Save up to 60% on hand-picked games.', 'Browse deals', '/store?sort=price_asc&in_stock=1'],
            [$hero[0]['eyebrow'], $hero[0]['title'], $hero[0]['subtitle'], $hero[0]['cta_label'], $hero[0]['cta_url']],
        );
        $this->assertSame(['id', 'slug', 'placement', 'eyebrow', 'title', 'subtitle', 'cta_label', 'cta_url', 'image'], array_keys($hero[0]));
    }

    public function test_hero_slides_have_wide_and_narrow_images_and_side_banners_wide_ones(): void
    {
        foreach ($this->banners() as $slug => $banner) {
            $crops = array_count_values(array_column($banner['image']['variants'], 'crop'));
            $expected = $banner['placement'] === 'hero' ? ['wide' => 3, 'narrow' => 2] : ['wide' => 2];
            $this->assertEquals($expected, $crops, $slug);
            $widest = collect($banner['image']['variants'])->where('crop', 'wide')->sortByDesc('width')->first();
            $this->assertSame($widest['url'], $banner['image']['url'], "{$slug}: url is the largest wide image");
        }
    }

    public function test_every_listed_image_exists_with_its_declared_size_and_nothing_unlisted_ships(): void
    {
        $urls = [];
        foreach (BannerManifest::load() as $slug => $banner) {
            foreach ($banner['image_variants'] as $v) {
                $size = getimagesize(public_path($v['url']));
                $this->assertSame([$v['width'], $v['height'], 'image/webp'], [$size[0], $size[1], $size['mime']], $v['url']);
                $ratio = $v['width'] / $v['height'];
                $expected = $v['crop'] === 'narrow' ? 4 / 3 : ($banner['placement'] === 'hero' ? 12 / 5 : 5 / 2);
                $this->assertEqualsWithDelta($expected, $ratio, 0.01, $v['url']);
                $urls[] = $v['url'];
            }
        }
        $shipped = array_map(fn ($f) => BannerManifest::URL_PREFIX.$f->getFilename(), File::files(public_path('banners')));
        $this->assertEqualsCanonicalizing([...$urls, '/banners/manifest.json'], $shipped);
    }

    public function test_a_banner_without_artwork_returns_no_image(): void
    {
        Banner::create(['slug' => 'plain', 'placement' => 'side', 'title' => 'Plain', 'position' => 9]);

        $this->assertNull($this->banners()['plain']['image']);
    }

    public function test_placement_and_slug_are_enforced_by_the_database(): void
    {
        try {
            DB::table('banners')->insert(['slug' => 'bad-placement', 'placement' => 'footer', 'title' => 'x']);
            $this->fail('An unknown placement must be refused.');
        } catch (QueryException $e) {
            $this->assertStringContainsString('banners_placement_valid', $e->getMessage());
        }
    }

    public function test_slugs_are_unique(): void
    {
        $this->expectException(QueryException::class);
        DB::table('banners')->insert(['slug' => 'winter-deals', 'placement' => 'hero', 'title' => 'Copy']);
    }

    public function test_seeding_again_changes_nothing_and_keeps_scheduling_in_the_database(): void
    {
        $before = DB::table('banners')->orderBy('id')->get(['id', 'slug', 'title', 'image_url'])->toArray();

        $this->seed(HomepageSeeder::class);

        $this->assertEquals($before, DB::table('banners')->orderBy('id')->get(['id', 'slug', 'title', 'image_url'])->toArray());
        $this->assertSame(count(self::SEEDED), Banner::whereIn('slug', self::SEEDED)->count(), 'one row per seeded banner');

        // Scheduling still applies to the seeded banners.
        Banner::where('slug', 'racing-games')->update(['ends_at' => now()->subMinute()]);
        $this->assertArrayNotHasKey('racing-games', $this->banners());
    }

    public function test_the_promotional_copy_matches_the_catalog(): void
    {
        $items = collect($this->getJson('/api/products?per_page=48&in_stock=1')->json('data'));

        // "Save up to 60%": no in-stock game is discounted more, and the best deal comes close.
        $best = $items->max('discount_percent');
        $this->assertLessThanOrEqual(60, $best);
        $this->assertGreaterThanOrEqual(55, $best);

        // Each genre banner leads to games of that genre.
        foreach (['rpg', 'indie', 'racing'] as $genre) {
            $this->assertGreaterThan(0, $this->getJson("/api/products?in_stock=1&genre[]={$genre}")->json('meta.total'), $genre);
        }
    }
}
