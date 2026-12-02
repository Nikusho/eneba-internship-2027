import { useQuery } from '@tanstack/react-query';
import { apiGet } from '@/lib/api';

/** A seller's public profile (GET /api/sellers/{slug}, docs/SELLERS.md). Statistics are calculated by the API. */
export type SellerProfile = {
    name: string;
    slug: string;
    rating: number;
    reviews_count: number;
    is_verified: boolean;
    member_since: string | null; // YYYY-MM-DD
    about: string | null;
    stats: { completed_sales: number; active_offers: number; offers_in_stock: number };
};

export function sellerUrl(slug: string): string {
    return `/sellers/${slug}`;
}

export function useSeller(slug: string) {
    return useQuery({
        queryKey: ['seller', slug],
        queryFn: async ({ signal }) => (await apiGet<{ data: SellerProfile }>(`/sellers/${encodeURIComponent(slug)}`, signal)).data,
        staleTime: 60_000,
        retry: false,
    });
}
