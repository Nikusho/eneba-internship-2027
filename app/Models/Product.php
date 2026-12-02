<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

/**
 * One edition of a game (game + platform + region).
 */
#[Fillable([
    'slug', 'title', 'description', 'platform_id', 'region_id', 'publisher', 'developer',
    'release_date', 'retail_price_cents', 'cover_image_url', 'image_source_url', 'image_license', 'is_active',
    'features', 'console_details',
])]
#[Hidden(['search_text'])]
class Product extends Model
{
    protected function casts(): array
    {
        return [
            'release_date' => 'date',
            'retail_price_cents' => 'integer',
            'is_active' => 'boolean',
            'features' => 'array',
            'console_details' => 'array',
        ];
    }

    protected static function booted(): void
    {
        // Keep the search column in sync with the title.
        static::saving(function (Product $product) {
            $product->search_text = self::normalizeForSearch($product->title);
        });
    }

    /**
     * Lowercase, accent-free, punctuation-free text ("Pokémon: Scarlet" → "pokemon scarlet").
     * Applied to titles when saving and to search queries, so both sides match.
     */
    public static function normalizeForSearch(string $text): string
    {
        $ascii = Str::lower(Str::ascii($text));

        return Str::squish((string) preg_replace('/[^a-z0-9]+/', ' ', $ascii));
    }

    /** @return BelongsTo<Platform, $this> */
    public function platform(): BelongsTo
    {
        return $this->belongsTo(Platform::class);
    }

    /** @return BelongsTo<Region, $this> */
    public function region(): BelongsTo
    {
        return $this->belongsTo(Region::class);
    }

    /** @return BelongsToMany<Genre, $this> */
    public function genres(): BelongsToMany
    {
        return $this->belongsToMany(Genre::class, 'product_genre');
    }

    /** PC requirements per platform and tier (docs/PRODUCT_DETAILS.md). @return HasMany<SystemRequirement, $this> */
    public function systemRequirements(): HasMany
    {
        return $this->hasMany(SystemRequirement::class);
    }

    /** Verified devices this edition works on, PC systems first (docs/COMPATIBILITY.md). @return BelongsToMany<Device, $this> */
    public function devices(): BelongsToMany
    {
        return $this->belongsToMany(Device::class, 'product_device')->orderBy('devices.position');
    }

    /** @return HasMany<Offer, $this> */
    public function offers(): HasMany
    {
        return $this->hasMany(Offer::class);
    }
}
