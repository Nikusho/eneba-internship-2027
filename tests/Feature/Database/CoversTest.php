<?php

namespace Tests\Feature\Database;

use App\Catalog\CoverManifest;
use App\Models\Offer;
use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\TestCase;

/** Product cover artwork: the committed files, the manifest, the seeder and `covers:sync` (docs/ARTWORK.md). */
class CoversTest extends TestCase
{
    use RefreshDatabase;

    private const ELDEN = ['elden-ring-steam-global', 'elden-ring-playstation-eu'];

    /** Covers withdrawn after the IP review (docs/ARTWORK.md); these products show the placeholder. */
    private const WITHDRAWN = [
        'gran-turismo-7', 'the-legend-of-zelda-tears-of-the-kingdom', 'pokemon-scarlet', 'pokemon-violet',
        'hogwarts-legacy', 'ea-sports-fc-25', 'hollow-knight', 'okami-hd', 'halo-infinite', 'god-of-war-ragnarok',
        'horizon-forbidden-west', 'super-mario-bros-wonder', 'mario-kart-8-deluxe', 'the-witcher-3-wild-hunt',
        'assassins-creed-mirage', 'hades',
    ];

    private ?string $tempDir = null;

    protected function tearDown(): void
    {
        if ($this->tempDir) {
            File::deleteDirectory($this->tempDir);
        }
        parent::tearDown();
    }

    // ---- files and manifest -------------------------------------------------------------------

    public function test_every_listed_cover_is_a_450x600_webp_and_no_unlisted_files_are_shipped(): void
    {
        $urls = array_unique(array_column(CoverManifest::load(checkFiles: true), 'cover_image_url'));
        $this->assertCount(18, $urls);

        foreach ($urls as $url) {
            $size = getimagesize(public_path($url));
            $this->assertSame([450, 600, 'image/webp'], [$size[0], $size[1], $size['mime']], $url);
            $this->assertLessThan(120 * 1024, filesize(public_path($url)), "{$url} is unexpectedly large");
        }

        $shipped = array_map(fn ($f) => CoverManifest::URL_PREFIX.$f->getFilename(), File::files(public_path('covers')));
        $this->assertEqualsCanonicalizing([...$urls, '/covers/manifest.json'], $shipped);
    }

    public function test_withdrawn_covers_are_neither_listed_nor_shipped(): void
    {
        $listed = json_decode(File::get(base_path('scripts/covers.json')), true)['covers'];
        $files = array_map(fn ($f) => $f->getFilename(), File::files(public_path('covers')));

        foreach (self::WITHDRAWN as $key) {
            $this->assertArrayNotHasKey($key, $listed);
            $this->assertSame([], array_values(array_filter($files, fn ($file) => str_starts_with($file, $key.'.'))), $key);
        }
    }

    public function test_the_manifest_only_lists_seeded_products(): void
    {
        $slugs = array_keys(CoverManifest::load());

        $this->assertSame(count($slugs), Product::whereIn('slug', $slugs)->count());
    }

    /** @return array<string, array{string}> */
    public static function invalidManifests(): array
    {
        $ok = ['file' => 'elden-ring.0123abcd.webp', 'slugs' => ['a']];

        return [
            'not json' => ['{'],
            'no covers' => [json_encode(['license' => 'x'])],
            'no license' => [json_encode(['covers' => ['k' => $ok]])],
            'license too long' => [json_encode(['license' => str_repeat('x', 101), 'covers' => ['k' => $ok]])],
            'path in file name' => [json_encode(['license' => 'x', 'covers' => ['k' => ['file' => '../.env', 'slugs' => ['a']]]])],
            'unhashed file name' => [json_encode(['license' => 'x', 'covers' => ['k' => ['file' => 'elden-ring.webp', 'slugs' => ['a']]]])],
            'no products' => [json_encode(['license' => 'x', 'covers' => ['k' => ['file' => $ok['file'], 'slugs' => []]]])],
            'product listed twice' => [json_encode(['license' => 'x', 'covers' => ['k' => $ok, 'j' => $ok]])],
        ];
    }

    #[DataProvider('invalidManifests')]
    public function test_invalid_manifests_are_rejected(string $json): void
    {
        $this->expectException(RuntimeException::class);

        CoverManifest::load($this->writeManifest($json));
    }

