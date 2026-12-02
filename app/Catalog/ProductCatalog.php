<?php

namespace App\Catalog;

use App\Models\Product;
use App\Models\ProductKey;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Support\Facades\DB;

/**
 * Catalog queries: one place where filters, search, sorting and pagination are combined.
 *
 * Every listing row carries:
 *   lowest_price_cents  cheapest active offer that has stock (NULL when nothing is in stock)
 *   cheapest_offer_id   that offer (ties: lowest id, the same order as the product page)
 *   offers_in_stock     number of active offers with stock
 *   units_sold          units sold across all paid orders (for "bestselling")
 *
 * Search works on products.search_text (lowercase, accent-free; see Product::normalizeForSearch):
 *   - partial names: a word in the title starts with the query ("witch" → "the witcher 3")
 *   - typos: pg_trgm word_similarity ≥ FUZZY_THRESHOLD ("cyberpnk" → "cyberpunk 2077")
 */
final class ProductCatalog
{
    public const SORTS = ['relevance', 'bestselling', 'price_asc', 'price_desc', 'newest'];

    /** The discount filter's options: "at least N% off" (1 = any discount). Same list in the frontend (storeParams.ts). */
    public const DISCOUNT_OPTIONS = [1, 10, 25, 50];

    /**
     * The displayed discount in SQL, for filtering and counts. Whole-number maths only, rounding
     * halves up, exactly like discountPercent() below, so the filter always agrees with the badge
     * on the card (9.5% → 10%). 0 when nothing is in stock or the price isn't below retail.
     */
    private const DISCOUNT_SQL = '(case when summary.lowest_price_cents is not null and summary.lowest_price_cents < products.retail_price_cents '
        .'then ((products.retail_price_cents - summary.lowest_price_cents) * 200 + products.retail_price_cents) / (2 * products.retail_price_cents) '
        .'else 0 end)';

    /**
     * Minimum pg_trgm word_similarity for a typo match, tuned on the demo catalog:
     * the weakest real typo scores 0.57 ("hollow kinght" → Hollow Knight) and the strongest
     * wrong match 0.50 ("mario" → Marvel's Spider-Man 2). Covered by tests/Feature/Api/SearchTest.php.
     */
    public const FUZZY_THRESHOLD = 0.55;

    public const DEFAULT_PER_PAGE = 24;

    public const MAX_PER_PAGE = 48;

    /**
     * The store listing with all filters, search and sorting applied.
     *
     * @param  array{q?: ?string, platform?: list<string>, region?: list<string>, genre?: list<string>,
     *               price_min?: ?int, price_max?: ?int, in_stock?: ?bool, discount_min?: ?int, sort?: ?string}  $filters
     */
    public static function listing(array $filters): Builder
    {
        $query = self::base();
        $term = Product::normalizeForSearch((string) ($filters['q'] ?? ''));

        if ($term !== '') {
            self::search($query, $term);
        }
        foreach (['platform', 'region'] as $relation) {
            if (! empty($filters[$relation])) {
                $query->whereHas($relation, fn (Builder $q) => $q->whereIn('slug', $filters[$relation]));
            }
        }
        if (! empty($filters['genre'])) {
            // Any of the selected genres.
            $query->whereHas('genres', fn (Builder $q) => $q->whereIn('genres.slug', $filters['genre']));
        }
        // Price filters use the lowest in-stock price, so they also exclude products with nothing in stock.
        if (isset($filters['price_min'])) {
            $query->where('summary.lowest_price_cents', '>=', $filters['price_min']);
        }
        if (isset($filters['price_max'])) {
            $query->where('summary.lowest_price_cents', '<=', $filters['price_max']);
        }
        if (! empty($filters['in_stock'])) {
            $query->whereNotNull('summary.lowest_price_cents');
        }
        // At least N% off the retail price, as shown on the card (implies in stock).
        if (isset($filters['discount_min'])) {
            $query->whereRaw(self::DISCOUNT_SQL.' >= ?', [(int) $filters['discount_min']]);
        }

        $sort = $filters['sort'] ?? null;
        $sort = $sort ?: ($term !== '' ? 'relevance' : 'bestselling');
        if ($sort === 'relevance' && $term === '') {
            $sort = 'bestselling'; // relevance needs a search term
        }

        match ($sort) {
            'relevance' => self::orderByRelevance($query, $term),
            'price_asc' => $query->orderByRaw('summary.lowest_price_cents asc nulls last'),
            'price_desc' => $query->orderByRaw('summary.lowest_price_cents desc nulls last'),
            'newest' => $query->orderByRaw('products.release_date desc nulls last'),
            'bestselling' => $query->orderByDesc('units_sold'),
        };

        // Unique tie-breaker: keeps pagination stable (no duplicates or gaps between pages).
        return $query->orderBy('products.id');
    }

    /** Search suggestions for the header search bar: best matches first. */
    public static function suggestions(string $q, int $limit = 8): Builder
    {
        $term = Product::normalizeForSearch($q);
        $query = self::base();
        if ($term === '') {
            return $query->whereRaw('false');
        }
        self::search($query, $term);
        self::orderByRelevance($query, $term);

        return $query->orderBy('products.id')->limit($limit);
    }

