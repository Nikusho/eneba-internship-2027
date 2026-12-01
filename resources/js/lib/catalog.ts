import { useQuery } from '@tanstack/react-query';
import { apiGet } from '@/lib/api';

/** Types for the catalog API (docs/API.md). Money is always integer cents. */

export type NamedOption = { name: string; slug: string };

export type ProductListItem = {
    slug: string;
    title: string;
    platform: NamedOption;
    region: NamedOption & { code: string };
    cover_image_url: string | null;
    release_date: string | null;
    currency: string;
    retail_price_cents: number;
    lowest_price_cents: number | null;
    discount_percent: number;
    in_stock: boolean;
    offers_in_stock: number;
};

export type FilterOption = NamedOption & { product_count: number };

export type CatalogFilters = {
    platforms: FilterOption[];
    regions: (FilterOption & { code: string })[];
    genres: FilterOption[];
    price: { currency: string; min_cents: number | null; max_cents: number | null };
    sorts: string[];
};

/** Filter options (platforms, regions, genres…). Shared by the navigation, menus and footer; fetched once. */
export function useCatalogFilters() {
    return useQuery({
        queryKey: ['catalog-filters'],
        queryFn: ({ signal }) => apiGet<CatalogFilters>('/products/filters', signal),
        staleTime: 5 * 60_000,
    });
}

/** Store URL for a set of filters, e.g. storeUrl({ platform: 'steam' }) → /store?platform[]=steam */
export function storeUrl(params: { q?: string; platform?: string; genre?: string; sort?: string } = {}): string {
    const search = new URLSearchParams();
    if (params.q) search.set('q', params.q);
    if (params.platform) search.append('platform[]', params.platform);
    if (params.genre) search.append('genre[]', params.genre);
    if (params.sort) search.set('sort', params.sort);
    const query = search.toString();

    return query ? `/store?${query}` : '/store';
}

export function productUrl(slug: string): string {
    return `/product/${slug}`;
}
