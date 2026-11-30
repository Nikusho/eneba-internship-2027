<?php

namespace App\Http\Controllers\Api;

use App\Catalog\ProductCatalog;
use App\Http\Controllers\Controller;
use App\Http\Resources\ProductListItemResource;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/** GET /api/search/suggest?q=: up to 8 best matches for the header search bar. */
class SearchSuggestionController extends Controller
{
    public function __invoke(Request $request): AnonymousResourceCollection
    {
        $validated = $request->validate(['q' => ['required', 'string', 'min:2', 'max:100']]);

        $products = ProductCatalog::suggestions($validated['q'])->with(['platform', 'region'])->get();

        return ProductListItemResource::collection($products);
    }
}
