<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Attributes\RouteKey;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Created only by a successful checkout, so every order is paid.
 * Routes use the ULID `reference`, never the numeric id.
 */
#[Fillable([
    'user_id', 'status', 'currency', 'subtotal_cents', 'total_cents',
    'payment_provider', 'payment_reference', 'idempotency_key', 'request_hash', 'paid_at',
])]
#[Hidden(['id', 'user_id', 'idempotency_key', 'request_hash'])]
#[RouteKey('reference')]
class Order extends Model
{
    use HasUlids;

    public const STATUS_PAID = 'paid';

    /** HasUlids fills `reference` (not the numeric primary key) with a new ULID. */
    public function uniqueIds(): array
    {
        return ['reference'];
    }

    protected function casts(): array
    {
        return [
            'subtotal_cents' => 'integer',
            'total_cents' => 'integer',
            'paid_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return HasMany<OrderItem, $this> */
    public function items(): HasMany
    {
        return $this->hasMany(OrderItem::class);
    }

    /**
     * What OrderResource needs, without loading any key code: items in a stable order (their 1-based
     * position is the "line" used to display keys), each with its key count and first reveal time, and
     * the current product for artwork, platform and region.
     *
     * @return array<int|string, mixed>
     */
    public static function itemSummary(): array
    {
        return [
            'items' => fn ($query) => $query->orderBy('id')->withCount('keys')->withMin('keys', 'revealed_at'),
            'items.offer.product.platform',
            'items.offer.product.region',
        ];
    }
}
