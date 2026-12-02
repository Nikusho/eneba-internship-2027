import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { apiGet, apiSend } from '@/lib/api';

/**
 * The cart lives in the browser (decision D11) and holds only { offer_id, quantity }.
 * Prices and stock always come from the server (POST /api/cart/quote), never from here.
 * Stored in localStorage and kept in sync across tabs.
 */
export type CartItem = { offer_id: number; quantity: number };

/**
 * A random UUID v4 for the checkout's Idempotency-Key. crypto.randomUUID() only exists on HTTPS
 * (secure contexts); getRandomValues() works everywhere, so it's the fallback.
 */
export function newIdempotencyKey(): string {
    if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6]! & 0x0f) | 0x40; // version 4
    bytes[8] = (bytes[8]! & 0x3f) | 0x80; // RFC 4122 variant
    const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const MAX_QUANTITY = 10; // same limit as the API

const STORAGE_KEY = 'marketplace-cart-v1';
const listeners = new Set<() => void>();
let cache: CartItem[] = read();

function read(): CartItem[] {
    try {
        const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
        if (!Array.isArray(parsed)) return [];
        return parsed
            .filter((i): i is CartItem => Number.isInteger(i?.offer_id) && Number.isInteger(i?.quantity) && i.quantity > 0)
            .map((i) => ({ offer_id: i.offer_id, quantity: Math.min(i.quantity, MAX_QUANTITY) }))
            .slice(0, 20);
    } catch {
        return []; // storage blocked or corrupted: start with an empty cart
    }
}

function write(items: CartItem[]) {
    cache = items;
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
        // storage unavailable (private mode…): the cart still works for this page view
    }
    listeners.forEach((notify) => notify());
}

// Another tab changed the cart.
window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) {
        cache = read();
        listeners.forEach((notify) => notify());
    }
});

function subscribe(notify: () => void) {
    listeners.add(notify);
    return () => listeners.delete(notify);
}

export function useCart(): CartItem[] {
    return useSyncExternalStore(subscribe, () => cache);
}

export const cart = {
    add(offerId: number, quantity = 1) {
        const existing = cache.find((i) => i.offer_id === offerId);
        write(
            existing
                ? cache.map((i) => (i.offer_id === offerId ? { ...i, quantity: Math.min(i.quantity + quantity, MAX_QUANTITY) } : i))
                : [...cache, { offer_id: offerId, quantity: Math.min(quantity, MAX_QUANTITY) }],
        );
    },
    setQuantity(offerId: number, quantity: number) {
        write(cache.map((i) => (i.offer_id === offerId ? { ...i, quantity: Math.max(1, Math.min(quantity, MAX_QUANTITY)) } : i)));
    },
    remove(offerId: number) {
        write(cache.filter((i) => i.offer_id !== offerId));
    },
    clear() {
        write([]);
    },
};

/** Total number of keys in the cart (header badge). */
export function useCartCount(): number {
    return useCart().reduce((sum, item) => sum + item.quantity, 0);
}

// ---- server-side quote, checkout and orders (docs/CHECKOUT.md) --------------------------------

export type QuoteLine = {
    offer_id: number;
    requested_quantity: number;
    quantity: number;
    stock: number;
    unit_price_cents: number | null;
    line_total_cents: number;
    problem: null | 'unavailable' | 'out_of_stock' | 'quantity_reduced';
    product: {
        slug: string;
        title: string;
        platform: { name: string; slug: string };
        region: { name: string; code: string };
        cover_image_url: string | null;
    } | null;
    seller: { name: string; rating: number; is_verified: boolean } | null;
};

export type Quote = { lines: QuoteLine[]; total_cents: number; currency: string; has_problems: boolean };

/** Current prices and stock for the cart. Re-fetched whenever the cart changes. */
export function useQuote(items: CartItem[]) {
    return useQuery({
        queryKey: ['cart-quote', items],
        queryFn: async () => (await apiSend<{ data: Quote }>('POST', '/cart/quote', { items })).data,
        enabled: items.length > 0,
        placeholderData: keepPreviousData,
        staleTime: 0,
    });
}

export type Order = {
    reference: string;
    status: string;
    currency: string;
    total_cents: number;
    paid_at: string | null;
    payment_reference: string;
    items: {
        product_title: string;
        product_slug: string | null;
        seller_name: string;
        unit_price_cents: number;
        quantity: number;
        line_total_cents: number;
        keys?: string[];
    }[];
};

/**
 * POST /api/checkout. `idempotencyKey` is created once per checkout attempt, so a double click or a
 * retry sends the same key and the server returns the same order instead of creating another.
 */
export function useCheckout() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ items, expectedTotalCents, idempotencyKey }: { items: CartItem[]; expectedTotalCents: number; idempotencyKey: string }) =>
            apiSend<{ data: Order }>('POST', '/checkout', { items, expected_total_cents: expectedTotalCents }, { 'Idempotency-Key': idempotencyKey }),
        onSuccess: ({ data }) => {
            queryClient.setQueryData(['order', data.reference], { data });
            queryClient.invalidateQueries({ queryKey: ['orders'] });
        },
    });
}

export function useOrders(page: number) {
    return useQuery({
        queryKey: ['orders', page],
        queryFn: ({ signal }) => apiGet<{ data: Order[]; meta: { current_page: number; last_page: number; total: number } }>(`/orders?page=${page}`, signal),
        placeholderData: keepPreviousData,
    });
}

export function useOrder(reference: string) {
    return useQuery({
        queryKey: ['order', reference],
        queryFn: ({ signal }) => apiGet<{ data: Order }>(`/orders/${encodeURIComponent(reference)}`, signal),
        retry: false,
    });
}
