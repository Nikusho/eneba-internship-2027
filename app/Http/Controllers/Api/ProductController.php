<?php

namespace App\Http\Controllers\Api;

use App\Catalog\ProductCatalog;
use App\Http\Controllers\Controller;
use App\Http\Requests\ProductIndexRequest;
use App\Http\Resources\ProductListItemResource;
use App\Http\Resources\ProductResource;
use App\Models\Product;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class ProductController extends Controller
{
    /** GET /api/products: the store listing (filters, search, sorting, pagination). */
    public function index(ProductIndexRequest $request): AnonymousResourceCollection
    {
        $products = ProductCatalog::listing($request->validated())
            ->with(['platform', 'region'])
            ->paginate($request->perPage())
            ->withQueryString();

        return ProductListItemResource::collection($products);
    }

    /** GET /api/products/{slug}: product details with its active offers. */
    public function show(string $slug): ProductResource
    {
        $product = Product::query()
            ->where('slug', $slug)
            ->where('is_active', true)
            ->with([
                'platform', 'region', 'genres', 'devices', 'systemRequirements',
                'offers' => fn ($q) => $q->where('is_active', true)->withCount('availableKeys')->with('seller'),
            ])
            ->first() ?? abort(404, 'Product not found.');

        return new ProductResource($product);
    }
}
