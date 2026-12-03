<?php

namespace App\Http\Resources;

use App\Catalog\ProductCatalog;
use App\Models\Product;
use App\Models\SystemRequirement;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * The product page: details plus every active offer, best offer first.
 * Expects platform, region, genres and offers (with seller and available_keys_count) loaded.
 * Lists fields explicitly, so key codes can never be included.
 *
 * @mixin Product
 */
class ProductResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        // In-stock offers first, cheapest first; out-of-stock offers last.
        $offers = $this->offers
            ->sortBy([
                fn ($a, $b) => ($b->available_keys_count > 0) <=> ($a->available_keys_count > 0),
                ['price_cents', 'asc'],
                ['id', 'asc'],
            ])->values();
        $lowest = $offers->first(fn ($o) => $o->available_keys_count > 0)?->price_cents;

        return [
            'slug' => $this->slug,
            'title' => $this->title,
            'description' => $this->description,
            'platform' => ['name' => $this->platform->name, 'slug' => $this->platform->slug],
            'region' => ['name' => $this->region->name, 'code' => $this->region->code, 'slug' => $this->region->slug],
            'genres' => $this->genres->sortBy('name')->map(fn ($g) => ['name' => $g->name, 'slug' => $g->slug])->values(),
            // Verified devices for this edition, PC systems first; empty = nothing shown (docs/COMPATIBILITY.md).
            // Gameplay features, PC requirements by platform and tier, console facts (docs/PRODUCT_DETAILS.md).
            'features' => $this->features ?? [],
            'system_requirements' => $this->requirementsByPlatform(),
            'console_details' => $this->console_details ?? [],
            'works_on' => $this->devices->map(fn ($d) => ['name' => $d->name, 'slug' => $d->slug])->values(),
            'publisher' => $this->publisher,
            'developer' => $this->developer,
            'release_date' => $this->release_date?->toDateString(),
            'cover_image_url' => $this->cover_image_url,
            'currency' => 'EUR',
            'retail_price_cents' => $this->retail_price_cents,
            'lowest_price_cents' => $lowest,
            'discount_percent' => ProductCatalog::discountPercent($this->retail_price_cents, $lowest),
            'in_stock' => $lowest !== null,
            'offers' => $offers->map(fn ($offer) => [
                'id' => $offer->id,
                'seller' => [
                    'name' => $offer->seller->name,
                    'slug' => $offer->seller->slug,
                    'rating' => (float) $offer->seller->rating,
                    'reviews_count' => $offer->seller->reviews_count,
                    'is_verified' => $offer->seller->is_verified,
                ],
                'price_cents' => $offer->price_cents,
                'currency' => $offer->currency,
                'discount_percent' => ProductCatalog::discountPercent($this->retail_price_cents, $offer->price_cents),
                'stock' => $offer->available_keys_count,
                'in_stock' => $offer->available_keys_count > 0,
            ]),
        ];
    }

    /**
     * { windows: { minimum: {os, processor, …} | null, recommended: … | null }, macos: …, linux: … },
     * platforms in a fixed order and only when listed. Empty object for consoles.
     *
     * @return array<string, array{minimum: ?array<string, ?string>, recommended: ?array<string, ?string>}>|\stdClass
     */
    private function requirementsByPlatform(): array|\stdClass
    {
        $byPlatform = [];
        foreach (SystemRequirement::PLATFORMS as $platform) {
            $rows = $this->systemRequirements->where('platform', $platform)->keyBy('tier');
            if ($rows->isEmpty()) {
                continue;
            }
            foreach (SystemRequirement::TIERS as $tier) {
                $byPlatform[$platform][$tier] = isset($rows[$tier]) ? $rows[$tier]->only(SystemRequirement::FIELDS) : null;
            }
        }

        return $byPlatform === [] ? new \stdClass : $byPlatform;
    }
}
