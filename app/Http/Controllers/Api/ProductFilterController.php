<?php

namespace App\Http\Controllers\Api;

use App\Catalog\ProductCatalog;
use App\Http\Controllers\Controller;
use App\Http\Requests\ProductIndexRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

/**
 * GET /api/products/filters: everything the filter panel needs, so the frontend hardcodes no
 * options. Takes the same parameters (and validation) as GET /api/products; the counts are faceted
 * (docs/API.md § Filter counts): each group counts with all active filters except its own. Without
 * parameters the counts cover the whole catalog (header, footer, homepage shortcuts).
 *
 * Two queries whatever the filters: the option lists, and all the counts (ProductCatalog::facetCounts).
 */
class ProductFilterController extends Controller
{
    public function __invoke(ProductIndexRequest $request): JsonResponse
    {
        $counts = ProductCatalog::facetCounts($request->validated());

        $lookups = DB::query()->fromRaw("(
            select 'platform' as kind, id, name, slug, null as code from platforms
            union all select 'region', id, name, slug, code from regions
            union all select 'genre', id, name, slug, null from genres
        ) as l")->orderBy('kind')->orderBy('name')->get()->groupBy('kind');

        $options = fn (string $kind) => ($lookups[$kind] ?? collect())->map(fn ($row) => [
            'name' => $row->name,
            'slug' => $row->slug,
            'product_count' => $counts[$kind][$row->id] ?? 0, // zero counts are kept: the panel disables them
        ] + ($kind === 'region' ? ['code' => $row->code] : []))->values();

        return response()->json([
            'platforms' => $options('platform'),
            'regions' => $options('region'),
            'genres' => $options('genre'),
            'price' => ['currency' => 'EUR', 'min_cents' => $counts['price_min'], 'max_cents' => $counts['price_max']],
            'in_stock_count' => $counts['in_stock'],
            'discount_all_count' => $counts['discount_all'], // "All products": everything matching the other filters
            'discounts' => array_map(fn ($min) => ['min_percent' => $min, 'product_count' => $counts['discount'][$min]], ProductCatalog::DISCOUNT_OPTIONS),
            'sorts' => ProductCatalog::SORTS,
        ]);
    }
}
