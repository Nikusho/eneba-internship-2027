<?php

/*
 * Device compatibility per product edition (docs/COMPATIBILITY.md). Every entry was checked on
 * 2 December 2026 against the official store or publisher page listed in `sources`, never inferred
 * from the activation platform alone. Devices that couldn't be confirmed are left out.
 * Applied by App\Catalog\Compatibility (CatalogSeeder and `php artisan compatibility:sync`).
 */
return [
    // slug => name, in display order (PC systems, then consoles)
    'devices' => [
        'windows' => 'Windows',
        'macos' => 'macOS',
        'linux' => 'Linux',
        'ps4' => 'PS4',
        'ps5' => 'PS5',
        'xbox-one' => 'Xbox One',
        'xbox-series' => 'Xbox Series X|S',
        'switch' => 'Nintendo Switch',
    ],

    // product slug => [device slugs]
    'products' => [
        // Steam: the System Requirements tabs (Windows / macOS / SteamOS + Linux) on store.steampowered.com
        'elden-ring-steam-global' => ['windows'],
        'cyberpunk-2077-steam-global' => ['windows', 'macos'], // macOS tab: Apple processor
        'the-witcher-3-wild-hunt-steam-global' => ['windows'],
        'the-witcher-3-wild-hunt-complete-edition-steam-global' => ['windows'],
        'baldurs-gate-3-steam-global' => ['windows', 'macos'],
        'red-dead-redemption-2-steam-global' => ['windows'],
        'grand-theft-auto-v-steam-global' => ['windows'],
        'hogwarts-legacy-steam-global' => ['windows'],
        'stardew-valley-steam-global' => ['windows', 'macos', 'linux'],
        'hollow-knight-steam-global' => ['windows', 'macos', 'linux'],
        'hades-steam-global' => ['windows', 'macos'],
        'celeste-steam-global' => ['windows', 'macos', 'linux'],
        'okami-hd-steam-global' => ['windows'],
        'resident-evil-4-steam-global' => ['windows'],
        'sekiro-shadows-die-twice-steam-global' => ['windows'],
        'cities-skylines-ii-steam-global' => ['windows'],
        'sid-meiers-civilization-vi-steam-global' => ['windows', 'macos', 'linux'],

        // EA app / Ubisoft Connect: PC versions; OS from the official PC system requirements
        'ea-sports-fc-25-ea-app-global' => ['windows'],
        'battlefield-2042-ea-app-global' => ['windows'],
        'assassins-creed-mirage-ubisoft-connect-eu' => ['windows'],
        'far-cry-6-ubisoft-connect-eu' => ['windows'],
        'tom-clancys-rainbow-six-siege-ubisoft-connect-global' => ['windows'],

        // PlayStation: playstation.com game pages ("Platform: …"); the PS4 & PS5 standard editions
        'elden-ring-playstation-eu' => ['ps4', 'ps5'],
        'god-of-war-ragnarok-playstation-eu' => ['ps4', 'ps5'],
        'marvels-spider-man-2-playstation-na' => ['ps5'],
        'horizon-forbidden-west-playstation-eu' => ['ps4', 'ps5'],
        'gran-turismo-7-playstation-eu' => ['ps4', 'ps5'],

        // Xbox: xbox.com store pages ("Play with" list); Xbox Play Anywhere titles include Windows PC
        'cyberpunk-2077-xbox-na' => ['windows', 'xbox-one', 'xbox-series'],
        'forza-horizon-5-xbox-global' => ['windows', 'xbox-one', 'xbox-series'],
        'halo-infinite-xbox-global' => ['windows', 'xbox-one', 'xbox-series'],
        'starfield-xbox-global' => ['windows', 'xbox-series'],
        'halo-the-master-chief-collection-xbox-global' => ['xbox-one', 'xbox-series'], // console listing; PC is a separate product

        // Nintendo eShop: nintendo.com store pages ("System: Nintendo Switch")
        'pokemon-scarlet-nintendo-eshop-eu' => ['switch'],
        'pokemon-violet-nintendo-eshop-eu' => ['switch'],
        'the-legend-of-zelda-tears-of-the-kingdom-nintendo-eshop-eu' => ['switch'],
        'super-mario-bros-wonder-nintendo-eshop-eu' => ['switch'],
        'mario-kart-8-deluxe-nintendo-eshop-uk' => ['switch'],
        'animal-crossing-new-horizons-nintendo-eshop-na' => ['switch'],
    ],

    // Which devices each activation platform can ever list (a guard against data mistakes, tested).
    'allowed' => [
        'steam' => ['windows', 'macos', 'linux'],
        'ea-app' => ['windows'],
        'ubisoft-connect' => ['windows'],
        'playstation' => ['ps4', 'ps5'],
        'xbox' => ['windows', 'xbox-one', 'xbox-series'],
        'nintendo-eshop' => ['switch'],
    ],
];
