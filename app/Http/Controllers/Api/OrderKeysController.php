<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Order;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * "Display key" (docs/CHECKOUT.md § Key reveal). Key codes are never part of order or checkout
 * responses; the signed-in owner asks for one order line's keys explicitly. The first reveal of each
 * key is recorded and never overwritten; displaying again is unlimited.
 */
class OrderKeysController extends Controller
{
    /** POST /api/orders/{reference}/items/{line}/keys: line is 1-based, in the order's item order. */
    public function reveal(Request $request, string $reference, int $line): JsonResponse
    {
        $order = Order::where('reference', $reference)
            ->where('user_id', $request->user()->id) // ownership: anyone else's order is a 404
            ->first() ?? abort(404, 'Order not found.');
        $item = $order->items()->orderBy('id')->skip($line - 1)->first() ?? abort(404, 'Order line not found.');

        // Record the first reveal. "WHERE revealed_at IS NULL" makes this safe under concurrency: a second
        // request waits for the first one's row locks, then re-checks the condition and updates nothing,
        // so the original timestamp is never overwritten.
        DB::table('product_keys')
            ->where('order_item_id', $item->id)
            ->whereNull('revealed_at')
            ->update(['revealed_at' => now(), 'updated_at' => now()]);

        $keys = DB::table('product_keys')->where('order_item_id', $item->id)->orderBy('id')->get(['code', 'revealed_at']);
        $first = $keys->min('revealed_at');

        return response()
            ->json(['data' => [
                'line' => $line,
                'keys' => $keys->pluck('code')->values(),
                'first_revealed_at' => $first ? Carbon::parse($first)->toIso8601String() : null,
            ]])
            // Codes must never be kept by browser or proxy caches.
            ->header('Cache-Control', 'no-store, private')
            ->header('Pragma', 'no-cache');
    }
}
