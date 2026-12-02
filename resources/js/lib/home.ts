import { useQuery } from '@tanstack/react-query';
import { apiGet } from '@/lib/api';
import type { ProductListItem } from '@/lib/catalog';

/** Homepage API (docs/HOMEPAGE.md): a layout, then one endpoint per block. */

export type HomeBlock = {
    id: number;
    type: string; // 'banner' | 'best_sellers' | 'deals'; unknown types are ignored by the page
    title: string;
    endpoint: string; // e.g. "/api/home/deals?limit=8"
    see_all_url: string | null; // e.g. "/store?sort=bestselling"; null = no "See all" link
    settings: { limit?: number; days?: number };
};

export type BannerImageVariant = { url: string; width: number; height: number; crop: 'wide' | 'narrow' };

/** A homepage banner (docs/HOMEPAGE.md § Banners). All text, links and artwork come from the API. */
export type Banner = {
    id: number;
    slug: string;
    placement: 'hero' | 'side';
    eyebrow: string | null;
    title: string;
    subtitle: string | null;
    cta_label: string | null;
    cta_url: string | null;
    image: { url: string; variants: BannerImageVariant[] } | null; // null: our gradient fallback
};

export function useHomeLayout() {
    return useQuery({
        queryKey: ['home-layout'],
        queryFn: ({ signal }) => apiGet<{ data: HomeBlock[] }>('/home', signal),
        staleTime: 60_000,
    });
}

/**
 * One block's content, from the endpoint the layout gave it. Only our own homepage API is
 * accepted, so a bad layout row can't make the page call anything else.
 */
export function useHomeBlock<T>(endpoint: string) {
    const safe = endpoint.startsWith('/api/home/');
    return useQuery({
        queryKey: ['home-block', endpoint],
        queryFn: ({ signal }) => apiGet<{ data: T }>(endpoint.replace(/^\/api/, ''), signal),
        enabled: safe,
        staleTime: 60_000,
        retry: 1,
    });
}

export type ProductBlockData = ProductListItem[];
