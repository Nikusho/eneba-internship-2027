import { useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useEffect } from 'react';
import { Container } from '@/components/ui/Container';
import { useUser } from '@/lib/auth';
import { MAX_LINES, MAX_QUANTITY, cart, setCartUnauthorizedHandler, showAccountCart, showGuestCart, useCartStatus } from '@/lib/cart';

/** Switches the cart between the guest cart and the signed-in account's cart (lib/cart.ts). */
export function AccountCartSync() {
    const user = useUser();
    const queryClient = useQueryClient();
    const email = user.data?.email;

    useEffect(() => {
        // The session ended elsewhere (another tab logged out): ask who we are again.
        setCartUnauthorizedHandler(() => void queryClient.invalidateQueries({ queryKey: ['auth-user'] }));
    }, [queryClient]);

    useEffect(() => {
        if (user.isPending) return;
        if (email) showAccountCart(email);
        else showGuestCart();
    }, [user.isPending, email]);

    return null;
}

/** A short message about the cart: what couldn't be merged after login, or why a change failed. */
export function CartNotice() {
    const { notice } = useCartStatus();
    if (!notice) return null;

    const message =
        notice.kind === 'error'
            ? notice.message
            : [
                  'We added your guest cart to your account.',
                  notice.notAdded > 0 && `${notice.notAdded} item${notice.notAdded === 1 ? '' : 's'} didn’t fit: a cart holds up to ${MAX_LINES} items.`,
                  notice.unavailable > 0 && `${notice.unavailable} item${notice.unavailable === 1 ? ' is' : 's are'} no longer available.`,
                  notice.reduced > 0 && `${notice.reduced} item${notice.reduced === 1 ? '' : 's'} reduced to ${MAX_QUANTITY} keys, the most per item.`,
              ]
                  .filter(Boolean)
                  .join(' ');

    return (
        <div role="status" className="bg-surface-row">
            <Container className="flex items-start justify-between gap-4 py-3">
                <p className="border-l-4 border-accent pl-3 text-sm font-semibold">{message}</p>
                <button type="button" onClick={cart.dismissNotice} aria-label="Dismiss message" className="-my-2 flex size-11 shrink-0 items-center justify-center hover:text-accent">
                    <X className="size-5" />
                </button>
            </Container>
        </div>
    );
}
