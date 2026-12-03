<?php

/*
 * How to activate a key, per platform slug (docs/CHECKOUT.md § Activation instructions). Short steps written
 * for this project from each platform's official help page (checked 3 December 2026); the sources are
 * documented in docs/CHECKOUT.md, not shown on the site. Menu names are as the official pages write them.
 * Demo keys are fictional: the API adds that reminder, and the steps describe the real process only.
 */
return [
    'steam' => [
        'where' => 'Steam',
        'steps' => [
            'Open the Steam app and sign in.',
            'Select Games › Activate a Product on Steam…',
            'Enter the key and follow the prompts.',
        ],
    ],
    'ea-app' => [
        'where' => 'the EA app',
        'steps' => [
            'Open the EA app and sign in to your EA Account.',
            'Go to My Library and select Redeem Code.',
            'Enter the code and follow the prompts.',
        ],
    ],
    'ubisoft-connect' => [
        'where' => 'Ubisoft Connect',
        'steps' => [
            'Open Ubisoft Connect PC and select your profile (top left).',
            'Choose Key/Code Activation.',
            'Enter the key and select Activate.',
        ],
    ],
    'playstation' => [
        'where' => 'PlayStation Store',
        'steps' => [
            'PS5: open PlayStation Store, press △ and select … (More) › Redeem Code. PS4: Store › Redeem Codes.',
            'Enter the code and select Redeem.',
            'Download the game when prompted.',
        ],
    ],
    'xbox' => [
        'where' => 'Xbox',
        'steps' => [
            'On console: press the Xbox button, open Store, then press View and select Redeem.',
            'On the web: go to xbox.com/redeem and sign in to the right Microsoft account.',
            'Enter the 25-character code and select Next.',
        ],
    ],
    'nintendo-eshop' => [
        'where' => 'Nintendo eShop',
        'steps' => [
            'Open Nintendo eShop from the HOME Menu and choose your account.',
            'Select Enter Code.',
            'Enter the 16-character code and select OK to start the download.',
        ],
    ],
];
