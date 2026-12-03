<?php

namespace App\Http\Resources;

use App\Models\Order;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Carbon;

/**
 * An order for its owner. **Key codes are never included** (docs/CHECKOUT.md § Key reveal): each line
 * says how many keys it has and when they were first displayed; the codes come only from
 * POST /api/orders/{reference}/items/{line}/keys. Items must be loaded ordered by id, with
 * withCount('keys') and withMin('keys', 'revealed_at') (Order::itemSummary()).
 *
 * @mixin Order
 */
class OrderResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'reference' => $this->reference,
            'status' => $this->status,
            'currency' => $this->currency,
            'total_cents' => $this->total_cents,
            'paid_at' => $this->paid_at?->toIso8601String(),
            'payment_reference' => $this->payment_reference,
            'items' => $this->items->values()->map(function ($item, $index) {
                $product = $item->offer?->product;
                $platform = $product?->platform;

                return [
                    'line' => $index + 1, // used to display this line's keys
                    'product_title' => $item->product_title,
                    'product_slug' => $product?->slug,
                    // For display only (artwork, platform, region), read from the current product; the
                    // title, seller and prices are the snapshot taken at purchase.
                    'cover_image_url' => $product?->cover_image_url,
                    'platform' => $platform ? ['name' => $platform->name, 'slug' => $platform->slug] : null,
                    'region' => $product?->region?->name,
                    'seller_name' => $item->seller_name,
                    'unit_price_cents' => $item->unit_price_cents,
                    'quantity' => $item->quantity,
                    'line_total_cents' => $item->line_total_cents,
                    'key_count' => (int) $item->keys_count,
                    'first_revealed_at' => $item->keys_min_revealed_at ? Carbon::parse($item->keys_min_revealed_at)->toIso8601String() : null,
                    'activation' => $platform ? config("activation.{$platform->slug}") : null,
                ];
            }),
        ];
    }
}
