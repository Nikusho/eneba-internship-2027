<?php

use Illuminate\Support\Facades\Route;

// The React SPA handles all page routes. API, Sanctum and the /up health
// check are registered separately and excluded here.
Route::view('/{path?}', 'app')
    ->where('path', '^(?!api/|sanctum/|up$).*$')
    ->name('spa');
