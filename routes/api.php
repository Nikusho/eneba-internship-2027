<?php

use App\Http\Controllers\Api\HealthController;
use App\Http\Controllers\Api\ProductController;
use App\Http\Controllers\Api\ProductFilterController;
use App\Http\Controllers\Api\SearchSuggestionController;
use Illuminate\Support\Facades\Route;

// Documented in docs/API.md.

Route::get('/health', HealthController::class)->name('api.health');

// Catalog (public)
Route::get('/products', [ProductController::class, 'index'])->name('api.products.index');
Route::get('/products/filters', ProductFilterController::class)->name('api.products.filters');
Route::get('/products/{slug}', [ProductController::class, 'show'])->name('api.products.show');
Route::get('/search/suggest', SearchSuggestionController::class)
    ->middleware('throttle:60,1') // 60 requests per minute per client
    ->name('api.search.suggest');
