<?php

namespace App\Catalog;

use RuntimeException;

/**
 * Reads public/banners/manifest.json, written by `npm run banners` (docs/HOMEPAGE.md § Banner artwork).
 * Returns the image columns for each banner slug. Throws on anything malformed.
 */
final class BannerManifest
{
    public const URL_PREFIX = '/banners/';

    private const FILE_PATTERN = '/^[a-z0-9]+(?:-[a-z0-9]+)*-(?:wide|narrow)-\d{2,4}\.[0-9a-f]{8}\.webp$/';

    public static function defaultPath(): string
    {
        return public_path('banners/manifest.json');
    }

    /**
     * @return array<string, array{placement: string, image_url: string, image_variants: list<array{url: string, width: int, height: int, crop: string}>, image_license: string, image_source_url: null}>
     */
    public static function load(?string $path = null): array
    {
        $path ??= self::defaultPath();
        if (! is_file($path)) {
            throw new RuntimeException("Banner manifest not found: {$path}");
        }
        $manifest = json_decode((string) file_get_contents($path), true);
        if (! is_array($manifest) || ! is_array($manifest['banners'] ?? null)) {
            throw new RuntimeException('Banner manifest is not valid JSON with a "banners" object.');
        }
        $license = $manifest['license'] ?? null;
        if (! is_string($license) || $license === '' || mb_strlen($license) > 100) {
            throw new RuntimeException('Banner manifest needs a "license" of 1 to 100 characters.');
        }

        $banners = [];
        foreach ($manifest['banners'] as $slug => $banner) {
            $placement = $banner['placement'] ?? null;
            if (! in_array($placement, ['hero', 'side'], true)) {
                throw new RuntimeException("Banner \"{$slug}\" has an invalid placement.");
            }
            $variants = [];
            foreach ($banner['variants'] ?? [] as $v) {
                if (! is_string($v['file'] ?? null) || ! preg_match(self::FILE_PATTERN, $v['file'])
                    || ! is_int($v['width'] ?? null) || ! is_int($v['height'] ?? null) || ! in_array($v['crop'] ?? null, ['wide', 'narrow'], true)) {
                    throw new RuntimeException("Banner \"{$slug}\" has an invalid image variant.");
                }
                $variants[] = ['url' => self::URL_PREFIX.$v['file'], 'width' => $v['width'], 'height' => $v['height'], 'crop' => $v['crop']];
            }
            $wide = array_values(array_filter($variants, fn ($v) => $v['crop'] === 'wide'));
            if ($wide === []) {
                throw new RuntimeException("Banner \"{$slug}\" has no wide image.");
            }
            usort($wide, fn ($a, $b) => $b['width'] <=> $a['width']);

            $banners[$slug] = [
                'placement' => $placement,
                'image_url' => $wide[0]['url'],
                'image_variants' => $variants,
                'image_license' => $license,
                'image_source_url' => null,
            ];
        }

        return $banners;
    }
}
