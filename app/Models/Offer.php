<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * One seller's price for one product. Stock = number of the offer's available keys.
 */
#[Fillable(['product_id', 'seller_id', 'price_cents', 'currency', 'is_active'])]
class Offer extends Model
{
    protected function casts(): array
    {
        return [
            'price_cents' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    /** @return BelongsTo<Product, $this> */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    /** @return BelongsTo<Seller, $this> */
    public function seller(): BelongsTo
    {
        return $this->belongsTo(Seller::class);
    }

    /** @return HasMany<ProductKey, $this> */
    public function keys(): HasMany
    {
        return $this->hasMany(ProductKey::class);
    }

    /**
     * Keys that can still be sold. Use withCount('availableKeys') to get stock.
     *
     * @return HasMany<ProductKey, $this>
     */
    public function availableKeys(): HasMany
    {
        return $this->keys()->where('status', ProductKey::STATUS_AVAILABLE);
    }
}
