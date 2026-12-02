import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiSend } from '@/lib/api';
import { flushCart, resetCart } from '@/lib/cart';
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

export function useLogout() {
    const queryClient = useQueryClient();
    return useMutation({
        // Pending cart and wishlist changes reach the server first, so nothing the user just did is lost.
        mutationFn: async () => {
            await Promise.all([flushCart(), flushWishlist()]);
            return apiSend<void>('POST', '/auth/logout');
        },
        // Signed out either way: if the session had already expired the server answers 401.
        onSettled: () => {
            forgetPrivateData(queryClient, true);
            queryClient.setQueryData(USER_KEY, null);
        },
    });
}

/**
 * Where to go after signing in. Only same-site paths are allowed ("/account", "/store?q=x"),
 * never "//evil.example" or "https://…", so the redirect can't send users to another site.
 */
export function safeRedirect(target: string | null, fallback = '/account'): string {
    if (!target || !target.startsWith('/') || target.startsWith('//') || target.startsWith('/\\')) return fallback;
    return target;
}
