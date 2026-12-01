<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\HealthController;
use App\Http\Controllers\Api\ProductController;
use App\Http\Controllers\Api\ProductFilterController;
use App\Http\Controllers\Api\SearchSuggestionController;
use Illuminate\Support\Facades\Route;

// Documented in docs/API.md (catalog) and docs/AUTH.md (authentication).

Route::get('/health', HealthController::class)->name('api.health');

// Catalog (public)
Route::get('/products', [ProductController::class, 'index'])->name('api.products.index');
Route::get('/products/filters', ProductFilterController::class)->name('api.products.filters');
Route::get('/products/{slug}', [ProductController::class, 'show'])->name('api.products.show');
Route::get('/search/suggest', SearchSuggestionController::class)
    ->middleware('throttle:60,1') // 60 requests per minute per client
    ->name('api.search.suggest');

// Authentication (session cookie + CSRF; see docs/AUTH.md)
Route::prefix('auth')->name('api.auth.')->group(function () {
    Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:10,1')->name('register');
    Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login')->name('login');
    Route::post('/logout', [AuthController::class, 'logout'])->middleware('auth:sanctum')->name('logout');
    Route::get('/user', [AuthController::class, 'user'])->name('user'); // { data: user | null }
});
