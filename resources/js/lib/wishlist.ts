import { type QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { ApiError, apiGet, apiSend } from '@/lib/api';
import { useUser } from '@/lib/auth';
import type { ProductListItem } from '@/lib/catalog';

/**
 * The signed-in user's wishlist (docs/WISHLIST.md).
 *
 * The server list is loaded once per session (TanStack Query, keyed by the user, so one account's
 * list can never be shown to another). Clicks update the screen at once through local
 * "pending" values, then sync with the server:
 *   - per product, requests run one at a time and only the latest wish is sent, so rapid clicks
 *     can't arrive out of order or leave the screen and the server disagreeing;
 *   - after a product is in sync, the list is re-fetched and the pending value dropped;
 *   - on an error the pending value is dropped (the screen returns to the server's state) and a
 *     short message is shown next to that product's heart.
 * Logging in or out calls resetWishlist(): pending values are dropped and in-flight syncs stop.
 */

export const WISHLIST_LIMIT = 100; // same as the API

const pending = new Map<string, boolean>(); // slug → wanted state, until the server agrees
const syncing = new Map<string, Promise<void>>();
let generation = 0; // bumped on login/logout: older syncs stop touching the screen
type WishlistError = { slug: string; message: string };
let error: WishlistError | null = null;
let snapshot: { pending: Map<string, boolean>; error: WishlistError | null } = { pending: new Map(pending), error };

const listeners = new Set<() => void>();
function emit() {
    snapshot = { pending: new Map(pending), error };
    listeners.forEach((notify) => notify());
}
function subscribe(notify: () => void) {
    listeners.add(notify);
    return () => listeners.delete(notify);
}

const listKey = (email: string | undefined) => ['wishlist', email ?? 'guest'];

/** Wait (up to `ms`) until pending wishlist changes have reached the server (before logging out). */
export async function flushWishlist(ms = 8000) {
    await Promise.race([Promise.allSettled([...syncing.values()]), new Promise((resolve) => setTimeout(resolve, ms))]);
}

/** Forget everything local (login, logout, another account). */
export function resetWishlist() {
    generation++;
    pending.clear();
    syncing.clear();
    error = null;
    emit();
}

/** The current user's wishlist, with pending clicks already applied. */
export function useWishlist() {
    const user = useUser();
    const email = user.data?.email;
    const query = useQuery({
        queryKey: listKey(email),
        queryFn: async ({ signal }) => (await apiGet<{ data: ProductListItem[] }>('/wishlist', signal)).data,
        enabled: Boolean(email),
        staleTime: Infinity, // our own changes re-fetch it; nothing else changes it
    });
    const local = useSyncExternalStore(subscribe, () => snapshot);

    const server = new Set((query.data ?? []).map((p) => p.slug));
    const isSaved = (slug: string) => local.pending.get(slug) ?? server.has(slug);
    let count = server.size;
    for (const [slug, wanted] of local.pending) {
        if (wanted && !server.has(slug)) count++;
        if (!wanted && server.has(slug)) count--;
    }

    return {
        signedIn: Boolean(email),
        checkingUser: user.isPending,
        query,
        items: (query.data ?? []).filter((p) => isSaved(p.slug)),
        count,
        isSaved,
        error: local.error,
    };
}

/** Save or remove a product. Returns at once; the server sync runs in the background. */
export function useSetWishlisted() {
    const queryClient = useQueryClient();
    const email = useUser().data?.email;

    return (slug: string, wanted: boolean) => {
        if (!email) return;
        pending.set(slug, wanted);
        if (error?.slug === slug) error = null;
        emit();
        if (!syncing.has(slug)) syncing.set(slug, sync(queryClient, email, slug, generation));
    };
}

async function sync(queryClient: QueryClient, email: string, slug: string, gen: number) {
    let sent: boolean | undefined;
    try {
        for (;;) {
            while (gen === generation && pending.has(slug) && pending.get(slug) !== sent) {
                const wanted = pending.get(slug)!;
                await apiSend<void>(wanted ? 'PUT' : 'DELETE', `/wishlist/${encodeURIComponent(slug)}`);
                sent = wanted;
            }
            if (gen !== generation) return;
            await queryClient.refetchQueries({ queryKey: listKey(email), exact: true });
            if (gen !== generation) return;
            if (pending.get(slug) === sent) {
                pending.delete(slug); // the server list now says the same
                emit();
                return;
            }
            // Clicked again while re-fetching: send the new wish.
        }
    } catch (e) {
        if (gen !== generation) return;
        pending.delete(slug);
        error = { slug, message: errorMessage(e) };
        emit();
        void queryClient.refetchQueries({ queryKey: listKey(email), exact: true });
    } finally {
        if (gen === generation) syncing.delete(slug);
    }
}

function errorMessage(e: unknown): string {
    if (e instanceof ApiError && e.status === 422) return `Your wishlist is full (${WISHLIST_LIMIT} games). Remove one to save another.`;
    if (e instanceof ApiError && (e.status === 401 || e.status === 419)) return 'Your session expired. Please log in again.';
    if (e instanceof ApiError && e.status === 404) return 'This game is no longer available.';
    if (e instanceof ApiError && e.status === 429) return 'Too many changes. Please wait a moment.';
    return 'Couldn’t update your wishlist. Check your connection and try again.';
}
