<?php

namespace App\Checkout;

use App\Models\Offer;

/**
 * Re-checks a cart against the database: current prices, whether each offer can still be
 * bought, and how many keys are in stock. The browser's cart is only a list of
 * { offer_id, quantity }; every price the buyer sees comes from here (docs/CHECKOUT.md).
 */
final class CartQuote
{
    public const MAX_QUANTITY = 10;

    /**
     * @param  list<array{offer_id: int, quantity: int}>  $items
     * @param  bool  $lock  lock the offer rows (FOR SHARE) so their prices can't change until the
     *                      surrounding checkout transaction commits
     * @return array{lines: list<array<string, mixed>>, total_cents: int, currency: string, has_problems: bool}
     */
    public static function build(array $items, bool $lock = false): array
    {
        $query = Offer::query()
            ->whereIn('id', array_column($items, 'offer_id'))
            ->with(['product.platform', 'product.region', 'seller'])
            ->withCount('availableKeys');
        if ($lock) {
            $query->sharedLock();
        }
        $offers = $query->get()->keyBy('id');

        $lines = [];
        foreach ($items as $item) {
            $offer = $offers->get($item['offer_id']);
            $requested = $item['quantity'];

            if (! $offer || ! $offer->is_active || ! $offer->product->is_active) {
                $lines[] = [
                    'offer_id' => $item['offer_id'],
                    'requested_quantity' => $requested,
                    'quantity' => 0,
                    'stock' => 0,
                    'unit_price_cents' => $offer?->price_cents,
                    'line_total_cents' => 0,
                    'problem' => 'unavailable',
                    'product' => $offer ? self::product($offer) : null,
                    'seller' => $offer ? self::seller($offer) : null,
                ];

                continue;
            }

            $stock = $offer->available_keys_count;
            $quantity = min($requested, $stock);
            $lines[] = [
                'offer_id' => $offer->id,
                'requested_quantity' => $requested,
                'quantity' => $quantity,
                'stock' => $stock,
                'unit_price_cents' => $offer->price_cents,
                'line_total_cents' => $offer->price_cents * $quantity,
                'problem' => $stock === 0 ? 'out_of_stock' : ($stock < $requested ? 'quantity_reduced' : null),
                'product' => self::product($offer),
                'seller' => self::seller($offer),
            ];
        }

        return [
            'lines' => $lines,
            'total_cents' => array_sum(array_column($lines, 'line_total_cents')),
            'currency' => 'EUR',
            'has_problems' => collect($lines)->contains(fn ($line) => $line['problem'] !== null),
        ];
    }

    private static function product(Offer $offer): array
    {
        return [
            'slug' => $offer->product->slug,
            'title' => $offer->product->title,
            'platform' => ['name' => $offer->product->platform->name, 'slug' => $offer->product->platform->slug],
            'region' => ['name' => $offer->product->region->name, 'code' => $offer->product->region->code],
            'cover_image_url' => $offer->product->cover_image_url,
        ];
    }

    private static function seller(Offer $offer): array
    {
        return ['name' => $offer->seller->name, 'rating' => (float) $offer->seller->rating, 'is_verified' => $offer->seller->is_verified];
    }
}