    // ---- seeder and API -----------------------------------------------------------------------

    public function test_seeded_products_use_the_manifest_and_unlisted_products_keep_the_placeholder(): void
    {
        $covers = CoverManifest::load();

        foreach (Product::where('is_active', true)->get() as $product) {
            $expected = $covers[$product->slug] ?? ['cover_image_url' => null, 'image_license' => 'placeholder'];
            $this->assertSame($expected['cover_image_url'], $product->cover_image_url, $product->slug);
            $this->assertSame($expected['image_license'], $product->image_license, $product->slug);
        }

        // Both Elden Ring platforms share one cover.
        $elden = Product::whereIn('slug', self::ELDEN)->pluck('cover_image_url')->unique();
        $this->assertCount(1, $elden);
        $this->assertStringStartsWith('/covers/elden-ring.', $elden->first());

        // Products of withdrawn covers (both Witcher 3 editions included) keep the placeholder.
        $withdrawn = Product::where(fn ($q) => array_map(fn ($key) => $q->orWhere('slug', 'like', $key.'-%'), self::WITHDRAWN))->get();
        $this->assertCount(17, $withdrawn);
        foreach ($withdrawn as $product) {
            $this->assertSame([null, 'placeholder'], [$product->cover_image_url, $product->image_license], $product->slug);
        }

        // The delisted product isn't in the manifest.
        $halo = Product::where('slug', 'halo-the-master-chief-collection-xbox-global')->firstOrFail();
        $this->assertSame([null, 'placeholder'], [$halo->cover_image_url, $halo->image_license]);
    }

    public function test_listings_details_search_and_cart_return_the_cover(): void
    {
        $url = CoverManifest::load()['elden-ring-steam-global']['cover_image_url'];
        $offer = Offer::whereHas('product', fn ($q) => $q->where('slug', 'elden-ring-steam-global'))->where('is_active', true)->firstOrFail();

        $listing = collect($this->getJson('/api/products?q=elden&per_page=48')->assertOk()->json('data'))->firstWhere('slug', 'elden-ring-steam-global');
        $this->assertSame($url, $listing['cover_image_url']);
        $this->getJson('/api/products/elden-ring-steam-global')->assertOk()->assertJsonPath('data.cover_image_url', $url);
        $this->assertContains($url, $this->getJson('/api/search/suggest?q=elden')->assertOk()->json('data.*.cover_image_url'));
        $this->postJson('/api/cart/quote', ['items' => [['offer_id' => $offer->id, 'quantity' => 1]]])
            ->assertOk()->assertJsonPath('data.lines.0.product.cover_image_url', $url);
    }

    // ---- covers:sync --------------------------------------------------------------------------

    public function test_dry_run_lists_the_changes_and_writes_nothing(): void
    {
        $this->resetToPlaceholder(self::ELDEN);

        $this->artisan('covers:sync', ['--dry-run' => true])
            ->expectsOutputToContain('2 to update')
            ->expectsOutputToContain('elden-ring-steam-global')
            ->expectsOutputToContain('Dry run: nothing was written.')
            ->assertSuccessful();

        $this->assertSame([null], Product::whereIn('slug', self::ELDEN)->pluck('cover_image_url')->unique()->values()->all());
    }

    public function test_sync_updates_only_the_image_columns_of_listed_products_and_is_idempotent(): void
    {
        $this->resetToPlaceholder(self::ELDEN);
        DB::table('products')->where('slug', 'elden-ring-steam-global')->update(['title' => 'Edited title']);
        DB::table('products')->where('slug', 'halo-the-master-chief-collection-xbox-global')->update(['cover_image_url' => '/custom.webp']);
        $before = DB::table('products')->whereNotIn('slug', self::ELDEN)->orderBy('id')->get()->toArray();

        $this->artisan('covers:sync')->expectsOutputToContain('Updated 2 products.')->assertSuccessful();

        $expected = CoverManifest::load()['elden-ring-steam-global'];
        foreach (Product::whereIn('slug', self::ELDEN)->get() as $product) {
            $this->assertSame($expected, $product->only(array_keys($expected)));
        }
        $this->assertSame('Edited title', Product::where('slug', 'elden-ring-steam-global')->value('title'));
        $this->assertEquals($before, DB::table('products')->whereNotIn('slug', self::ELDEN)->orderBy('id')->get()->toArray());

        $this->artisan('covers:sync')->expectsOutputToContain('Covers are already up to date.')->assertSuccessful();
    }

