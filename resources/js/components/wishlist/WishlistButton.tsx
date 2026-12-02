import { Heart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useSetWishlisted, useWishlist } from '@/lib/wishlist';

/**
 * Heart toggle in the top-right corner of a product cover (cards and the product page).
 * The parent must be `relative`. A 44px button with a 32px round icon; always visible.
 * Signed in: saves/removes at once (docs/WISHLIST.md). Guest: goes to login, then back here.
 */
export function WishlistButton({ slug, title }: { slug: string; title: string }) {
    const wishlist = useWishlist();
    const setWishlisted = useSetWishlisted();
    const navigate = useNavigate();
    const location = useLocation();
    const saved = wishlist.isSaved(slug);
    const message = wishlist.error?.slug === slug ? wishlist.error.message : null;
    const [showMessage, setShowMessage] = useState(false);

    useEffect(() => {
        if (!message) return;
        setShowMessage(true);
        const timer = setTimeout(() => setShowMessage(false), 5000);
        return () => clearTimeout(timer);
    }, [message, wishlist.error]);

    function toggle() {
        if (wishlist.checkingUser) return;
        if (!wishlist.signedIn) {
            const back = location.pathname + location.search;
            navigate(`/login?reason=wishlist&redirect=${encodeURIComponent(back)}`);
            return;
        }
        setWishlisted(slug, !saved);
    }

    return (
        <div className="absolute top-0 right-0 z-[3]">
            <button
                type="button"
                onClick={toggle}
                aria-pressed={saved}
                aria-label={`Save to wishlist: ${title}`}
                className="group/heart flex size-11 items-center justify-center"
            >
                <span
                    className={`flex size-8 items-center justify-center rounded-full bg-surface-footer/75 transition-colors group-hover/heart:bg-surface-footer ${saved ? 'text-accent' : 'text-fg'}`}
                >
                    <Heart className={`size-[18px] ${saved ? 'fill-current' : ''}`} strokeWidth={2.25} />
                </span>
            </button>
            {message && showMessage && (
                <p role="alert" className="absolute top-full right-1 w-56 bg-surface-footer px-3 py-2 text-xs font-semibold shadow-popover">
                    {message}
                </p>
            )}
        </div>
    );
}

/** Header heart with the number of saved games. 44px touch target, like the cart button. */
export function WishlistHeaderLink() {
    const { signedIn, count } = useWishlist();
    const shown = signedIn ? count : 0;

    return (
        <Link
            to="/wishlist"
            aria-label={shown ? `Wishlist, ${shown} game${shown === 1 ? '' : 's'}` : 'Wishlist'}
            className="relative flex size-11 shrink-0 items-center justify-center hover:text-accent"
        >
            <Heart className="size-7" strokeWidth={1.75} />
            {shown > 0 && (
                <span aria-hidden="true" className="absolute top-0.5 right-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-2xs font-extrabold text-on-accent">
                    {shown > 99 ? '99+' : shown}
                </span>
            )}
        </Link>
    );
}
