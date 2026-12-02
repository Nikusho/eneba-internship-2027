<?php

/*
 * Product details (docs/PRODUCT_DETAILS.md): original descriptions and gameplay features, verified
 * console facts, and PC system requirements. Checked on 2 December 2026 against official store and
 * publisher pages only (sources per game in the doc). Descriptions are written for this project
 * from those facts, never copied. Anything that couldn't be verified is left out (null or absent).
 * Applied by App\Catalog\ProductDetails (CatalogSeeder and `php artisan catalog:sync-details`).
 */

$requirements = require __DIR__.'/product_requirements.php';

$games = [
    'elden-ring' => [
        'description' => "Elden Ring is FromSoftware's open-world action RPG set in the Lands Between, a realm thrown into war after the Elden Ring was shattered. You play as one of the Tarnished, exiles called back to claim the Ring and become Elden Lord.\n\n"
            ."Open fields and huge, multi-level dungeons are seamlessly connected, and the toughest bosses reward good timing and knowledge of the terrain. Explore on foot or on horseback, and build your character around heavy weapons, spells or stealth. The world's mythology was written by George R. R. Martin, and up to two other players can join you in co-op.",
        'features' => [
            'A seamless open world of fields, castles and deep dungeons',
            'Demanding combat with a wide choice of weapons, spells and summons',
            'Travel on horseback across the Lands Between',
            'Co-op with up to two other players, plus duels and Colosseum battles',
        ],
    ],
    'cyberpunk-2077' => [
        'description' => "Cyberpunk 2077 is an open-world action RPG from CD PROJEKT RED, set in Night City, a megalopolis obsessed with power, glamour and body modification. You play a mercenary trying to make a name in a city where everyone has a price.\n\n"
            ."Customise your character and playstyle, upgrade your body with cybernetic enhancements and explore the city freely. The choices you make shape the story.",
        'features' => [
            'An open-world megalopolis to explore',
            'Cybernetic enhancements and character customisation',
            'A story shaped by your choices',
        ],
    ],
    'witcher-3' => [
        'description' => "The Witcher 3: Wild Hunt is CD PROJEKT RED's story-driven RPG. As Geralt of Rivia, a monster slayer for hire, you journey across a dark fantasy open world on an epic quest to find your adopted daughter, Ciri.\n\n"
            ."The story is full of choices and consequences, and the current version on Steam modernises the game with a range of remastered upgrades and enhancements.",
        'features' => [
            'A dark fantasy open world',
            'Play as monster slayer Geralt of Rivia',
            'A story full of choices and consequences',
            'Remastered visuals and modern upgrades',
        ],
    ],
    'witcher-3-complete' => [
        'description' => "The Complete Edition bundles The Witcher 3: Wild Hunt with both of its story expansions. As Geralt of Rivia, a monster slayer for hire, you journey across a dark fantasy open world to find your adopted daughter, Ciri.\n\n"
            ."Hearts of Stone adds a new storyline about a man who possesses the power of immortality, while Blood and Wine takes Geralt to Toussaint, a remote land untouched by war, to unravel the secret behind a beast terrorising the kingdom. The current version includes the remastered upgrades.",
        'features' => [
            'The full Wild Hunt story in a dark fantasy open world',
            'Hearts of Stone: over 10 hours of new adventures and characters',
            'Blood and Wine: the new region of Toussaint',
            'Remastered visuals and modern upgrades',
        ],
    ],
    'baldurs-gate-3' => [
        'description' => "Baldur's Gate 3 is a party-based RPG from Larian Studios set in the Dungeons & Dragons world of the Forgotten Realms. A mind flayer parasite has been planted in your head, awakening strange powers, and how you deal with it drives a story of fellowship, betrayal and the lure of absolute power.\n\n"
            ."Create your own hero from 12 classes and 11 races, play as an Origin character with a hand-crafted background, or take on the Dark Urge. The journey runs from shadow-cursed forests and the Underdark to the city of Baldur's Gate itself, and you can take the adventure online with a party of up to four.",
        'features' => [
            '12 classes and 11 races from the D&D Player’s Handbook',
            'Origin characters, including the fully customisable Dark Urge',
            'Online play as a party of up to four',
            'A story where every choice leaves its mark',
        ],
    ],
    'red-dead-redemption-2' => [
        'description' => "Red Dead Redemption 2 follows Arthur Morgan and the Van der Linde gang in 1899, outlaws on the run as federal agents and bounty hunters close in. To survive, the gang robs, steals and fights its way across America's heartland, while growing rifts threaten to pull it apart.\n\n"
            ."Winner of over 175 Game of the Year awards, it is an epic tale of honour and loyalty at the dawn of the modern age. The game also includes Red Dead Online, where you ride alone or with a posse on the frontier.",
        'features' => [
            'An epic story about Arthur Morgan and the gang that raised him',
            'A frontier world of lawmen, outlaw gangs and wild animals',
            'Red Dead Online included',
        ],
    ],
    'gta-v' => [
        'description' => "Grand Theft Auto V tells the story of three very different criminals: a young street hustler, a retired bank robber and a dangerously unstable career criminal. Entangled with the underworld, the government and the entertainment industry, they plan a series of heists in a city where nobody can be trusted.\n\n"
            ."Explore the city of Los Santos and Blaine County, in first person if you like. The PC version also includes Grand Theft Auto Online for up to 30 players and the Rockstar Editor for capturing and editing your own videos.",
        'features' => [
            'Three protagonists and a series of heists',
            'Grand Theft Auto Online included',
            'Los Santos and Blaine County to explore',
            'First Person Mode and the Rockstar Editor',
        ],
    ],
    'hogwarts-legacy' => [
        'description' => "Hogwarts Legacy is an open-world action RPG set in the wizarding world in the 1800s. You play a Hogwarts student who holds the key to an ancient secret that threatens to tear that world apart.\n\n"
            ."Explore familiar and new locations, master spell casting, brew potions and discover magical beasts. Talents let you shape how your character fights and explores, and the choices you make decide the fate of the wizarding world.",
        'features' => [
            'Explore Hogwarts and the wizarding world of the 1800s',
            'Spell casting, potions and magical beasts',
            'Character customisation and talent upgrades',
            'Photo mode',
        ],
    ],
    'stardew-valley' => [
        'description' => "Stardew Valley is a relaxed, open-ended country-life RPG by ConcernedApe. You inherit your grandfather's overgrown farm and move to the valley with a few coins and hand-me-down tools, just as the Joja Corporation is pushing out the old way of life.\n\n"
            ."Plant crops, raise animals, start an orchard and build machines to grow your farm. Between harvests, get to know the townspeople, fish, explore a vast cave and help restore the run-down community center. Up to seven friends can join your farm online.",
        'features' => [
            'Build the farm you want: crops, animals, orchards and machines',
            'Townspeople to befriend, with festivals through the seasons',
            'A mysterious cave to explore and a community center to restore',
            'Online co-op farming for up to 8 players',
        ],
    ],
    'hollow-knight' => [
        'description' => "Hollow Knight is a hand-drawn 2D action adventure by Team Cherry. Beneath the fading town of Dirtmouth lies Hallownest, an ancient, ruined kingdom of insects, and many have gone below in search of riches, glory or answers.\n\n"
            ."The interconnected world rewards curiosity: twisting caverns, abandoned cities and deadly wastes open up as you gain new abilities. Battle tainted creatures, befriend strange bugs and uncover the kingdom's history. The game includes four free content updates with new bosses, quests and charms.",
        'features' => [
            'A large interconnected world in a classic 2D style',
            'Over 130 enemies and 30 bosses',
            'Charms that change how you play',
            'Free expansions: Hidden Dreams, The Grimm Troupe, Lifeblood and Godmaster',
        ],
    ],
    'hades' => [
        'description' => "Hades is a rogue-like dungeon crawler from Supergiant Games, the studio behind Bastion, Transistor and Pyre. As the immortal Prince of the Underworld, you battle your way out of the realm of the dead and the clutches of its god.\n\n"
            ."The gods of Olympus take your side: Zeus, Athena, Poseidon and others offer Boons that transform your attacks and abilities, with thousands of possible builds. Every escape attempt moves the fully voiced story forward, and permanent upgrades help you grow stronger between runs.",
        'features' => [
            'Fast-paced action with mythic weapons',
            'Olympian Boons for thousands of build combinations',
            'A story that advances with every run',
            'A fully voiced cast of gods, ghosts and monsters',
        ],
    ],
    'celeste' => [
        'description' => "Celeste is a tightly designed platformer from the creators of TowerFall. Help Madeline face her inner demons on the climb to the top of Celeste Mountain, in a touching story of self-discovery.\n\n"
            ."The controls are simple, jump, air-dash and climb, but the mountain's more than 700 screens ask you to master them. Respawns are instant, so every fall becomes a lesson, and brutal B-side chapters wait for players who want an extra challenge.",
        'features' => [
            'More than 700 screens of hand-crafted platforming',
            'Simple controls with deep, expressive movement',
            'Unlockable B-side chapters',
            'Over two hours of original music',
        ],
    ],
    'okami-hd' => [
        'description' => "Ōkami HD is the high-resolution release of Capcom's action adventure painted in the style of Japanese sumi-e ink art. You play Amaterasu, the sun goddess in the form of a white wolf, out to defeat Orochi, the eight-headed demon that has turned the land of Nippon into a wasteland.\n\n"
            ."This version lets you choose between a modern widescreen picture and the original 4:3 format, and keeps the interactive loading screens of the original release.",
        'features' => [
            'The celebrated ink-painting art style in high resolution',
            'Widescreen or the original 4:3 aspect ratio',
            'Interactive loading screens from the original release',
        ],
    ],
    'resident-evil-4' => [
        'description' => "Resident Evil 4 is Capcom's reimagining of the survival horror classic. Six years after the disaster in Raccoon City, agent Leon S. Kennedy is sent to rescue the US president's kidnapped daughter and tracks her to a remote European village where something is terribly wrong with the locals.\n\n"
            ."Modernised gameplay, a reimagined storyline and detailed graphics rebuild the original that changed survival horror.",
        'features' => [
            'A reimagined story with modernised gameplay',
            'Survival horror in a village where something is terribly wrong',
            'Detailed graphics with optional ray tracing',
        ],
    ],
    'sekiro' => [
        'description' => "Sekiro: Shadows Die Twice is FromSoftware's action adventure set in a brutal, war-torn Japan. You are the one-armed wolf, a disgraced warrior bound to protect a young lord of an ancient bloodline, who becomes the target of the dangerous Ashina clan.\n\n"
            ."Set in the late 1500s, during the Sengoku period, the game blends stealth, vertical traversal and close combat, with deadly prosthetic tools and ninja abilities. The Steam version includes the Game of the Year update: boss challenge modes, Remnants messages and three cosmetic skins.",
        'features' => [
            'Stealth, vertical traversal and visceral combat',
            'Prosthetic tools and ninja abilities',
            'Boss challenge modes: Reflection and Gauntlet of Strength',
            'Remnants: leave recordings for other players',
        ],
    ],
    'cities-skylines-ii' => [
        'description' => "Cities: Skylines II is a city-building simulation from Colossal Order. Every city starts as an empty map: lay out roads, pipes and power lines, then zone housing and industry and grow it into a metropolis.\n\n"
            ."A deep simulation reacts to each decision. The economy rises and falls, people move, traffic builds up and services come under pressure, so planning ahead pays off as the city grows.",
        'features' => [
            'Build a city from the first road to a metropolis',
            'A deep simulation with a living economy',
            'Day and night, seasons and weather that affect your city',
        ],
    ],
    'civilization-vi' => [
        'description' => "Sid Meier's Civilization VI is a turn-based strategy game about building an empire to stand the test of time. Lead a civilization from its first city through the ages and compete against history's greatest leaders.\n\n"
            ."Cities physically expand across the map, with each district and wonder built on its own tile. Active research rewards what you do in the world, rival leaders pursue agendas based on their historical traits, and there are five different ways to win.",
        'features' => [
            'Cities that grow across the map district by district',
            'Technology and culture boosted by your actions',
            'Rival leaders with their own historical agendas',
            'Five different paths to victory',
        ],
    ],
    'ea-sports-fc-25' => [
        'description' => "EA SPORTS FC 25 is EA's football game. Rush brings a new 5v5 mode for playing with friends across your favourite modes, and FC IQ reworks tactics to give you more control over how your team plays.\n\n"
            ."Team up with friends in your favourite modes, or take charge of your club and manage it to victory.",
        'features' => [
            'Rush: 5v5 football with friends',
            'FC IQ: deeper tactical control',
            'Manage your club to victory',
        ],
    ],
    'battlefield-2042' => [
        'description' => "Battlefield 2042 is a first-person shooter that returns to the series' all-out warfare. Fight in large-scale battles and close-quarters combat on maps set in the world of 2042 and from classic Battlefield titles.\n\n"
            ."Class-based gameplay lets you find your role in the squad, with updated versions of Conquest and Breakthrough. Battlefield Portal lets players create, share and discover custom battles from the series' past and present.",
        'features' => [
            'Large-scale all-out warfare',
            'Class-based squad gameplay',
            'Conquest and Breakthrough modes',
            'Battlefield Portal for custom experiences',
        ],
    ],
    'assassins-creed-mirage' => [
        'description' => "Assassin's Creed Mirage is an action-adventure set in ninth-century Baghdad. You play Basim, who grows from a defiant young thief into a Master Assassin of the Hidden Ones, seeking justice along the way.\n\n"
            ."Mirage returns to the series' roots with parkour through a dense, reactive city, stealthy assassinations and a wide set of tools. Four districts, from industrial Karkh to the gardens of the Round City, react to your every move. Take contracts at the Assassin bureaus and journey to Alamut, the legendary home of the Hidden Ones. The free Valley of Memory update adds the region of AlUla and about six hours of new story.",
        'features' => [
            'Ninth-century Baghdad to explore through parkour',
            'Stealth assassinations and the series’ largest tool set',
            'Contracts and clues from the Assassin bureaus',
            'Free Valley of Memory update with the AlUla region',
        ],
    ],
    'far-cry-6' => [
        'description' => "Far Cry 6 is a first-person open-world shooter set on the island nation of Yara, where you lead a guerrilla revolution to bring down Castillo's regime. The full campaign can be played in two-player co-op.\n\n"
            ."Build improvised weapons such as missile backpacks, recruit animal companions to scout and fight, and capture bases to free up routes. Explore the series' largest world so far, from jungles and farmland to a fortified capital, on horseback, in helicopters or in makeshift buggies.",
        'features' => [
            'Improvised guerrilla weapons and gear',
            'Animal companions with their own abilities',
            'The largest Far Cry world so far',
            'The full campaign in two-player co-op',
        ],
    ],
    'rainbow-six-siege' => [
        'description' => "Tom Clancy's Rainbow Six Siege is a tactical team shooter built around 5v5 attack and defence. Each round, attackers plan their breach while defenders fortify the site, so planning, communication and execution decide the outcome.\n\n"
            ."Defenders reinforce walls, set barricades and traps and gather intel with cameras; attackers use drones, gadgets and destructible environments to open new lines of attack. Each operator brings a unique gadget.",
        'features' => [
            '5v5 rounds of attack and defence',
            'Destructible environments that change every round',
            'Operators with unique gadgets',
            'Quick Match and Unranked modes; Ranked and extra operators unlock separately',
        ],
    ],
    'god-of-war-ragnarok' => [
        'description' => "God of War Ragnarök continues the story of Kratos and his son Atreus as they travel the Nine Realms in search of answers about a prophecy. Kratos must decide whether his past will stop him from being the father Atreus needs.\n\n"
            ."Kratos fights with the Leviathan Axe, the Blades of Chaos and the Guardian Shield, each with new abilities, against gods and monsters across the realms. New Game+ and the free Valhalla add-on extend the adventure.",
        'features' => [
            'A journey across all Nine Realms',
            'Leviathan Axe, Blades of Chaos and Guardian Shield combat',
            'New Game+ with new gear and a higher level cap',
            'The free Valhalla add-on',
        ],
    ],
    'spider-man-2' => [
        'description' => "Marvel's Spider-Man 2 lets you switch between Peter Parker and Miles Morales, each with their own story and powers. The symbiote threat and the arrival of Kraven the Hunter test the two heroes and their duty to protect the city.\n\n"
            ."New York is bigger than before, with Brooklyn, Queens and Coney Island to explore. Web Wings and wind tunnels add speed and height to web-swinging, and the villains include an original take on Venom, Kraven and the Lizard.",
        'features' => [
            'Play as Peter Parker and Miles Morales',
            'An expanded New York including Brooklyn and Queens',
            'Web Wings for faster traversal',
            'DualSense haptic feedback and adaptive triggers',
        ],
    ],
    'horizon-forbidden-west' => [
        'description' => "Horizon Forbidden West sends Aloy into a far-future, post-apocalyptic American West to stop a deadly blight and violent storms and to discover why the Earth is collapsing.\n\n"
            ."Fight towering machines and human enemies with traps and weapons crafted from salvaged parts, and scan machines with the Focus to find weak points. Six skill trees let you specialise Aloy's style, and the Burning Shores expansion continues the story after the main quest.",
        'features' => [
            'Tactical battles against huge machines',
            'Weapons and traps crafted from salvaged parts',
            'Six skill trees to specialise Aloy',
            'Haptic feedback and adaptive triggers on PS5',
        ],
    ],
    'gran-turismo-7' => [
        'description' => "Gran Turismo 7 is Polyphony Digital's driving simulator. Work through the GT Campaign, collect cars at Brand Central and the used car dealership, and race on real-world circuits and Gran Turismo originals.\n\n"
            ."Beyond the campaign, Arcade and Driving School cover quick races and car control, while Sport mode runs daily online races. Scapes lets you photograph your cars in real-world locations.",
        'features' => [
            'Over 420 cars and 37 tracks with 110 layouts',
            'GT Campaign, Arcade, Driving School and Sport modes',
            'Scapes photo mode',
            'Optional PlayStation VR2 play on PS5',
        ],
    ],
    'forza-horizon-5' => [
        'description' => "Forza Horizon 5 is an open-world racing game set across the landscapes of Mexico. Lead expeditions through deserts, jungles, historic cities, beaches, canyons and a snow-capped volcano, driving hundreds of the world's greatest cars.\n\n"
            ."The campaign is full of challenges that reward the activities you enjoy, and Horizon Story missions introduce new characters. Dynamic seasons change the world every week, and the Horizon Arcade brings other players together for quick shared challenges.",
        'features' => [
            'A diverse open world of Mexico',
            'Hundreds of cars to collect and drive',
            'Weekly seasons that change the world',
            'Online co-op and multiplayer',
        ],
    ],
    'halo-infinite' => [
        'description' => "Halo Infinite's campaign puts you in the armour of the Master Chief, facing the most ruthless foe he has ever met when humanity's fate hangs in the balance. The campaign is an open-world adventure across the massive Halo ring, Zeta Halo.\n\n"
            ."Network Campaign Co-Op lets up to three others join your fireteam, and Mission Replay lets you revisit favourite missions and find missed collectibles. This product is the campaign; Halo Infinite's multiplayer is free to play.",
        'features' => [
            'An open-world Master Chief campaign on Zeta Halo',
            'Network Campaign Co-Op for up to four players',
            'Mission Replay to revisit missions',
            'Xbox Play Anywhere: play on Xbox and Windows PC',
        ],
    ],
    'starfield' => [
        'description' => "Starfield is a role-playing game from Bethesda Game Studios, the team behind Skyrim and Fallout 4. In 2330 humanity has settled beyond the solar system, and you join Constellation, the last group of space explorers searching the galaxy for rare artefacts.\n\n"
            ."Create your character with a background and traits, then explore more than a thousand planets with cities, bases and factions. Pilot and customise your own ship, build outposts, craft gear and fight in zero gravity with a boost pack.",
        'features' => [
            'Create your character with backgrounds and traits',
            'Over a thousand planets to explore',
            'Ship building, outposts and crafting',
            'Xbox Play Anywhere: play on Xbox and Windows PC',
        ],
    ],
    'halo-mcc' => [
        'description' => "Halo: The Master Chief Collection brings the Master Chief's saga together in one package, including Halo: Combat Evolved Anniversary, Halo 2: Anniversary, Halo 3 and Halo 4.\n\n"
            ."Each game keeps its own multiplayer maps and modes, with Forge content and Spartan Ops. On Xbox Series X|S the collection supports improved split screen and up to 4K at 120 FPS, and Halo 2: Anniversary can switch to its classic visuals at any time.",
        'features' => [
            'Several Halo campaigns in one collection',
            'Each game’s multiplayer maps and modes',
            'Local split screen and online co-op',
            'Up to 4K at 120 FPS on Xbox Series X|S',
        ],
    ],
    'pokemon-scarlet' => [
        'description' => "Pokémon Scarlet is an open-world Pokémon adventure in the Paldea region, with lakes, peaks, wastelands, towns and cities to explore freely. The form-shifting Legendary Pokémon Koraidon carries you over land, water and through the air.\n\n"
            ."Follow three story routes in any order: challenge Gyms on Victory Road, hunt giant Titan Pokémon on the Path of Legends, or take on Team Star on Starfall Street. Terastallizing your Pokémon in battle can turn a fight around. Professor Sada appears in this version, and some Pokémon can only be found in Scarlet.",
        'features' => [
            'An open-world Paldea region',
            'Ride the Legendary Koraidon',
            'Three story routes in any order',
            'Terastal phenomenon in battle',
        ],
    ],
    'pokemon-violet' => [
        'description' => "Pokémon Violet is an open-world Pokémon adventure in the Paldea region, with lakes, peaks, wastelands, towns and cities to explore freely. The form-shifting Legendary Pokémon Miraidon carries you over land, water and through the air.\n\n"
            ."Follow three story routes in any order: challenge Gyms on Victory Road, hunt giant Titan Pokémon on the Path of Legends, or take on Team Star on Starfall Street. Terastallizing your Pokémon in battle can turn a fight around. Professor Turo appears in this version, and some Pokémon can only be found in Violet.",
        'features' => [
            'An open-world Paldea region',
            'Ride the Legendary Miraidon',
            'Three story routes in any order',
            'Terastal phenomenon in battle',
        ],
    ],
    'zelda-totk' => [
        'description' => "The Legend of Zelda: Tears of the Kingdom is the sequel to Breath of the Wild. Link explores the land of Hyrule and the mysterious islands floating in the sky above it, searching for the origin of a gloom that is plaguing the kingdom.\n\n"
            ."New abilities change how you solve problems: Ultrahand moves and joins objects into bridges and vehicles, Fuse combines objects with weapons, shields and arrows, Ascend passes up through ceilings, and Recall reverses an object's movement.",
        'features' => [
            'Hyrule and the sky islands above it',
            'Ultrahand: build vehicles and contraptions',
            'Fuse: combine objects with weapons, shields and arrows',
            'Ascend and Recall for new routes and puzzles',
        ],
    ],
    'mario-wonder' => [
        'description' => "Super Mario Bros. Wonder is a 2D Mario platformer set in the Flower Kingdom, where Bowser has turned himself into a flying castle. Wonder Flowers twist each course in surprising ways, from pipes that come alive to a giant Spike Ball rolling in.\n\n"
            ."Play as Mario, Luigi, Peach, Daisy, Toad, Toadette or others, with new power-ups such as the Elephant Fruit, Bubble Flower and Drill Mushroom. Badges add new actions and boosts, and Nabbit and the Yoshis don't take damage from enemies, which helps newer players. Up to four players can play together on one system.",
        'features' => [
            'Wonder Flowers that transform each course',
            'New power-ups, including Elephant Mario',
            'Badges with extra actions and boosts',
            'Up to 4 players locally or online',
        ],
    ],
    'mario-kart-8-deluxe' => [
        'description' => "Mario Kart 8 Deluxe races through Mushroom Kingdom tracks that run underwater, through the sky and upside down in zero gravity.\n\n"
            ."Every racer can carry two items at once, the revamped Battle mode adds items such as the Boo and the battle-only Feather, and the Inklings join as guest characters with the Splatoon-inspired Urchin Underpass stage. Race on one system, over local wireless or online.",
        'features' => [
            'Anti-gravity, underwater and sky courses',
            'Carry two items at once',
            'Revamped Battle mode',
            'Up to 4 players on one system, 8 locally and 12 online',
        ],
    ],
    'animal-crossing' => [
        'description' => "Animal Crossing: New Horizons lets you build your own paradise on a deserted island. Spend your days fishing, catching bugs, diving for sea creatures, gardening and decorating at your own pace.\n\n"
            ."Craft furniture and tools from island resources with DIY recipes, reshape the land, and invite animal residents to move in and become friends. Donate finds to the museum, trade at Nook's Cranny, and visit friends' islands to show off your own.",
        'features' => [
            'Design and decorate your own island',
            'DIY crafting from island resources',
            'Animal residents to befriend',
            'Up to 8 players can live on one island',
        ],
    ],
];

