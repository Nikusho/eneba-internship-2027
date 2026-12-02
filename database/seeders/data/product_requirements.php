<?php

/*
 * PC system requirements per product edition (docs/PRODUCT_DETAILS.md), copied from the official Steam
 * store listing of each game (Steam's appdetails data, English, checked 2 December 2026). Values are
 * kept as published (trademark symbols removed); notes are shortened from the listing's own notes.
 * Missing values stay null: nothing is estimated. Platforms appear only where the listing has them.
 * Xbox editions have none: xbox.com publishes no PC requirements for them.
 */
return [
    // Steam app 271590 (Grand Theft Auto V Legacy): https://store.steampowered.com/app/271590/
    'grand-theft-auto-v-steam-global' => [
        'windows' => [
            'minimum' => ['os' => 'Windows 10 64 Bit', 'processor' => 'Intel Core 2 Quad CPU Q6600 @ 2.40GHz (4 CPUs) / AMD Phenom 9850 Quad-Core Processor (4 CPUs) @ 2.5GHz', 'memory' => '4 GB RAM', 'graphics' => 'NVIDIA 9800 GT 1GB / AMD HD 4870 1GB (DX 10, 10.1, 11)', 'directx' => null, 'storage' => '125 GB available space', 'notes' => '64-bit processor and operating system required. Rockstar Games Social Club log-in and an internet connection required for installation, activation and online play'],
            'recommended' => ['os' => 'Windows 10 64 Bit', 'processor' => 'Intel Core i5 3470 @ 3.2GHz (4 CPUs) / AMD X8 FX-8350 @ 4GHz (8 CPUs)', 'memory' => '8 GB RAM', 'graphics' => 'NVIDIA GTX 660 2GB / AMD HD 7870 2GB', 'directx' => null, 'storage' => '125 GB available space', 'notes' => '64-bit processor and operating system required. Rockstar Games Social Club log-in and an internet connection required for installation, activation and online play'],
        ],
    ],
    // Steam app 289070 (Sid Meier’s Civilization VI): https://store.steampowered.com/app/289070/
    'sid-meiers-civilization-vi-steam-global' => [
        'windows' => [
            'minimum' => ['os' => 'Windows 7x64 / Windows 8.1x64 / Windows 10x64', 'processor' => 'Intel Core i3 2.5 Ghz or AMD Phenom II 2.6 Ghz or greater', 'memory' => '4 GB RAM', 'graphics' => '1 GB & AMD 5570 or nVidia 450 or Intel Integrated Graphics 530', 'directx' => 'Version 11', 'storage' => '17 GB available space', 'notes' => '64-bit processor and operating system required. One-time internet connection required for Steam activation'],
            'recommended' => ['os' => 'Windows 7x64 / Windows 8.1x64 / Windows 10x64', 'processor' => 'Fourth Generation Intel Core i5 2.5 Ghz or AMD FX8350 4.0 Ghz or greater', 'memory' => '8 GB RAM', 'graphics' => '2GB & AMD 7970 or nVidia 770 or greater', 'directx' => 'Version 11', 'storage' => '23 GB available space', 'notes' => '64-bit processor and operating system required'],
        ],
        'macos' => [
            'minimum' => ['os' => '10.14.6 (Mojave)', 'processor' => 'Intel Core i5 2.7Ghz', 'memory' => '6 GB RAM', 'graphics' => '1 GB GPU Minimum - GeForce 775M | Radeon HD 6970 | Intel Iris Pro', 'directx' => null, 'storage' => '17 GB available space', 'notes' => 'Mac and PC versions can briefly be out of sync after updates; Mac players can then only play with other Mac players'],
        ],
        'linux' => [
            'minimum' => ['os' => 'Ubuntu 16.04 (64bit)', 'processor' => 'Intel Core i3 530 or AMD A8-3870', 'memory' => '6 GB RAM', 'graphics' => '1 GB VRAM Minimum - NVIDIA GeForce 650', 'directx' => null, 'storage' => '17 GB available space', 'notes' => 'Some Intel i3 processors may need an extra 2 GB swap partition. ATI and Intel graphics chipsets are not supported on Linux'],
        ],
    ],
    // Steam app 292030 (The Witcher 3: Wild Hunt — Remastered): https://store.steampowered.com/app/292030/
    'the-witcher-3-wild-hunt-steam-global' => [
        'windows' => [
            'minimum' => ['os' => '64-bit Windows 11', 'processor' => 'Core i5-8400 / Ryzen 5 2600', 'memory' => '12 GB RAM', 'graphics' => 'GeForce GTX 1660 / Radeon RX 5500 XT 8GB / Arc A580', 'directx' => null, 'storage' => '60 GB available space (SSD)', 'notes' => '6 GB VRAM'],
            'recommended' => ['os' => '64-bit Windows 11', 'processor' => 'Intel Core i7 8700K / AMD Ryzen 5 3600X', 'memory' => '16 GB RAM', 'graphics' => 'RTX 2060 Super / AMD Radeon RX 6600 XT / Intel Arc B580', 'directx' => null, 'storage' => '60 GB available space (SSD)', 'notes' => '8 GB VRAM'],
        ],
    ],
    // Steam app 292030 (The Witcher 3: Wild Hunt — Remastered): https://store.steampowered.com/app/292030/
    'the-witcher-3-wild-hunt-complete-edition-steam-global' => [
        'windows' => [
            'minimum' => ['os' => '64-bit Windows 11', 'processor' => 'Core i5-8400 / Ryzen 5 2600', 'memory' => '12 GB RAM', 'graphics' => 'GeForce GTX 1660 / Radeon RX 5500 XT 8GB / Arc A580', 'directx' => null, 'storage' => '60 GB available space (SSD)', 'notes' => '6 GB VRAM'],
            'recommended' => ['os' => '64-bit Windows 11', 'processor' => 'Intel Core i7 8700K / AMD Ryzen 5 3600X', 'memory' => '16 GB RAM', 'graphics' => 'RTX 2060 Super / AMD Radeon RX 6600 XT / Intel Arc B580', 'directx' => null, 'storage' => '60 GB available space (SSD)', 'notes' => '8 GB VRAM'],
        ],
    ],
    // Steam app 359550 (Tom Clancy's Rainbow Six Siege): https://store.steampowered.com/app/359550/
    'tom-clancys-rainbow-six-siege-ubisoft-connect-global' => [
        'windows' => [
            'minimum' => ['os' => 'Windows 10, Windows 11 (64-bit versions)', 'processor' => 'AMD Ryzen 3 3100 / Intel i3-8100', 'memory' => '8 GB RAM', 'graphics' => 'Nvidia GTX 1650 4GB / AMD RX 5500XT 4GB / Intel ARC A380 6GB', 'directx' => 'Version 12', 'storage' => '65 GB available space', 'notes' => 'Broadband internet connection'],
            'recommended' => ['os' => 'Windows 11 (64-bit versions)', 'processor' => 'AMD Ryzen5 3600 / Intel i5-10400', 'memory' => '8 GB RAM', 'graphics' => 'NVIDIA RTX 2060 6GB / AMD RX 6600 8GB', 'directx' => 'Version 12', 'storage' => '65 GB available space', 'notes' => 'Broadband internet connection'],
        ],
    ],
    // Steam app 367520 (Hollow Knight): https://store.steampowered.com/app/367520/
    'hollow-knight-steam-global' => [
        'windows' => [
            'minimum' => ['os' => 'Windows 10 version 21H1 (build 19043) or newer', 'processor' => 'Intel Core i3-3240, AMD FX-4300', 'memory' => '4 GB RAM', 'graphics' => 'GeForce GTX 560 Ti (1GB), Radeon HD 7750 (1GB)', 'directx' => 'Version 10', 'storage' => '9 GB available space', 'notes' => '64-bit processor and operating system required'],
            'recommended' => ['os' => 'Windows 10 version 21H1 (build 19043) or newer', 'processor' => 'Intel Core i5-3470', 'memory' => '8 GB RAM', 'graphics' => 'GeForce GTX 1050 (2GB), Radeon R9 380 (2GB)', 'directx' => 'Version 10', 'storage' => '9 GB available space', 'notes' => '64-bit processor and operating system required'],
        ],
        'macos' => [
            'minimum' => ['os' => 'Big Sur 11 or newer', 'processor' => 'Intel Core i3', 'memory' => '4 GB RAM', 'graphics' => 'Metal capable Intel and AMD GPUs', 'directx' => null, 'storage' => '9 GB available space', 'notes' => null],
            'recommended' => ['os' => 'Big Sur 11 or newer', 'processor' => 'Intel Core i5, Apple M1', 'memory' => '8 GB RAM', 'graphics' => 'Metal capable Intel and AMD GPUs, Apple M1', 'directx' => null, 'storage' => '9 GB available space', 'notes' => null],
        ],
        'linux' => [
            'minimum' => ['os' => 'Ubuntu 22.04, Ubuntu 24.04 (64bit)', 'processor' => 'Intel Core i3-3240, AMD FX-4300', 'memory' => '4 GB RAM', 'graphics' => 'GeForce GTX 560 Ti (1GB), Radeon HD 7750 (1GB)', 'directx' => null, 'storage' => '9 GB available space', 'notes' => null],
            'recommended' => ['os' => 'Ubuntu 22.04, Ubuntu 24.04 (64bit)', 'processor' => 'Intel Core i5', 'memory' => '8 GB RAM', 'graphics' => 'GeForce GTX 1050 (2GB), Radeon R9 380 (2GB)', 'directx' => null, 'storage' => '9 GB available space', 'notes' => null],
        ],
    ],
    // Steam app 413150 (Stardew Valley): https://store.steampowered.com/app/413150/
    'stardew-valley-steam-global' => [
        'windows' => [
            'minimum' => ['os' => 'Windows Vista or greater', 'processor' => '2 Ghz', 'memory' => '2 GB RAM', 'graphics' => '256 mb video memory, shader model 3.0+', 'directx' => 'Version 10', 'storage' => '500 MB available space', 'notes' => null],
        ],
        'macos' => [
            'minimum' => ['os' => 'Mac OSX 10.10+', 'processor' => '2 Ghz', 'memory' => '2 GB RAM', 'graphics' => '256 mb video memory, OpenGL 2', 'directx' => null, 'storage' => '500 MB available space', 'notes' => null],
        ],
        'linux' => [
            'minimum' => ['os' => 'Ubuntu 12.04 LTS', 'processor' => '2 Ghz', 'memory' => '2 GB RAM', 'graphics' => '256 mb video memory, OpenGL 2', 'directx' => null, 'storage' => '500 MB available space', 'notes' => null],
        ],
    ],
    // Steam app 504230 (Celeste): https://store.steampowered.com/app/504230/
    'celeste-steam-global' => [
        'windows' => [
            'minimum' => ['os' => 'Windows 7 or newer', 'processor' => 'Intel Core i3 M380', 'memory' => '2 GB RAM', 'graphics' => 'Intel HD 4000', 'directx' => 'Version 10', 'storage' => '1200 MB available space', 'notes' => null],
        ],
        'macos' => [
            'minimum' => ['os' => 'Lion 10.7.5, 32/64-bit', 'processor' => 'Intel Core i3 M380', 'memory' => '2 GB RAM', 'graphics' => 'OpenGL 3.0+ (2.1 with ARB extensions acceptable)', 'directx' => null, 'storage' => '1200 MB available space', 'notes' => null],
        ],
        'linux' => [
            'minimum' => ['os' => 'glibc 2.17+, 32/64-bit', 'processor' => 'Intel Core i3 M380', 'memory' => '2 GB RAM', 'graphics' => 'OpenGL 3.0+ (2.1 with ARB extensions acceptable)', 'directx' => null, 'storage' => '1200 MB available space', 'notes' => null],
        ],
    ],
    // Steam app 587620 (Okami HD): https://store.steampowered.com/app/587620/
    'okami-hd-steam-global' => [
        'windows' => [
            'minimum' => ['os' => 'WINDOWS 10 (64-BIT Required)', 'processor' => 'Intel Core i5-2500,3.3GHz', 'memory' => '2 GB RAM', 'graphics' => 'NVIDIA GeForce GTX 470', 'directx' => 'Version 11', 'storage' => '34 GB available space', 'notes' => '64-bit processor and operating system required'],
            'recommended' => ['os' => 'WINDOWS 10 (64-BIT Required)', 'processor' => 'Intel Core i7 3770 3.4GHz', 'memory' => '8 GB RAM', 'graphics' => 'NVIDIA GeForce GTX 950', 'directx' => 'Version 11', 'storage' => '34 GB available space', 'notes' => '64-bit processor and operating system required'],
        ],
    ],
    // Steam app 814380 (Sekiro: Shadows Die Twice - GOTY Edition): https://store.steampowered.com/app/814380/
    'sekiro-shadows-die-twice-steam-global' => [
        'windows' => [
            'minimum' => ['os' => 'Windows 7 64-bit | Windows 8 64-bit | Windows 10 64-bit', 'processor' => 'Intel Core i3-2100 | AMD FX-6300', 'memory' => '4 GB RAM', 'graphics' => 'NVIDIA GeForce GTX 760 | AMD Radeon HD 7950', 'directx' => 'Version 11', 'storage' => '25 GB available space', 'notes' => 'Broadband internet connection'],
            'recommended' => ['os' => 'Windows 7 64-bit | Windows 8 64-bit | Windows 10 64-bit', 'processor' => 'Intel Core i5-2500K | AMD Ryzen 5 1400', 'memory' => '8 GB RAM', 'graphics' => 'NVIDIA GeForce GTX 970 | AMD Radeon RX 570', 'directx' => 'Version 11', 'storage' => '25 GB available space', 'notes' => 'Broadband internet connection'],
        ],
    ],
    // Steam app 949230 (Cities: Skylines II): https://store.steampowered.com/app/949230/
    'cities-skylines-ii-steam-global' => [
        'windows' => [
            'minimum' => ['os' => 'Windows 10 Home 64 Bit', 'processor' => 'Intel Core i7-6700K | AMD Ryzen 5 2600X', 'memory' => '8 GB RAM', 'graphics' => 'Nvidia GeForce GTX 970 (4 GB) | AMD Radeon RX 480 (8 GB)', 'directx' => null, 'storage' => '60 GB available space', 'notes' => '64-bit processor and operating system required'],
            'recommended' => ['os' => 'Windows 10 Home 64 Bit | Windows 11', 'processor' => 'Intel Core i5-12600K | AMD Ryzen 7 5800X', 'memory' => '16 GB RAM', 'graphics' => 'Nvidia GeForce RTX 3080 (10 GB) | AMD Radeon RX 6800 XT (16 GB)', 'directx' => null, 'storage' => '60 GB available space', 'notes' => '64-bit processor and operating system required'],
        ],
    ],
    // Steam app 990080 (Hogwarts Legacy): https://store.steampowered.com/app/990080/
    'hogwarts-legacy-steam-global' => [
        'windows' => [
            'minimum' => ['os' => '64-bit Windows 10', 'processor' => 'Intel Core i5-6600 (3.3Ghz) or AMD Ryzen 5 1400 (3.2Ghz)', 'memory' => '16 GB RAM', 'graphics' => 'NVIDIA GeForce GTX 960 4GB or AMD Radeon RX 470 4GB', 'directx' => 'Version 12', 'storage' => '85 GB available space', 'notes' => '64-bit processor and operating system required. SSD preferred, HDD supported. 720p at 30 fps, Low quality settings'],
            'recommended' => ['os' => '64-bit Windows 10', 'processor' => 'Intel Core i7-8700 (3.2Ghz) or AMD Ryzen 5 3600 (3.6 Ghz)', 'memory' => '16 GB RAM', 'graphics' => 'NVIDIA GeForce 1080 Ti or AMD Radeon RX 5700 XT or INTEL Arc A770', 'directx' => 'Version 12', 'storage' => '85 GB available space', 'notes' => '64-bit processor and operating system required. SSD. 1080p at 60 fps, High quality settings'],
        ],
    ],
    // Steam app 1086940 (Baldur's Gate 3): https://store.steampowered.com/app/1086940/
    'baldurs-gate-3-steam-global' => [
        'windows' => [
            'minimum' => ['os' => 'Windows 10 64-bit', 'processor' => 'Intel I5 4690 / AMD FX 8350 / Snapdragon X Elite', 'memory' => '8 GB RAM', 'graphics' => 'Nvidia GTX 970 / RX 480 / Intel Arc A380 / Qualcomm Adreno X1 (4GB+ of VRAM)', 'directx' => 'Version 11', 'storage' => '150 GB available space', 'notes' => '64-bit processor and operating system required. SSD required. 4 GB+ VRAM'],
            'recommended' => ['os' => 'Windows 10 64-bit', 'processor' => 'Intel i7 8700K / AMD r5 3600', 'memory' => '16 GB RAM', 'graphics' => 'Nvidia 2060 Super / RX 5700 XT / Intel Arc A580 (8GB+ of VRAM)', 'directx' => 'Version 11', 'storage' => '150 GB available space', 'notes' => '64-bit processor and operating system required. SSD required. 8 GB+ VRAM'],
        ],
        'macos' => [
            'minimum' => ['os' => 'macOS 14.7.1 or newer', 'processor' => 'Apple M1', 'memory' => '8 GB RAM', 'graphics' => 'Apple M1', 'directx' => null, 'storage' => '150 GB available space', 'notes' => 'SSD required. Runs on low to medium settings; split screen isn’t supported at acceptable performance'],
            'recommended' => ['os' => 'Latest macOS', 'processor' => 'Apple M1 Pro or better', 'memory' => '16 GB RAM', 'graphics' => 'Apple M1 Pro or better', 'directx' => null, 'storage' => '150 GB available space', 'notes' => 'SSD required. Runs on high or ultra settings'],
        ],
    ],
    // Steam app 1091500 (Cyberpunk 2077): https://store.steampowered.com/app/1091500/
    'cyberpunk-2077-steam-global' => [
        'windows' => [
            'minimum' => ['os' => '64-bit Windows 10', 'processor' => 'Core i7-6700 or Ryzen 5 1600', 'memory' => '12 GB RAM', 'graphics' => 'GeForce GTX 1060 6GB or Radeon RX 580 8GB or Arc A380', 'directx' => 'Version 12', 'storage' => '70 GB available space', 'notes' => '64-bit processor and operating system required. SSD required'],
            'recommended' => ['os' => '64-bit Windows 10', 'processor' => 'Core i7-12700 or Ryzen 7 7800X3D', 'memory' => '16 GB RAM', 'graphics' => 'GeForce RTX 2060 SUPER or Radeon RX 5700 XT or Arc A770', 'directx' => 'Version 12', 'storage' => '70 GB available space', 'notes' => '64-bit processor and operating system required. SSD required'],
        ],
        'macos' => [
            'minimum' => ['os' => 'macOS: 26.4 or later', 'processor' => 'M1', 'memory' => '16 GB RAM', 'graphics' => null, 'directx' => null, 'storage' => '80 GB available space', 'notes' => 'Requires a Mac with an Apple processor'],
            'recommended' => ['os' => 'macOS: 26.4 or later', 'processor' => 'M3 Pro', 'memory' => '18 GB RAM', 'graphics' => null, 'directx' => null, 'storage' => '80 GB available space', 'notes' => 'Requires a Mac with an Apple processor'],
        ],
    ],
    // Steam app 1145360 (Hades): https://store.steampowered.com/app/1145360/
    'hades-steam-global' => [
        'windows' => [
            'minimum' => ['os' => 'Windows 7 SP1', 'processor' => 'Dual Core 2.4 GHz', 'memory' => '4 GB RAM', 'graphics' => '1GB VRAM / DirectX 10+ support', 'directx' => null, 'storage' => '15 GB available space', 'notes' => null],
            'recommended' => ['os' => 'Windows 7 SP1', 'processor' => 'Dual Core 3.0 GHz+', 'memory' => '8 GB RAM', 'graphics' => '2GB VRAM / DirectX 10+ support', 'directx' => null, 'storage' => '20 GB available space', 'notes' => null],
        ],
        'macos' => [
            'minimum' => ['os' => '10.13.6+', 'processor' => 'Dual Core 2.4GHz', 'memory' => '4 GB RAM', 'graphics' => 'Intel HD 5000 (must support Metal API)', 'directx' => null, 'storage' => '15 GB available space', 'notes' => 'MacBook Air, MacBook Pro, iMac and Mac mini (late 2012 or newer), Mac Pro (late 2013 or newer), MacBook (2015 or newer)'],
            'recommended' => ['os' => 'macOS 10.14+', 'processor' => 'Quad Core 3.0 GHz+', 'memory' => '8 GB RAM', 'graphics' => 'Intel UHD 630+ (must support Metal API)', 'directx' => null, 'storage' => '20 GB available space', 'notes' => null],
        ],
    ],
    // Steam app 1174180 (Red Dead Redemption 2): https://store.steampowered.com/app/1174180/
    'red-dead-redemption-2-steam-global' => [
        'windows' => [
            'minimum' => ['os' => 'Windows 10 - 64-bit', 'processor' => 'Intel Core i5-2500K / AMD FX-6300', 'memory' => '8 GB RAM', 'graphics' => 'Nvidia GeForce GTX 770 2GB / AMD Radeon R9 280 3GB', 'directx' => null, 'storage' => '150 GB available space', 'notes' => '64-bit processor and operating system required. Broadband internet connection'],
            'recommended' => ['os' => 'Windows 10 - 64-bit', 'processor' => 'Intel Core i7-4770K / AMD Ryzen 5 1500X', 'memory' => '12 GB RAM', 'graphics' => 'Nvidia GeForce GTX 1060 6GB / AMD Radeon RX 480 4GB', 'directx' => null, 'storage' => '150 GB available space', 'notes' => '64-bit processor and operating system required. Broadband internet connection'],
        ],
    ],
    // Steam app 1245620 (ELDEN RING): https://store.steampowered.com/app/1245620/
    'elden-ring-steam-global' => [
        'windows' => [
            'minimum' => ['os' => 'Windows 10', 'processor' => 'INTEL CORE I5-8400 or AMD RYZEN 3 3300X', 'memory' => '12 GB RAM', 'graphics' => 'NVIDIA GEFORCE GTX 1060 3 GB or AMD RADEON RX 580 4 GB', 'directx' => 'Version 12', 'storage' => '60 GB available space', 'notes' => '64-bit processor and operating system required'],
            'recommended' => ['os' => 'Windows 10/11', 'processor' => 'INTEL CORE I7-8700K or AMD RYZEN 5 3600X', 'memory' => '16 GB RAM', 'graphics' => 'NVIDIA GEFORCE GTX 1070 8 GB or AMD RADEON RX VEGA 56 8 GB', 'directx' => 'Version 12', 'storage' => '60 GB available space', 'notes' => '64-bit processor and operating system required'],
        ],
    ],
    // Steam app 1517290 (Battlefield 2042): https://store.steampowered.com/app/1517290/
    'battlefield-2042-ea-app-global' => [
        'windows' => [
            'minimum' => ['os' => '64-bit Windows 10', 'processor' => 'AMD Ryzen 5 1600, Core i5 6600K', 'memory' => '8 GB RAM', 'graphics' => 'AMD Radeon RX 560,Nvidia GeForce GTX 1050 Ti', 'directx' => 'Version 12', 'storage' => '100 GB available space', 'notes' => '64-bit processor and operating system required. Broadband internet connection'],
            'recommended' => ['os' => '64-bit Windows 10', 'processor' => 'AMD Ryzen 7 2700X, Intel Core i7 4790', 'memory' => '16 GB RAM', 'graphics' => 'AMD Radeon RX 6600 XT, Nvidia GeForce RTX 3060', 'directx' => 'Version 12', 'storage' => '100 GB available space', 'notes' => '64-bit processor and operating system required. Broadband internet connection'],
        ],
    ],
    // Steam app 2050650 (Resident Evil 4): https://store.steampowered.com/app/2050650/
    'resident-evil-4-steam-global' => [
        'windows' => [
            'minimum' => ['os' => 'Windows 10 (64 bit)', 'processor' => 'AMD Ryzen 3 1200 / Intel Core i5-7500', 'memory' => '8 GB RAM', 'graphics' => 'AMD Radeon RX 560 with 4GB VRAM / NVIDIA GeForce GTX 1050 Ti with 4GB VRAM', 'directx' => 'Version 12', 'storage' => null, 'notes' => '64-bit processor and operating system required. Broadband internet connection. Estimated 1080p at 45 fps (Prioritize Performance). Ray tracing needs an AMD Radeon RX 6700 XT or NVIDIA GeForce RTX 2060'],
            'recommended' => ['os' => 'Windows 10 (64 bit)/Windows 11 (64 bit)', 'processor' => 'AMD Ryzen 5 3600 / Intel Core i7 8700', 'memory' => '16 GB RAM', 'graphics' => 'AMD Radeon RX 5700 / NVIDIA GeForce GTX 1070', 'directx' => 'Version 12', 'storage' => null, 'notes' => '64-bit processor and operating system required. Broadband internet connection. Estimated 1080p at 60 fps. Ray tracing needs an AMD Radeon RX 6700 XT or NVIDIA GeForce RTX 2070'],
        ],
    ],
    // Steam app 2369390 (Far Cry 6): https://store.steampowered.com/app/2369390/
    'far-cry-6-ubisoft-connect-eu' => [
        'windows' => [
            'minimum' => ['os' => 'Windows 10 (20H1 version or newer, 64-bit versions)', 'processor' => 'AMD Ryzen 3 1200 @ 3. GHz or Intel Core i5-4460 @ 3.1 GHz (AVX, AVX2 and SSE 4.2 support required)', 'memory' => '8 GB RAM', 'graphics' => 'AMD RX 460 (4 GB) or NVIDIA GeForce GTX 960 (4 GB)', 'directx' => 'Version 12', 'storage' => '170 GB available space', 'notes' => '64-bit processor and operating system required. The optional HD Texture Pack needs at least 12 GB VRAM (16 GB for 4K)'],
            'recommended' => ['os' => 'Windows 10 (20H1 version or newer, 64-bit versions)', 'processor' => 'AMD Ryzen 5 3600X @ 3.8 GHz or Intel Core i7-7700 @ 3.6 GHz (AVX, AVX2 and SSE 4.2 support required)', 'memory' => '16 GB RAM', 'graphics' => 'AMD RX Vega 64 (8 GB) or NVIDIA GeForce GTX 1080 (8 GB)', 'directx' => 'Version 12', 'storage' => '170 GB available space', 'notes' => '64-bit processor and operating system required. The optional HD Texture Pack needs at least 12 GB VRAM (16 GB for 4K)'],
        ],
    ],
    // Steam app 2669320 (EA SPORTS FC 25): https://store.steampowered.com/app/2669320/
    'ea-sports-fc-25-ea-app-global' => [
        'windows' => [
            'minimum' => ['os' => 'Windows 10 - 64-Bit (Latest Update)', 'processor' => 'AMD Ryzen 5 1600 or Intel Core i5 6600k', 'memory' => '8 GB RAM', 'graphics' => 'AMD RX 570 or Nvidia GTX 1050 Ti', 'directx' => 'Version 12', 'storage' => '100 GB available space', 'notes' => '64-bit processor and operating system required. Broadband internet connection'],
            'recommended' => ['os' => 'Windows 10 - 64-Bit (Latest Update)', 'processor' => 'AMD Ryzen 7 2700X or Intel Core i7 6700', 'memory' => '12 GB RAM', 'graphics' => 'AMD RX 5600 XT or Nvidia GTX 1660', 'directx' => 'Version 12', 'storage' => '100 GB available space', 'notes' => '64-bit processor and operating system required. Broadband internet connection'],
        ],
    ],
    // Steam app 3035570 (Assassin's Creed Mirage): https://store.steampowered.com/app/3035570/
    'assassins-creed-mirage-ubisoft-connect-eu' => [
        'windows' => [
            'minimum' => ['os' => 'Windows 10/11', 'processor' => 'INTEL Core i7-4790K (INTEL Core i5-8400 for Intel ARC with Rebar) / Ryzen 5 1600', 'memory' => '8 GB RAM', 'graphics' => 'Intel Arc A380 (6 GB) / NVIDIA GeForce GTX 1060 (6 GB) / AMD Radeon RX 570 (4 GB)', 'directx' => 'Version 12', 'storage' => '40 GB available space', 'notes' => '64-bit processor and operating system required. Low video preset, 30 fps target'],
            'recommended' => ['os' => 'Windows 10/11', 'processor' => 'Intel Core i7-8700K / AMD Ryzen 5 3600', 'memory' => '16 GB RAM', 'graphics' => 'Intel Arc A750 (8 GB) / NVIDIA GeForce GTX 1660 Ti (6 GB) / AMD Radeon RX 5600 XT (6 GB)', 'directx' => 'Version 12', 'storage' => '40 GB available space', 'notes' => '64-bit processor and operating system required. High video preset, 60 fps target'],
        ],
    ],

];
