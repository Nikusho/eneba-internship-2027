<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\OrderResource;
use App\Models\Order;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/** Order history (signed in). Every query is limited to the signed-in user's own orders. */
class OrderController extends Controller
{
    /** GET /api/orders: newest first, 10 per page, without key codes. */
    public function index(Request $request): AnonymousResourceCollection
    {
        $orders = $request->user()->orders()
            ->with('items.offer.product.platform', 'items.offer.product.region')
            ->latest('paid_at')->latest('id')
            ->paginate(10);

        return OrderResource::collection($orders);
    }

    /** GET /api/orders/{reference}: one order with its keys. Someone else's order → 404, not 403. */
    public function show(Request $request, string $reference): OrderResource
    {
        $order = Order::where('reference', $reference)
            ->where('user_id', $request->user()->id) // ownership
            ->with('items.keys', 'items.offer.product.platform', 'items.offer.product.region')
            ->first() ?? abort(404, 'Order not found.');

        return (new OrderResource($order))->withKeys();
    }
}