$switchOnline = 'Nintendo Switch Online membership (sold separately) and Nintendo Account required for online features';
$playModes = ['label' => 'Play modes', 'value' => 'TV, tabletop and handheld'];

return [
    // product slug => game key in $games (editions share a text)
    'products' => [
        'elden-ring-steam-global' => 'elden-ring',
        'elden-ring-playstation-eu' => 'elden-ring',
        'cyberpunk-2077-steam-global' => 'cyberpunk-2077',
        'cyberpunk-2077-xbox-na' => 'cyberpunk-2077',
        'the-witcher-3-wild-hunt-steam-global' => 'witcher-3',
        'the-witcher-3-wild-hunt-complete-edition-steam-global' => 'witcher-3-complete',
        'baldurs-gate-3-steam-global' => 'baldurs-gate-3',
        'red-dead-redemption-2-steam-global' => 'red-dead-redemption-2',
        'grand-theft-auto-v-steam-global' => 'gta-v',
        'hogwarts-legacy-steam-global' => 'hogwarts-legacy',
        'stardew-valley-steam-global' => 'stardew-valley',
        'hollow-knight-steam-global' => 'hollow-knight',
        'hades-steam-global' => 'hades',
        'celeste-steam-global' => 'celeste',
        'okami-hd-steam-global' => 'okami-hd',
        'resident-evil-4-steam-global' => 'resident-evil-4',
        'sekiro-shadows-die-twice-steam-global' => 'sekiro',
        'cities-skylines-ii-steam-global' => 'cities-skylines-ii',
        'sid-meiers-civilization-vi-steam-global' => 'civilization-vi',
        'ea-sports-fc-25-ea-app-global' => 'ea-sports-fc-25',
        'battlefield-2042-ea-app-global' => 'battlefield-2042',
        'assassins-creed-mirage-ubisoft-connect-eu' => 'assassins-creed-mirage',
        'far-cry-6-ubisoft-connect-eu' => 'far-cry-6',
        'tom-clancys-rainbow-six-siege-ubisoft-connect-global' => 'rainbow-six-siege',
        'god-of-war-ragnarok-playstation-eu' => 'god-of-war-ragnarok',
        'marvels-spider-man-2-playstation-na' => 'spider-man-2',
        'horizon-forbidden-west-playstation-eu' => 'horizon-forbidden-west',
        'gran-turismo-7-playstation-eu' => 'gran-turismo-7',
        'forza-horizon-5-xbox-global' => 'forza-horizon-5',
        'halo-infinite-xbox-global' => 'halo-infinite',
        'starfield-xbox-global' => 'starfield',
        'halo-the-master-chief-collection-xbox-global' => 'halo-mcc',
        'pokemon-scarlet-nintendo-eshop-eu' => 'pokemon-scarlet',
        'pokemon-violet-nintendo-eshop-eu' => 'pokemon-violet',
        'the-legend-of-zelda-tears-of-the-kingdom-nintendo-eshop-eu' => 'zelda-totk',
        'super-mario-bros-wonder-nintendo-eshop-eu' => 'mario-wonder',
        'mario-kart-8-deluxe-nintendo-eshop-uk' => 'mario-kart-8-deluxe',
        'animal-crossing-new-horizons-nintendo-eshop-na' => 'animal-crossing',
    ],

    'games' => $games,

    // PC system requirements (data/product_requirements.php, from the official Steam listings).
    'requirements' => $requirements,

    // Console facts shown instead of PC hardware. Only lines stated on the official pages.
    'console' => [
        'elden-ring-playstation-eu' => [
            ['label' => 'Players', 'value' => '1 player; up to 6 online players with PS Plus'],
            ['label' => 'Online play', 'value' => 'PS Plus required for online play'],
        ],
        'god-of-war-ragnarok-playstation-eu' => [
            ['label' => 'Players', 'value' => '1 player'],
            ['label' => 'Online play', 'value' => 'Offline play enabled'],
            ['label' => 'PS5 features', 'value' => 'DualSense vibration and trigger effects'],
        ],
        'marvels-spider-man-2-playstation-na' => [
            ['label' => 'Players', 'value' => '1 player'],
            ['label' => 'PS5 features', 'value' => 'Haptic feedback, adaptive triggers and Tempest 3D AudioTech'],
        ],
        'horizon-forbidden-west-playstation-eu' => [
            ['label' => 'Players', 'value' => '1 player'],
            ['label' => 'Online play', 'value' => 'Offline play enabled'],
            ['label' => 'PS5 features', 'value' => 'Haptic feedback, adaptive triggers and Tempest 3D AudioTech (compatible headphones)'],
        ],
        'gran-turismo-7-playstation-eu' => [
            ['label' => 'Online play', 'value' => 'PS Plus required for online play; up to 20 online players. Internet connection required for most functionality'],
            ['label' => 'PS5 features', 'value' => 'Haptic feedback, adaptive triggers and Tempest 3D AudioTech; PlayStation VR2 optional'],
        ],
        'cyberpunk-2077-xbox-na' => [
            ['label' => 'Players', 'value' => 'Single player'],
            ['label' => 'Xbox Play Anywhere', 'value' => 'Also playable on Windows PC'],
            ['label' => 'Note', 'value' => 'The Xbox One version received its last update on 8 November 2022; later updates need Xbox Series X|S'],
        ],
        'forza-horizon-5-xbox-global' => [
            ['label' => 'Players', 'value' => 'Online co-op (2–6), online multiplayer (2–12)'],
            ['label' => 'Online play', 'value' => 'Online multiplayer on console requires an eligible Game Pass plan'],
            ['label' => 'Xbox Play Anywhere', 'value' => 'Also playable on Windows PC'],
        ],
        'halo-infinite-xbox-global' => [
            ['label' => 'Players', 'value' => 'Single player, online multiplayer (2–24)'],
            ['label' => 'Online play', 'value' => 'Online multiplayer on console requires an eligible Game Pass plan'],
            ['label' => 'Xbox Play Anywhere', 'value' => 'Also playable on Windows PC'],
        ],
        'starfield-xbox-global' => [
            ['label' => 'Players', 'value' => 'Single player'],
            ['label' => 'Xbox Play Anywhere', 'value' => 'Also playable on Windows PC'],
        ],
        'halo-the-master-chief-collection-xbox-global' => [
            ['label' => 'Players', 'value' => 'Single player, local co-op (2), local multiplayer (2–4), online co-op (2–4), online multiplayer (2–16), split screen'],
            ['label' => 'Online play', 'value' => 'Online multiplayer on console requires an eligible Game Pass plan'],
        ],
        'pokemon-scarlet-nintendo-eshop-eu' => [
            ['label' => 'File size', 'value' => '9.9 GB'], $playModes,
            ['label' => 'Online play', 'value' => $switchOnline],
        ],
        'pokemon-violet-nintendo-eshop-eu' => [
            ['label' => 'File size', 'value' => '9.9 GB'], $playModes,
            ['label' => 'Online play', 'value' => $switchOnline],
        ],
        'the-legend-of-zelda-tears-of-the-kingdom-nintendo-eshop-eu' => [
            ['label' => 'Players', 'value' => '1 player'],
            ['label' => 'File size', 'value' => '16.5 GB'], $playModes,
        ],
        'super-mario-bros-wonder-nintendo-eshop-eu' => [
            ['label' => 'Players', 'value' => '1–4 on one system, 1–4 online'],
            ['label' => 'File size', 'value' => '3.7 GB'], $playModes,
            ['label' => 'Online play', 'value' => $switchOnline],
        ],
        'mario-kart-8-deluxe-nintendo-eshop-uk' => [
            ['label' => 'Players', 'value' => '1–4 on one system, 2–8 local wireless, 2–12 online'],
            ['label' => 'File size', 'value' => '11.3 GB'], $playModes,
            ['label' => 'Online play', 'value' => 'Nintendo Switch Online membership required'],
        ],
        'animal-crossing-new-horizons-nintendo-eshop-na' => [
            ['label' => 'Players', 'value' => '1–4 on one system, 1–8 local wireless'],
            ['label' => 'File size', 'value' => '10.6 GB'], $playModes,
            ['label' => 'Online play', 'value' => $switchOnline],
        ],
    ],
];
