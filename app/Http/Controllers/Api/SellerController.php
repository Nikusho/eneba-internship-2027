<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\ProductKey;
use App\Models\Seller;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

/**
 * GET /api/sellers/{slug}: a seller's public profile (docs/SELLERS.md). Statistics are calculated,
 * never stored, in the same query as the profile:
 *   completed_sales   keys sold through paid orders of this seller's offers
 *   active_offers     active offers on products that are on sale
 *   offers_in_stock   those with at least one available key
 * The seller's products are GET /api/products?seller={slug} (and /api/products/filters?seller=…).
 */
class SellerController extends Controller
{
    public function show(string $slug): JsonResponse
    {
        $sales = DB::table('order_items')
            ->join('orders', 'orders.id', '=', 'order_items.order_id')
            ->join('offers', 'offers.id', '=', 'order_items.offer_id')
            ->whereColumn('offers.seller_id', 'sellers.id')
            ->where('orders.status', Order::STATUS_PAID)
            ->selectRaw('coalesce(sum(order_items.quantity), 0)');
        $active = fn () => DB::table('offers')
            ->join('products', 'products.id', '=', 'offers.product_id')
            ->whereColumn('offers.seller_id', 'sellers.id')
            ->where('offers.is_active', true)
            ->where('products.is_active', true);

        $seller = Seller::query()
            ->where('slug', $slug)
            ->select('sellers.*')
            ->selectSub($sales, 'completed_sales')
            ->selectSub($active()->selectRaw('count(*)'), 'active_offers')
            ->selectSub($active()->whereExists(fn ($q) => $q->selectRaw('1')->from('product_keys')
                ->whereColumn('product_keys.offer_id', 'offers.id')->where('product_keys.status', ProductKey::STATUS_AVAILABLE))
                ->selectRaw('count(*)'), 'offers_in_stock')
            ->first() ?? abort(404, 'Seller not found.');

        return response()->json(['data' => [
            'name' => $seller->name,
            'slug' => $seller->slug,
            'rating' => (float) $seller->rating,
            'reviews_count' => $seller->reviews_count,
            'is_verified' => $seller->is_verified,
            'member_since' => $seller->member_since?->toDateString(),
            'about' => $seller->about,
            'stats' => [
                'completed_sales' => (int) $seller->completed_sales,
                'active_offers' => (int) $seller->active_offers,
                'offers_in_stock' => (int) $seller->offers_in_stock,
            ],
        ]]);
    }
}