    public function test_sync_resets_withdrawn_covers_to_the_placeholder_and_leaves_other_urls_alone(): void
    {
        // A product still pointing at a withdrawn cover file, and one with an unrelated custom URL.
        DB::table('products')->where('slug', 'hollow-knight-steam-global')
            ->update(['cover_image_url' => '/covers/hollow-knight.11588a1e.webp', 'image_license' => 'AI-generated']);
        DB::table('products')->where('slug', 'halo-the-master-chief-collection-xbox-global')->update(['cover_image_url' => '/custom.webp']);
        $before = DB::table('products')->where('slug', '!=', 'hollow-knight-steam-global')->orderBy('id')->get()->toArray();

        $this->artisan('covers:sync', ['--dry-run' => true])
            ->expectsOutputToContain('1 to update (1 reset to the placeholder)')
            ->expectsOutputToContain('hollow-knight-steam-global')
            ->assertSuccessful();
        $this->assertSame('/covers/hollow-knight.11588a1e.webp', Product::where('slug', 'hollow-knight-steam-global')->value('cover_image_url'));

        $this->artisan('covers:sync')->expectsOutputToContain('Updated 1 products.')->assertSuccessful();

        $product = Product::where('slug', 'hollow-knight-steam-global')->firstOrFail();
        $this->assertSame([null, 'placeholder', null], [$product->cover_image_url, $product->image_license, $product->image_source_url]);
        $this->assertEquals($before, DB::table('products')->where('slug', '!=', 'hollow-knight-steam-global')->orderBy('id')->get()->toArray());
        $this->artisan('covers:sync')->expectsOutputToContain('Covers are already up to date.')->assertSuccessful();
    }

    public function test_sync_refuses_unknown_slugs_and_changes_nothing(): void
    {
        $this->resetToPlaceholder(self::ELDEN);
        $manifest = $this->writeManifestWithRealFile(['elden-ring-steam-global', 'no-such-product']);

        $this->artisan('covers:sync', ['--manifest' => $manifest])
            ->expectsOutputToContain('Unknown product slugs, nothing changed: no-such-product')
            ->assertFailed();

        $this->assertNull(Product::where('slug', 'elden-ring-steam-global')->value('cover_image_url'));
    }

    public function test_sync_refuses_a_manifest_whose_image_file_is_missing(): void
    {
        $manifest = $this->writeManifest(json_encode(['license' => 'x', 'covers' => [
            'elden-ring' => ['file' => 'elden-ring.0123abcd.webp', 'slugs' => ['elden-ring-steam-global']],
        ]]));

        $this->artisan('covers:sync', ['--manifest' => $manifest])
            ->expectsOutputToContain('Cover file missing: elden-ring.0123abcd.webp')
            ->assertFailed();
    }

    // ---- helpers ------------------------------------------------------------------------------

    /** @param list<string> $slugs */
    private function resetToPlaceholder(array $slugs): void
    {
        DB::table('products')->whereIn('slug', $slugs)
            ->update(['cover_image_url' => null, 'image_license' => 'placeholder', 'image_source_url' => null]);
    }

    private function writeManifest(string $json): string
    {
        $this->tempDir ??= sys_get_temp_dir().DIRECTORY_SEPARATOR.'covers-test-'.bin2hex(random_bytes(6));
        File::ensureDirectoryExists($this->tempDir);
        File::put($this->tempDir.DIRECTORY_SEPARATOR.'manifest.json', $json);

        return $this->tempDir.DIRECTORY_SEPARATOR.'manifest.json';
    }

    /** @param list<string> $slugs */
    private function writeManifestWithRealFile(array $slugs): string
    {
        $file = basename(CoverManifest::load()['elden-ring-steam-global']['cover_image_url']);
        $manifest = $this->writeManifest(json_encode(['license' => 'x', 'covers' => ['elden-ring' => ['file' => $file, 'slugs' => $slugs]]]));
        File::copy(public_path('covers/'.$file), $this->tempDir.DIRECTORY_SEPARATOR.$file);

        return $manifest;
    }
}