    /**
     * Homepage best sellers: in-stock products that have sold, ranked by units sold in the last
     * $days, then by all-time units. The second key keeps the block filled when recent sales are
     * few (the demo orders age out of the window over time).
     */
    public static function bestSellers(int $days, int $limit): Builder
    {
        $recent = DB::table('order_items')
            ->join('offers', 'offers.id', '=', 'order_items.offer_id')
            ->join('orders', 'orders.id', '=', 'order_items.order_id')
            ->where('orders.paid_at', '>=', now()->subDays($days))
            ->groupBy('offers.product_id')
            ->select('offers.product_id')
            ->selectRaw('sum(order_items.quantity) as recent_units_sold');

        return self::base()
            ->leftJoinSub($recent, 'recent', 'recent.product_id', '=', 'products.id')
            ->selectRaw('coalesce(recent.recent_units_sold, 0) as recent_units_sold')
            ->whereNotNull('summary.lowest_price_cents')
            ->where('sales.units_sold', '>', 0)
            ->orderByDesc('recent_units_sold')
            ->orderByDesc('units_sold')
            ->orderBy('products.id')
            ->limit($limit);
    }

    /** Homepage deals: in-stock products whose cheapest offer is furthest below the retail price. */
    public static function deals(int $limit): Builder
    {
        return self::base()
            ->whereNotNull('summary.lowest_price_cents')
            ->whereColumn('summary.lowest_price_cents', '<', 'products.retail_price_cents')
            ->orderByRaw('(products.retail_price_cents - summary.lowest_price_cents)::float / products.retail_price_cents desc')
            ->orderBy('products.id')
            ->limit($limit);
    }

    /** Active products joined with their in-stock price summary and sales. */
    public static function base(): Builder
    {
        return Product::query()
            ->where('products.is_active', true)
            ->leftJoinSub(self::offerSummary(), 'summary', 'summary.product_id', '=', 'products.id')
            ->leftJoinSub(self::sales(), 'sales', 'sales.product_id', '=', 'products.id')
            ->select('products.*', 'summary.lowest_price_cents', 'summary.cheapest_offer_id')
            ->selectRaw('coalesce(summary.offers_in_stock, 0) as offers_in_stock')
            ->selectRaw('coalesce(sales.units_sold, 0) as units_sold');
    }

    /**
     * Whole-percent discount of a price against the retail price, as shown on cards and offers:
     * rounded half up with integer maths only (no floating-point surprises at exact halves), and
     * 0 when there is no price or it isn't below retail. DISCOUNT_SQL is the same formula in SQL.
     */
    public static function discountPercent(int $retailCents, ?int $priceCents): int
    {
        if ($priceCents === null || $retailCents <= 0 || $priceCents >= $retailCents) {
            return 0;
        }

        return intdiv(($retailCents - $priceCents) * 200 + $retailCents, 2 * $retailCents);
    }

    /**
     * Active products per discount option (at least N% off), counted over the whole catalog like
     * the platform, region and genre counts.
     *
     * @return list<array{min_percent: int, product_count: int}>
     */
    public static function discountCounts(): array
    {
        $columns = implode(', ', array_map(fn ($min) => "count(*) filter (where discount >= {$min}) as at_least_{$min}", self::DISCOUNT_OPTIONS));
        $row = DB::query()->fromSub(self::base()->selectRaw(self::DISCOUNT_SQL.' as discount'), 'p')->selectRaw($columns)->first();

        return array_map(fn ($min) => ['min_percent' => $min, 'product_count' => (int) $row->{"at_least_{$min}"}], self::DISCOUNT_OPTIONS);
    }

    private static function search(Builder $query, string $term): void
    {
        // $term only contains [a-z0-9 ] (normalizeForSearch), so it is safe inside LIKE and regex patterns.
        $query->where(function (Builder $q) use ($term) {
            $q->whereRaw('products.search_text ~ ?', ['\m'.$term]) // a word starts with the term
                ->orWhereRaw('word_similarity(?, products.search_text) >= ?', [$term, self::FUZZY_THRESHOLD]);
        });
    }

    private static function orderByRelevance(Builder $query, string $term): void
    {
        // Exact title, then title starts with the term, then a word starts with it, then fuzzy matches.
        $query->orderByRaw(
            'case when products.search_text = ? then 0 when products.search_text like ? then 1 when products.search_text ~ ? then 2 else 3 end',
            [$term, $term.'%', '\m'.$term],
        )->orderByRaw('word_similarity(?, products.search_text) desc', [$term]);
    }

    /** Per product: cheapest active in-stock offer (price and id) and number of such offers. */
    private static function offerSummary(): QueryBuilder
    {
        $stock = DB::table('product_keys')
            ->select('offer_id')->selectRaw('count(*) as stock')
            ->where('status', ProductKey::STATUS_AVAILABLE)
            ->groupBy('offer_id');

        return DB::table('offers')
            ->joinSub($stock, 'stock', 'stock.offer_id', '=', 'offers.id') // inner join: only offers with stock
            ->where('offers.is_active', true)
            ->groupBy('offers.product_id')
            ->select('offers.product_id')
            ->selectRaw('min(offers.price_cents) as lowest_price_cents')
            ->selectRaw('(array_agg(offers.id order by offers.price_cents, offers.id))[1] as cheapest_offer_id')
            ->selectRaw('count(*) as offers_in_stock');
    }

    /** Per product: units sold across all orders (every order is paid). */
    private static function sales(): QueryBuilder
    {
        return DB::table('order_items')
            ->join('offers', 'offers.id', '=', 'order_items.offer_id')
            ->groupBy('offers.product_id')
            ->select('offers.product_id')
            ->selectRaw('sum(order_items.quantity) as units_sold');
    }
}
