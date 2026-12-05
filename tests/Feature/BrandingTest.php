<?php

namespace Tests\Feature;

use Tests\TestCase;

/** Nevio browser branding: title, metadata and our own icons (docs/DESIGN.md §7). */
class BrandingTest extends TestCase
{
    public function test_every_spa_page_has_the_nevio_title_metadata_icons_and_theme_colour(): void
    {
        foreach (['/', '/store', '/product/anything', '/no-such-page'] as $uri) {
            $this->get($uri)->assertOk()
                ->assertSee('<title>Nevio – Digital Games Marketplace</title>', false)
                ->assertSee('<meta name="description" content="Nevio: Unlock your next adventure. A demo game key marketplace built for an internship assignment; not affiliated with Eneba.">', false)
                ->assertSee('<meta name="application-name" content="Nevio">', false)
                ->assertSee('<meta name="apple-mobile-web-app-title" content="Nevio">', false)
                ->assertSee('<meta name="robots" content="noindex, nofollow">', false)
                ->assertSee('<link rel="icon" href="/favicon.ico" sizes="32x32">', false)
                ->assertSee('<link rel="icon" href="/favicon.svg" type="image/svg+xml">', false)
                ->assertSee('<link rel="apple-touch-icon" href="/apple-touch-icon.png">', false)
                ->assertSee('<meta name="theme-color" content="#4618ac">', false)
                ->assertDontSee('Marketplace Demo');
        }
    }

    public function test_the_icon_files_are_valid(): void
    {
        $svg = file_get_contents(public_path('favicon.svg'));
        $this->assertStringContainsString('viewBox="0 0 32 32"', $svg);
        $this->assertStringContainsString('#fad318', $svg); // palette: accent → highlight gradient
        $this->assertStringContainsString('#63e3c2', $svg);
        $this->assertStringContainsString('#1f0a4d', $svg); // the dark N, as in the header logo

        $ico = file_get_contents(public_path('favicon.ico'));
        $entries = unpack('vreserved/vtype/vcount', $ico);
        $this->assertSame([0, 1, 3], [$entries['reserved'], $entries['type'], $entries['count']]);
        $sizes = array_map(fn ($i) => ord($ico[6 + $i * 16]), range(0, 2));
        $this->assertSame([16, 32, 48], $sizes);

        $this->assertSame([180, 180], array_slice(getimagesize(public_path('apple-touch-icon.png')), 0, 2));
    }
}
