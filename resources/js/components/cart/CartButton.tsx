import { ShoppingCart } from 'lucide-react';
import { Link } from 'react-router';
import { useCartCount } from '@/lib/cart';

/** Header cart icon with the number of keys in the cart. 44px touch target. */
export function CartButton() {
    const count = useCartCount();

    return (
        <Link to="/cart" aria-label={count ? `Cart, ${count} item${count === 1 ? '' : 's'}` : 'Cart, empty'} className="relative flex size-11 shrink-0 items-center justify-center hover:text-accent">
            <ShoppingCart className="size-7" strokeWidth={1.75} />
            {count > 0 && (
                <span aria-hidden="true" className="absolute top-0.5 right-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-2xs font-extrabold text-on-accent">
                    {count > 99 ? '99+' : count}
                </span>
            )}
        </Link>
    );
}
