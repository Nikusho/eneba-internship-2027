<?php

namespace App\Http\Controllers\Api;

use App\Catalog\ProductCatalog;
use App\Http\Controllers\Controller;
use App\Models\Genre;
use App\Models\Platform;
use App\Models\Region;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

/**
 * GET /api/products/filters: everything the store needs to render its filter panel,
 * so the frontend hardcodes no platforms, regions, genres, sorts or price limits.
 */
class ProductFilterController extends Controller
{
    public function __invoke(): JsonResponse
    {
        $active = fn (Builder $q) => $q->where('is_active', true);
        $option = fn ($m) => ['name' => $m->name, 'slug' => $m->slug, 'product_count' => $m->products_count];

        $price = DB::query()->fromSub(ProductCatalog::base(), 'p')
            ->selectRaw('min(lowest_price_cents) as min_cents, max(lowest_price_cents) as max_cents')
            ->first();

        return response()->json([
            'platforms' => Platform::withCount(['products' => $active])->orderBy('name')->get()->map($option),
            'regions' => Region::withCount(['products' => $active])->orderBy('name')->get()
                ->map(fn ($r) => $option($r) + ['code' => $r->code]),
            'genres' => Genre::withCount(['products' => $active])->orderBy('name')->get()->map($option),
            'price' => [
                'currency' => 'EUR',
                'min_cents' => $price->min_cents === null ? null : (int) $price->min_cents,
                'max_cents' => $price->max_cents === null ? null : (int) $price->max_cents,
            ],
            'discounts' => ProductCatalog::discountCounts(), // [{ min_percent, product_count }] in option order
            'sorts' => ProductCatalog::SORTS,
        ]);
    }
}
