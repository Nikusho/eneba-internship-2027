<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    {{-- Demo project for an internship assignment: keep it out of search engines. --}}
    <meta name="robots" content="noindex, nofollow">
    <title>{{ config('app.name') }} – Digital Games Marketplace</title>
    <meta name="description" content="{{ config('app.name') }}: Unlock your next adventure. A demo game key marketplace built for an internship assignment; not affiliated with Eneba.">
    <meta name="application-name" content="{{ config('app.name') }}">
    <meta name="apple-mobile-web-app-title" content="{{ config('app.name') }}">
    {{-- The Nevio mark, our own and not Eneba's logo (docs/DESIGN.md §7). SVG for modern browsers,
         ICO (16/32/48) as the fallback, and a 180px PNG for iOS home screens. --}}
    <link rel="icon" href="/favicon.ico" sizes="32x32">
    <link rel="icon" href="/favicon.svg" type="image/svg+xml">
    <link rel="apple-touch-icon" href="/apple-touch-icon.png">
    <meta name="theme-color" content="#4618ac">
    @viteReactRefresh
    @vite(['resources/css/app.css', 'resources/js/main.tsx'])
</head>
<body>
    <div id="root"></div>
</body>
</html>
