<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An order for its owner. Key codes are included only when explicitly requested with withKeys()
 * (order confirmation and order detail), never in lists, never for anyone else.
 *
 * @mixin \App\Models\Order
 */
class OrderResource extends JsonResource
{
    private bool $withKeys = false;

    public function withKeys(): static
    {
        $this->withKeys = true;

        return $this;
    }

    public function toArray(Request $request): array
    {
        return [
            'reference' => $this->reference,
            'status' => $this->status,
            'currency' => $this->currency,
            'total_cents' => $this->total_cents,
            'paid_at' => $this->paid_at?->toIso8601String(),
            'payment_reference' => $this->payment_reference,
            'items' => $this->items->map(fn ($item) => [
                'product_title' => $item->product_title,
                'product_slug' => $item->offer?->product?->slug,
                // For display only (artwork, platform, region), read from the current product; the
                // title, seller and prices above are the snapshot taken at purchase.
                'cover_image_url' => $item->offer?->product?->cover_image_url,
                'platform' => $item->offer?->product?->platform?->name,
                'region' => $item->offer?->product?->region?->name,
                'seller_name' => $item->seller_name,
                'unit_price_cents' => $item->unit_price_cents,
                'quantity' => $item->quantity,
                'line_total_cents' => $item->line_total_cents,
                ...($this->withKeys ? ['keys' => $item->keys->sortBy('id')->pluck('code')->values()] : []),
            ])->values(),
        ];
    }
}
