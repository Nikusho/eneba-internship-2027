<?php

namespace App\Http\Controllers\Api;

use App\Catalog\ProductCatalog;
use App\Http\Controllers\Controller;
use App\Http\Resources\ProductListItemResource;
use App\Models\Product;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

/**
 * The signed-in user's wishlist (docs/WISHLIST.md). The user always comes from the session,
 * never from the request, so nobody can read or change another account's list.
 */
class WishlistController extends Controller
{
    public const MAX_ITEMS = 100;

    /** GET /api/wishlist: saved products that are on sale, newest first, as product cards. */
    public function index(Request $request): AnonymousResourceCollection
    {
        $products = ProductCatalog::base()
            ->join('wishlist_items', 'wishlist_items.product_id', '=', 'products.id')
            ->where('wishlist_items.user_id', $request->user()->id)
            ->orderByDesc('wishlist_items.created_at')
            ->orderByDesc('wishlist_items.id')
            ->with(['platform', 'region'])
            ->get();

        return ProductListItemResource::collection($products);
    }

    /**
     * PUT /api/wishlist/{slug}: save a product. Idempotent: saving it again changes nothing.
     *
     * The user's row is locked for the count-and-insert, so simultaneous requests for the same
     * user run one after another and can never go past the limit together. The unique key
     * (user_id, product_id) with ON CONFLICT DO NOTHING handles repeated saves.
     */
    public function store(Request $request, string $slug): Response|JsonResponse
    {
        $product = Product::where('slug', $slug)->where('is_active', true)->first() ?? abort(404, 'Product not found.');
        $userId = $request->user()->id;

        $full = DB::transaction(function () use ($userId, $product) {
            DB::table('users')->where('id', $userId)->lockForUpdate()->first();

            $saved = DB::table('wishlist_items')->where('user_id', $userId)->where('product_id', $product->id)->exists();
            if (! $saved && DB::table('wishlist_items')->where('user_id', $userId)->count() >= self::MAX_ITEMS) {
                return true;
            }

            DB::table('wishlist_items')->insertOrIgnore([
                'user_id' => $userId, 'product_id' => $product->id, 'created_at' => now(), 'updated_at' => now(),
            ]);

            return false;
        });

        if ($full) {
            return response()->json([
                'message' => 'Your wishlist is full. Remove a game to save another one.',
                'code' => 'wishlist_full',
                'limit' => self::MAX_ITEMS,
            ], 422);
        }

        return response()->noContent();
    }

    /** DELETE /api/wishlist/{slug}: remove a product. Idempotent, also for unknown or delisted products. */
    public function destroy(Request $request, string $slug): Response
    {
        DB::table('wishlist_items')
            ->where('user_id', $request->user()->id)
            ->whereIn('product_id', Product::select('id')->where('slug', $slug))
            ->delete();

        return response()->noContent();
    }
}
