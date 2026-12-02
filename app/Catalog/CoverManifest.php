<?php

namespace App\Catalog;

use RuntimeException;

/**
 * Reads public/covers/manifest.json, written by `npm run covers` (docs/ARTWORK.md).
 *
 * Returns the image columns for each listed product slug. Used by CatalogSeeder (dev and test)
 * and by `php artisan covers:sync` (targeted updates, e.g. production). Throws on anything
 * malformed, so a bad manifest can never write half-valid URLs.
 */
final class CoverManifest
{
    public const URL_PREFIX = '/covers/';

    private const FILE_PATTERN = '/^[a-z0-9]+(?:-[a-z0-9]+)*\.[0-9a-f]{8}\.webp$/';

    public static function defaultPath(): string
    {
        return public_path('covers/manifest.json');
    }

    /**
     * @param  bool  $checkFiles  also require every listed image to exist next to the manifest
     * @return array<string, array{cover_image_url: string, image_license: string, image_source_url: null}> keyed by product slug
     */
    public static function load(?string $path = null, bool $checkFiles = false): array
    {
        $path ??= self::defaultPath();
        if (! is_file($path)) {
            throw new RuntimeException("Cover manifest not found: {$path}");
        }

        $manifest = json_decode((string) file_get_contents($path), true);
        if (! is_array($manifest) || ! is_array($manifest['covers'] ?? null)) {
            throw new RuntimeException('Cover manifest is not valid JSON with a "covers" object.');
        }

        $license = $manifest['license'] ?? null;
        if (! is_string($license) || $license === '' || mb_strlen($license) > 100) {
            throw new RuntimeException('Cover manifest needs a "license" of 1 to 100 characters.');
        }

        $products = [];
        foreach ($manifest['covers'] as $key => $cover) {
            $file = $cover['file'] ?? null;
            $slugs = $cover['slugs'] ?? null;
            if (! is_string($file) || ! preg_match(self::FILE_PATTERN, $file)) {
                throw new RuntimeException("Cover \"{$key}\" has an invalid file name.");
            }
            if ($checkFiles && ! is_file(dirname($path).DIRECTORY_SEPARATOR.$file)) {
                throw new RuntimeException("Cover file missing: {$file}");
            }
            if (! is_array($slugs) || $slugs === []) {
                throw new RuntimeException("Cover \"{$key}\" lists no products.");
            }
            foreach ($slugs as $slug) {
                if (! is_string($slug) || $slug === '') {
                    throw new RuntimeException("Cover \"{$key}\" has an invalid product slug.");
                }
                if (isset($products[$slug])) {
                    throw new RuntimeException("Product {$slug} is listed under more than one cover.");
                }
                $products[$slug] = [
                    'cover_image_url' => self::URL_PREFIX.$file,
                    'image_license' => $license,
                    'image_source_url' => null,
                ];
            }
        }

        return $products;
    }
}
