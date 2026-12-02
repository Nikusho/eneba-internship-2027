<?php

namespace App\Http\Controllers\Api;

use App\Catalog\ProductCatalog;
use App\Http\Controllers\Controller;
use App\Http\Resources\ProductListItemResource;
use App\Models\Banner;
use App\Models\HomeBlock;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Homepage (decision D9). GET /api/home is only the layout: which blocks, in which order, and the
 * endpoint each block loads its own content from. The frontend renders blocks by `type` and
 * fetches each endpoint separately, so it contains no homepage content, and one failing block
 * can't break the others. See docs/HOMEPAGE.md.
 */
class HomeController extends Controller
{
    /** GET /api/home */
    public function layout(): JsonResponse
    {
        $blocks = HomeBlock::where('is_active', true)->orderBy('position')->orderBy('id')->get()
            ->map(fn (HomeBlock $block) => [
                'id' => $block->id,
                'type' => $block->type,
                'title' => $block->title,
                'endpoint' => $this->endpointFor($block),
                'see_all_url' => $this->seeAllUrlFor($block),
                'settings' => $block->settings ?? (object) [],
            ])
            ->filter(fn ($block) => $block['endpoint'] !== null) // unknown types are skipped
            ->values();

        return response()->json(['data' => $blocks]);
    }

    /** GET /api/home/banners: active banners within their schedule. */
    public function banners(): JsonResponse
    {
        $banners = Banner::where('is_active', true)
            ->where(fn ($q) => $q->whereNull('starts_at')->orWhere('starts_at', '<=', now()))
            ->where(fn ($q) => $q->whereNull('ends_at')->orWhere('ends_at', '>', now()))
            ->orderBy('position')->orderBy('id')
            ->get()
            ->map(fn (Banner $banner) => [
                'id' => $banner->id,
                'slug' => $banner->slug,
                'placement' => $banner->placement, // 'hero' (carousel) or 'side'
                'eyebrow' => $banner->eyebrow,
                'title' => $banner->title,
                'subtitle' => $banner->subtitle,
                'cta_label' => $banner->cta_label,
                'cta_url' => $banner->cta_url,
                // null: the frontend shows our gradient fallback. Variants: 'wide' (desktop, side) and 'narrow' (phones).
                'image' => $banner->image_url ? [
                    'url' => $banner->image_url,
                    'variants' => array_map(fn ($v) => [
                        'url' => $v['url'], 'width' => (int) $v['width'], 'height' => (int) $v['height'], 'crop' => $v['crop'],
                    ], $banner->image_variants ?? []),
                ] : null,
            ]);

        return response()->json(['data' => $banners]);
    }

    /** GET /api/home/best-sellers?limit=8&days=30 */
    public function bestSellers(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'limit' => ['nullable', 'integer', 'min:1', 'max:24'],
            'days' => ['nullable', 'integer', 'min:1', 'max:365'],
        ]);
        $days = (int) ($validated['days'] ?? 30);

        $products = ProductCatalog::bestSellers($days, (int) ($validated['limit'] ?? 8))->with(['platform', 'region'])->get();

        return ProductListItemResource::collection($products)->additional(['meta' => [
            'days' => $days,
            // 'recent' when the ranking is driven by sales in the window; otherwise all-time sales.
            'period' => $products->contains(fn ($p) => $p->recent_units_sold > 0) ? 'recent' : 'all_time',
        ]])->response();
    }

    /** GET /api/home/deals?limit=8: biggest discounts of the cheapest in-stock offer against retail. */
    public function deals(Request $request): JsonResponse
    {
        $validated = $request->validate(['limit' => ['nullable', 'integer', 'min:1', 'max:24']]);

        $products = ProductCatalog::deals((int) ($validated['limit'] ?? 8))->with(['platform', 'region'])->get();

        return ProductListItemResource::collection($products)->response();
    }

    /** The block's "See all" link from its settings; only same-site paths ("/store?…"), never "//…" or "https://…". */
    private function seeAllUrlFor(HomeBlock $block): ?string
    {
        $url = $block->settings['see_all_url'] ?? null;

        return is_string($url) && str_starts_with($url, '/') && ! str_starts_with($url, '//') ? $url : null;
    }

    private function endpointFor(HomeBlock $block): ?string
    {
        $settings = $block->settings ?? [];
        $query = fn (array $keys) => http_build_query(array_intersect_key($settings, array_flip($keys)));

        return match ($block->type) {
            HomeBlock::TYPE_BANNER => '/api/home/banners',
            HomeBlock::TYPE_BEST_SELLERS => rtrim('/api/home/best-sellers?'.$query(['limit', 'days']), '?'),
            HomeBlock::TYPE_DEALS => rtrim('/api/home/deals?'.$query(['limit']), '?'),
            default => null,
        };
    }
}
