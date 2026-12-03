import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { ApiError, apiGet, apiSend } from '@/lib/api';
import { flushCart, forgetCheckoutKeys, resetCart } from '@/lib/cart';
import { flushWishlist, resetWishlist } from '@/lib/wishlist';

/** The signed-in user as returned by /api/auth/* (docs/AUTH.md). */
export type User = { name: string; email: string; member_since: string | null };

const USER_KEY = ['auth-user'];

/**
 * Another person may use this browser next: never keep one user's orders, wishlist or cart in memory.
 * On login the cart isn't reset: the guest cart is handed to the new account (lib/cart.ts).
 */
function forgetPrivateData(queryClient: ReturnType<typeof useQueryClient>, loggingOut = false) {
    queryClient.removeQueries({ queryKey: ['orders'] });
    queryClient.removeQueries({ queryKey: ['order'] });
    queryClient.removeQueries({ queryKey: ['wishlist'] });
    queryClient.removeQueries({ queryKey: ['cart-quote'] });
    resetWishlist();
    if (loggingOut) resetCart();
}

/**
 * The current user: `User` when signed in, `null` when not, `undefined` while checking.
 * The session itself lives in an HttpOnly cookie; this only asks the server who we are.
 */
export function useUser() {
    return useQuery({
        queryKey: USER_KEY,
        queryFn: async ({ signal }) => (await apiGet<{ data: User | null }>('/auth/user', signal)).data,
        staleTime: 5 * 60_000,
        retry: false,
    });
}

export function useLogin() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (input: { email: string; password: string }) => apiSend<{ data: User }>('POST', '/auth/login', input),
        onSuccess: ({ data }) => {
            forgetPrivateData(queryClient);
            queryClient.setQueryData(USER_KEY, data);
        },
    });
}

export function useRegister() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (input: { name: string; email: string; password: string }) => apiSend<{ data: User }>('POST', '/auth/register', input),
        onSuccess: ({ data }) => {
            forgetPrivateData(queryClient);
            queryClient.setQueryData(USER_KEY, data);
        },
    });
}

/**
 * Log out (docs/AUTH.md § Logout). Pending cart and wishlist changes reach the server first. The
 * browser counts as signed out only when the server confirms it (204), or says the session had already
 * ended (401). Any other failure (offline, 419, 5xx) keeps the user signed in and is shown as an error,
 * so a failed logout never looks like a successful one. On success, every private thing is forgotten
 * (queries, revealed keys, checkout keys) and other open tabs are told to do the same.
 */
export function useLogout() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async () => {
            await Promise.all([flushCart(), flushWishlist()]);
            try {
                await apiSend<void>('POST', '/auth/logout');
            } catch (error) {
                if (!(error instanceof ApiError && error.status === 401)) throw error;
            }
        },
        onSuccess: () => {
            signedOut(queryClient);
            broadcastLogout();
        },
    });
}

/** The user is signed out: forget all private data in this tab. */
function signedOut(queryClient: ReturnType<typeof useQueryClient>) {
    forgetPrivateData(queryClient, true);
    queryClient.getMutationCache().clear(); // e.g. "Display key" results still held by a mutation
    forgetCheckoutKeys();
    queryClient.setQueryData(USER_KEY, null);
}

// ---- other tabs -------------------------------------------------------------------------------
// A logout in one tab signs out the others at once (they share the session cookie, so the server
// would refuse their next request anyway); they also forget the private data they show.
const CHANNEL = 'marketplace-auth';

function broadcastLogout() {
    try {
        const channel = new BroadcastChannel(CHANNEL);
        channel.postMessage({ type: 'logout' });
        channel.close();
    } catch {
        // BroadcastChannel unsupported: other tabs find out on their next request (401).
    }
}

/** Listens for logouts from other tabs. Mounted once per page (both layouts). */
export function useLogoutFromOtherTabs() {
    const queryClient = useQueryClient();
    useEffect(() => {
        let channel: BroadcastChannel | null = null;
        try {
            channel = new BroadcastChannel(CHANNEL);
            channel.onmessage = (event: MessageEvent<{ type?: string }>) => {
                if (event.data?.type === 'logout') signedOut(queryClient);
            };
        } catch {
            channel = null;
        }
        return () => channel?.close();
    }, [queryClient]);
}

/**
 * Where to go after signing in. Only same-site paths are allowed ("/account", "/store?q=x"),
 * never "//evil.example" or "https://…", so the redirect can't send users to another site.
 */
export function safeRedirect(target: string | null, fallback = '/account'): string {
    if (!target || !target.startsWith('/') || target.startsWith('//') || target.startsWith('/\\')) return fallback;
    return target;
}
