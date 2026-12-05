<?php

use App\Http\Controllers\Api\AccountCartController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CheckoutController;
use App\Http\Controllers\Api\HealthController;
use App\Http\Controllers\Api\HomeController;
use App\Http\Controllers\Api\OrderController;
use App\Http\Controllers\Api\OrderKeysController;
use App\Http\Controllers\Api\ProductController;
use App\Http\Controllers\Api\ProductFilterController;
use App\Http\Controllers\Api\SearchSuggestionController;
use App\Http\Controllers\Api\SellerController;
use App\Http\Controllers\Api\WishlistController;
use App\Http\Middleware\RequireFrontendSession;
use Illuminate\Support\Facades\Route;

// Documented in docs/API.md (catalog) and docs/AUTH.md (authentication).

Route::get('/health', HealthController::class)->name('api.health');

// Catalog (public)
Route::get('/products', [ProductController::class, 'index'])->name('api.products.index');
Route::get('/products/filters', ProductFilterController::class)->name('api.products.filters');
Route::get('/products/{slug}', [ProductController::class, 'show'])->name('api.products.show');
Route::get('/sellers/{slug}', [SellerController::class, 'show'])->name('api.sellers.show');
Route::get('/search/suggest', SearchSuggestionController::class)
    ->middleware('throttle:60,1,search') // 60 requests per minute per client
    ->name('api.search.suggest');

// Homepage: layout + one endpoint per block (docs/HOMEPAGE.md)
Route::get('/home', [HomeController::class, 'layout'])->name('api.home');
Route::get('/home/banners', [HomeController::class, 'banners'])->name('api.home.banners');
Route::get('/home/best-sellers', [HomeController::class, 'bestSellers'])->name('api.home.best-sellers');
Route::get('/home/deals', [HomeController::class, 'deals'])->name('api.home.deals');

// Authentication (session cookie + CSRF; see docs/AUTH.md). Register and login refuse requests that don't
// come from our own frontend (no session) before their rate limits run.
Route::prefix('auth')->name('api.auth.')->group(function () {
    Route::post('/register', [AuthController::class, 'register'])->middleware([RequireFrontendSession::class, 'throttle:10,1,register'])->name('register');
    Route::post('/login', [AuthController::class, 'login'])->middleware([RequireFrontendSession::class, 'throttle:login'])->name('login');
    Route::post('/logout', [AuthController::class, 'logout'])->middleware('auth:sanctum')->name('logout');
    Route::get('/user', [AuthController::class, 'user'])->name('user'); // { data: user | null }
});

// Cart and checkout (docs/CHECKOUT.md)
Route::post('/cart/quote', [CheckoutController::class, 'quote'])->middleware('throttle:60,1,quote')->name('api.cart.quote');
Route::middleware('auth:sanctum')->group(function () {
    Route::post('/checkout', [CheckoutController::class, 'store'])->middleware('throttle:20,1,checkout')->name('api.checkout');
    Route::get('/orders', [OrderController::class, 'index'])->name('api.orders.index');
    Route::get('/orders/{reference}', [OrderController::class, 'show'])->name('api.orders.show');
    // Display key: the only endpoint that returns key codes (owner only; first reveal recorded).
    Route::post('/orders/{reference}/items/{line}/keys', [OrderKeysController::class, 'reveal'])
        ->where('line', '[1-9][0-9]{0,2}')->middleware('throttle:30,1,order-keys')->name('api.orders.keys');
});

// The signed-in user's cart (docs/CHECKOUT.md); guests keep theirs in the browser
Route::middleware(['auth:sanctum', 'throttle:120,1,account-cart'])->prefix('cart')->name('api.cart.')->group(function () {
    Route::get('/', [AccountCartController::class, 'index'])->name('index');
    Route::put('/items/{offer}', [AccountCartController::class, 'update'])->whereNumber('offer')->name('items.update');
    Route::delete('/items/{offer}', [AccountCartController::class, 'destroy'])->whereNumber('offer')->name('items.destroy');
    Route::post('/merge', [AccountCartController::class, 'merge'])->name('merge');
});

// Wishlist (docs/WISHLIST.md): the signed-in user's saved games
Route::middleware(['auth:sanctum', 'throttle:60,1,wishlist'])->prefix('wishlist')->name('api.wishlist.')->group(function () {
    Route::get('/', [WishlistController::class, 'index'])->name('index');
    Route::put('/{slug}', [WishlistController::class, 'store'])->name('store');
    Route::delete('/{slug}', [WishlistController::class, 'destroy'])->name('destroy');
});
