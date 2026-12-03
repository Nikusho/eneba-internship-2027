<?php

namespace App\Http\Resources;

use App\Catalog\ProductCatalog;
use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A product in listings and search suggestions. Built from ProductCatalog::base() rows,
 * which carry lowest_price_cents, cheapest_offer_id and offers_in_stock. Never includes key data.
 *
 * @mixin Product
 */
class ProductListItemResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $lowest = $this->lowest_price_cents === null ? null : (int) $this->lowest_price_cents;

        return [
            'slug' => $this->slug,
            'title' => $this->title,
            'platform' => ['name' => $this->platform->name, 'slug' => $this->platform->slug],
            'region' => ['name' => $this->region->name, 'code' => $this->region->code, 'slug' => $this->region->slug],
            'cover_image_url' => $this->cover_image_url,
            'release_date' => $this->release_date?->toDateString(),
            'currency' => 'EUR',
            'retail_price_cents' => $this->retail_price_cents,
            'lowest_price_cents' => $lowest,
            'discount_percent' => ProductCatalog::discountPercent($this->retail_price_cents, $lowest),
            'in_stock' => $lowest !== null,
            'offers_in_stock' => (int) $this->offers_in_stock,
            // For the card's quick "Add to cart"; the cart and checkout re-check price and stock.
            'cheapest_offer_id' => $lowest === null ? null : (int) $this->cheapest_offer_id,
        ];
    }
}
