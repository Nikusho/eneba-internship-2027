import { keepPreviousData, useQuery } from '@tanstack/react-query';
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
    cheapest_offer_id: number | null; // cheapest in-stock offer, for the card's quick "Add to cart"
};

export type Offer = {
    id: number;
    seller: { name: string; slug: string; rating: number; reviews_count: number; is_verified: boolean };
    price_cents: number;
    currency: string;
    discount_percent: number;
    stock: number;
    in_stock: boolean;
};

export type RequirementPlatform = 'windows' | 'macos' | 'linux';

/** One tier of PC requirements, as published by the official store; missing values are null. */
export type Requirements = { os: string | null; processor: string | null; memory: string | null; graphics: string | null; directx: string | null; storage: string | null; notes: string | null };

export type ProductDetail =Omit<ProductListItem, 'offers_in_stock' | 'cheapest_offer_id'> & {
    description: string;
    genres: NamedOption[];
    works_on: NamedOption[]; // verified devices for this edition; empty = nothing to show (docs/COMPATIBILITY.md)
    // docs/PRODUCT_DETAILS.md: paragraphs separated by a blank line, gameplay features,
    // PC requirements by platform (only listed platforms), and console facts.
    features: string[];
    system_requirements: Partial<Record<RequirementPlatform, { minimum: Requirements | null; recommended: Requirements | null }>>;
    console_details: { label: string; value: string }[];
    publisher: string | null;
    developer: string | null;
    offers: Offer[]; // in stock first, cheapest first (API order)
};

export type Paginated<T> = {
    data: T[];
    meta: { current_page: number; last_page: number; per_page: number; total: number; from: number | null; to: number | null };
};

export type FilterOption = NamedOption & { product_count: number };

export type CatalogFilters = {
    platforms: FilterOption[];
    regions: (FilterOption & { code: string })[];
    genres: FilterOption[];
    price: { currency: string; min_cents: number | null; max_cents: number | null };
    in_stock_count: number;
    discount_all_count: number; // "All products": everything matching the other filters
    discounts: { min_percent: number; product_count: number }[]; // "at least N% off"
    sorts: string[];
};

export const SORT_LABELS: Record<string, string> = {
    relevance: 'Relevance',
    bestselling: 'Best selling',
    price_asc: 'Price: low to high',
    price_desc: 'Price: high to low',
    newest: 'Newest',
};

/** Filter options (platforms, regions, genres…). Shared by navigation, menus, footer and the store; fetched once. */
/**
 * Filter options and counts (docs/API.md § Filter counts). `query` carries the active filters
 * (storeParams.toFacetQuery), so counts follow them; without it, counts cover the whole catalog
 * (header, footer, homepage). The previous counts stay on screen while new ones load
 * (`isPlaceholderData`): the panel then doesn't disable anything based on them.
 */
export function useCatalogFilters(query = '') {
    return useQuery({
        queryKey: ['catalog-filters', query],
        queryFn: ({ signal }) => apiGet<CatalogFilters>(`/products/filters${query ? `?${query}` : ''}`, signal),
        placeholderData: keepPreviousData,
        staleTime: 5 * 60_000,
    });
}

/** Store listing for an API query string (built by toApiQuery). Keeps the previous page visible while loading. */
export function useProducts(apiQuery: string) {
    return useQuery({
        queryKey: ['products', apiQuery],
        queryFn: ({ signal }) => apiGet<Paginated<ProductListItem>>(`/products?${apiQuery}`, signal),
        placeholderData: keepPreviousData,
        staleTime: 30_000,
    });
}

export function useProduct(slug: string) {
    return useQuery({
        queryKey: ['product', slug],
        queryFn: ({ signal }) => apiGet<{ data: ProductDetail }>(`/products/${encodeURIComponent(slug)}`, signal),
        staleTime: 30_000,
        retry: (count, error) => !(error instanceof Error && 'status' in error && error.status === 404) && count < 1,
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
