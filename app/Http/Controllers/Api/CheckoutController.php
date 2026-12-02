<?php

namespace App\Http\Controllers\Api;

use App\Checkout\CartQuote;
use App\Checkout\CheckoutRejected;
use App\Checkout\CheckoutService;
use App\Http\Controllers\Controller;
use App\Http\Requests\CartRequest;
use App\Http\Resources\OrderResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Str;

class CheckoutController extends Controller
{
    /** POST /api/cart/quote (public): current prices and stock for a browser cart. */
    public function quote(CartRequest $request): JsonResponse
    {
        return response()->json(['data' => CartQuote::build($request->items())]);
    }

    /**
     * POST /api/checkout (signed in). Header Idempotency-Key: a UUID the page creates once per
     * checkout attempt and reuses for retries. 201 new order · 200 the order this key already created.
     */
    public function store(CartRequest $request, CheckoutService $checkout): JsonResponse
    {
        $key = (string) $request->header('Idempotency-Key');
        if (! Str::isUuid($key)) {
            return response()->json(['message' => 'An Idempotency-Key header (UUID) is required.', 'code' => 'idempotency_key_missing'], 422);
        }

        try {
            [$order, $created] = $checkout->checkout($request->user(), $key, $request->items(), (int) $request->validated('expected_total_cents'), keepCart: $request->isBuyNow());
        } catch (CheckoutRejected $e) {
            return response()->json(array_filter([
                'message' => $e->getMessage(),
                'code' => $e->errorCode,
                'quote' => $e->quote,
            ], fn ($value) => $value !== null), $e->status);
        }

        $order->load('items.keys', 'items.offer.product.platform', 'items.offer.product.region');

        return (new OrderResource($order))->withKeys()->response()->setStatusCode($created ? 201 : 200);
    }
}
