<?php

/*
 * Demo catalog. Game titles, publishers, developers and release dates are factual references;
 * descriptions are our own short summaries. Covers are original AI-generated artwork applied from
 * public/covers/manifest.json (docs/ARTWORK.md); unlisted products keep a placeholder. Sellers,
 * prices, stock and keys are fictional.
 *
 * `title` is the game/edition name only. Platform and region live in their own columns,
 * so searching "witch" can't match every "Nintendo Switch" listing.
 *
 * profile: how offers are generated (CatalogSeeder::offersFor):
 *   deal     2–4 sellers, 35–60% below retail
 *   normal   2–4 sellers, 5–25% below retail
 *   premium  2–3 sellers, 0–10% below retail (recent releases)
 *   single   exactly one seller
 *   low      only one offer has stock, and only 1–2 keys
 *   out      offers exist, but no stock at all
 */

return [
    'platforms' => [
        ['slug' => 'steam', 'name' => 'Steam'],
        ['slug' => 'playstation', 'name' => 'PlayStation Network'],
        ['slug' => 'xbox', 'name' => 'Xbox Live'],
        ['slug' => 'nintendo-eshop', 'name' => 'Nintendo eShop'],
        ['slug' => 'ea-app', 'name' => 'EA app'],
        ['slug' => 'ubisoft-connect', 'name' => 'Ubisoft Connect'],
    ],

    'regions' => [
        ['slug' => 'global', 'code' => 'GLOBAL', 'name' => 'Global'],
        ['slug' => 'europe', 'code' => 'EU', 'name' => 'Europe'],
        ['slug' => 'north-america', 'code' => 'NA', 'name' => 'North America'],
        ['slug' => 'united-kingdom', 'code' => 'UK', 'name' => 'United Kingdom'],
    ],

    'genres' => [
        ['slug' => 'action', 'name' => 'Action'],
        ['slug' => 'adventure', 'name' => 'Adventure'],
        ['slug' => 'rpg', 'name' => 'RPG'],
        ['slug' => 'shooter', 'name' => 'Shooter'],
        ['slug' => 'strategy', 'name' => 'Strategy'],
        ['slug' => 'simulation', 'name' => 'Simulation'],
        ['slug' => 'sports', 'name' => 'Sports'],
        ['slug' => 'racing', 'name' => 'Racing'],
        ['slug' => 'platformer', 'name' => 'Platformer'],
        ['slug' => 'indie', 'name' => 'Indie'],
        ['slug' => 'open-world', 'name' => 'Open World'],
        ['slug' => 'survival-horror', 'name' => 'Survival Horror'],
    ],

    // Fictional sellers.
    'sellers' => [
        // Review counts are kept in proportion to the demo's order history (docs/SELLERS.md).
        ['slug' => 'pixelvault', 'name' => 'PixelVault', 'rating' => 4.9, 'reviews_count' => 48, 'is_verified' => true, 'member_since' => '2019-03-14',
            'about' => 'Fast, reliable keys for PC and console. Every code is checked before it is listed.'],
        ['slug' => 'keyharbor', 'name' => 'KeyHarbor', 'rating' => 4.7, 'reviews_count' => 36, 'is_verified' => true, 'member_since' => '2020-06-02',
            'about' => 'A wide range of PC and console keys at fair prices, delivered instantly.'],
        ['slug' => 'nordickeys', 'name' => 'NordicKeys', 'rating' => 4.8, 'reviews_count' => 29, 'is_verified' => true, 'member_since' => '2021-01-19',
            'about' => 'Region-checked keys with clear activation details for every listing.'],
        ['slug' => 'lootlane', 'name' => 'LootLane', 'rating' => 4.4, 'reviews_count' => 17, 'is_verified' => false, 'member_since' => '2022-09-08',
            'about' => 'Indie favourites and big releases, with weekly price drops.'],
        ['slug' => 'budgetbytes', 'name' => 'BudgetBytes', 'rating' => 3.9, 'reviews_count' => 12, 'is_verified' => false, 'member_since' => '2023-11-27',
            'about' => 'Budget-friendly keys for players who like a bargain.'],
    ],

    // [title, platform, region, genres, publisher, developer, release date, retail EUR, profile, options]
    'products' => [
        ['Elden Ring', 'steam', 'global', ['action', 'rpg', 'open-world'], 'Bandai Namco Entertainment', 'FromSoftware', '2022-02-25', 59.99, 'normal'],
        ['Elden Ring', 'playstation', 'europe', ['action', 'rpg', 'open-world'], 'Bandai Namco Entertainment', 'FromSoftware', '2022-02-25', 69.99, 'normal'],
        ['Cyberpunk 2077', 'steam', 'global', ['action', 'rpg', 'open-world'], 'CD PROJEKT RED', 'CD PROJEKT RED', '2020-12-10', 59.99, 'deal'],
        ['Cyberpunk 2077', 'xbox', 'north-america', ['action', 'rpg', 'open-world'], 'CD PROJEKT RED', 'CD PROJEKT RED', '2020-12-10', 59.99, 'deal'],
        ['The Witcher 3: Wild Hunt', 'steam', 'global', ['rpg', 'open-world'], 'CD PROJEKT RED', 'CD PROJEKT RED', '2015-05-19', 29.99, 'deal'],
        ['The Witcher 3: Wild Hunt – Complete Edition', 'steam', 'global', ['rpg', 'open-world'], 'CD PROJEKT RED', 'CD PROJEKT RED', '2016-08-30', 49.99, 'normal'],
        ["Baldur's Gate 3", 'steam', 'global', ['rpg', 'strategy'], 'Larian Studios', 'Larian Studios', '2023-08-03', 59.99, 'premium'],
        ['Red Dead Redemption 2', 'steam', 'global', ['action', 'adventure', 'open-world'], 'Rockstar Games', 'Rockstar Studios', '2019-11-05', 59.99, 'deal'],
        ['Grand Theft Auto V', 'steam', 'global', ['action', 'open-world'], 'Rockstar Games', 'Rockstar North', '2015-04-14', 29.99, 'deal'],
        ['Hogwarts Legacy', 'steam', 'global', ['action', 'rpg', 'open-world'], 'Warner Bros. Games', 'Avalanche Software', '2023-02-10', 59.99, 'normal'],
        ['Stardew Valley', 'steam', 'global', ['simulation', 'indie', 'rpg'], 'ConcernedApe', 'ConcernedApe', '2016-02-26', 13.99, 'normal'],
        ['Hollow Knight', 'steam', 'global', ['action', 'platformer', 'indie'], 'Team Cherry', 'Team Cherry', '2017-02-24', 14.79, 'normal'],
        ['Hades', 'steam', 'global', ['action', 'indie', 'rpg'], 'Supergiant Games', 'Supergiant Games', '2020-09-17', 24.50, 'deal'],
        ['Celeste', 'steam', 'global', ['platformer', 'indie'], 'Maddy Makes Games', 'Maddy Makes Games', '2018-01-25', 19.99, 'single'],
        ['Ōkami HD', 'steam', 'global', ['action', 'adventure'], 'Capcom', 'Capcom', '2017-12-12', 19.99, 'single'],
        ['Resident Evil 4', 'steam', 'global', ['action', 'survival-horror'], 'Capcom', 'Capcom', '2023-03-24', 39.99, 'deal'],
        ['Sekiro: Shadows Die Twice', 'steam', 'global', ['action', 'adventure'], 'Activision', 'FromSoftware', '2019-03-22', 59.99, 'normal'],
        ['Cities: Skylines II', 'steam', 'global', ['simulation', 'strategy'], 'Paradox Interactive', 'Colossal Order', '2023-10-24', 49.99, 'out'],
        ["Sid Meier's Civilization VI", 'steam', 'global', ['strategy'], '2K', 'Firaxis Games', '2016-10-21', 59.99, 'deal'],
        ['Forza Horizon 5', 'xbox', 'global', ['racing', 'open-world', 'sports'], 'Xbox Game Studios', 'Playground Games', '2021-11-09', 59.99, 'normal'],
        ['Halo Infinite', 'xbox', 'global', ['shooter', 'action'], 'Xbox Game Studios', '343 Industries', '2021-12-08', 59.99, 'deal'],
        ['Starfield', 'xbox', 'global', ['rpg', 'open-world'], 'Bethesda Softworks', 'Bethesda Game Studios', '2023-09-06', 69.99, 'normal', ['inactive_offer' => true]],
        ['God of War Ragnarök', 'playstation', 'europe', ['action', 'adventure'], 'Sony Interactive Entertainment', 'Santa Monica Studio', '2022-11-09', 79.99, 'normal'],
        ["Marvel's Spider-Man 2", 'playstation', 'north-america', ['action', 'adventure', 'open-world'], 'Sony Interactive Entertainment', 'Insomniac Games', '2023-10-20', 79.99, 'low'],
        ['Horizon Forbidden West', 'playstation', 'europe', ['action', 'rpg', 'open-world'], 'Sony Interactive Entertainment', 'Guerrilla Games', '2022-02-18', 79.99, 'deal'],
        ['Gran Turismo 7', 'playstation', 'europe', ['racing', 'simulation'], 'Sony Interactive Entertainment', 'Polyphony Digital', '2022-03-04', 79.99, 'normal'],
        ['Pokémon Scarlet', 'nintendo-eshop', 'europe', ['rpg', 'adventure'], 'Nintendo', 'Game Freak', '2022-11-18', 59.99, 'normal'],
        ['Pokémon Violet', 'nintendo-eshop', 'europe', ['rpg', 'adventure'], 'Nintendo', 'Game Freak', '2022-11-18', 59.99, 'low'],
        ['The Legend of Zelda: Tears of the Kingdom', 'nintendo-eshop', 'europe', ['action', 'adventure', 'open-world'], 'Nintendo', 'Nintendo EPD', '2023-05-12', 69.99, 'premium'],
        ['Super Mario Bros. Wonder', 'nintendo-eshop', 'europe', ['platformer'], 'Nintendo', 'Nintendo EPD', '2023-10-20', 59.99, 'single'],
        ['Mario Kart 8 Deluxe', 'nintendo-eshop', 'united-kingdom', ['racing'], 'Nintendo', 'Nintendo EPD', '2017-04-28', 59.99, 'normal'],
        ['Animal Crossing: New Horizons', 'nintendo-eshop', 'north-america', ['simulation'], 'Nintendo', 'Nintendo EPD', '2020-03-20', 59.99, 'out'],
        ['EA Sports FC 25', 'ea-app', 'global', ['sports'], 'Electronic Arts', 'EA Vancouver', '2024-09-27', 69.99, 'deal'],
        ['Battlefield 2042', 'ea-app', 'global', ['shooter', 'action'], 'Electronic Arts', 'DICE', '2021-11-19', 59.99, 'deal'],
        ["Assassin's Creed Mirage", 'ubisoft-connect', 'europe', ['action', 'adventure', 'open-world'], 'Ubisoft', 'Ubisoft Bordeaux', '2023-10-05', 49.99, 'normal', ['inactive_offer' => true]],
        ['Far Cry 6', 'ubisoft-connect', 'europe', ['shooter', 'action', 'open-world'], 'Ubisoft', 'Ubisoft Toronto', '2021-10-07', 59.99, 'deal'],
        ["Tom Clancy's Rainbow Six Siege", 'ubisoft-connect', 'global', ['shooter'], 'Ubisoft', 'Ubisoft Montreal', '2015-12-01', 19.99, 'normal'],
        // Delisted: stays in the database (for order history) but is hidden from the catalog.
        ['Halo: The Master Chief Collection', 'xbox', 'global', ['shooter', 'action'], 'Xbox Game Studios', '343 Industries', '2019-12-03', 39.99, 'normal', ['active' => false]],
    ],
];
