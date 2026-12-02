import { useEffect, useRef } from 'react';
import { ProductCard, ProductCardSkeleton } from '@/components/catalog/ProductCard';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Notice } from '@/components/ui/Notice';
import { useDocumentTitle } from '@/lib/hooks';
import { useWishlist } from '@/lib/wishlist';

const GRID = 'mt-6 grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-5';

/**
 * /wishlist: the signed-in user's saved games as product cards (docs/WISHLIST.md). Each card
 * keeps its heart (remove), "Add to cart" (cheapest offer) and "View offers".
 */
export function WishlistPage() {
    useDocumentTitle('Wishlist');
    const wishlist = useWishlist();
    const { items, count } = wishlist;
    const heading = useRef<HTMLHeadingElement>(null);
    const shown = useRef(items.length);

    // Removing a game unmounts its card, and with it the focused heart: keep keyboard users on the page.
    useEffect(() => {
        if (items.length < shown.current && (document.activeElement === document.body || !document.activeElement)) heading.current?.focus();
        shown.current = items.length;
    }, [items.length]);

    return (
        <Container className="py-8 md:py-12">
            <h1 ref={heading} tabIndex={-1} className="text-[24px] leading-[30px] font-bold outline-none lg:text-display">
                Wishlist
                {wishlist.signedIn && wishlist.query.isSuccess && count > 0 && (
                    <span className="ml-2 text-fg-secondary">
                        ({count} {count === 1 ? 'game' : 'games'})
                    </span>
                )}
            </h1>
            {content()}
        </Container>
    );

    function content() {
        if (wishlist.checkingUser || (wishlist.signedIn && wishlist.query.isPending)) {
            return (
                <div className={GRID} aria-busy="true" aria-label="Loading your wishlist">
                    {Array.from({ length: 5 }, (_, i) => (
                        <ProductCardSkeleton key={i} />
                    ))}
                </div>
            );
        }

        if (!wishlist.signedIn) {
            return (
                <div className="mt-6">
                    <Notice
                        role="status"
                        title="Log in to see your wishlist"
                        action={
                            <div className="flex flex-wrap gap-3">
                                <ButtonLink to="/login?redirect=%2Fwishlist">Log in</ButtonLink>
                                <ButtonLink to="/register?redirect=%2Fwishlist" variant="outline">
                                    Create an account
                                </ButtonLink>
                            </div>
                        }
                    >
                        Save games with the heart on any cover and find them here on every device you use.
                    </Notice>
                </div>
            );
        }

        if (wishlist.query.isError) {
            return (
                <div className="mt-6">
                    <Notice role="alert" title="Your wishlist couldn’t be loaded" action={<Button onClick={() => wishlist.query.refetch()}>Try again</Button>}>
                        Check your connection and try again.
                    </Notice>
                </div>
            );
        }

        if (items.length === 0) {
            return (
                <div className="mt-6">
                    <Notice role="status" title="Your wishlist is empty" action={<ButtonLink to="/store">Browse games</ButtonLink>}>
                        Tap the heart on any game to save it for later.
                    </Notice>
                </div>
            );
        }

        return (
            <ul className={GRID} aria-label="Saved games">
                {items.map((product) => (
                    <li key={product.slug}>
                        <ProductCard product={product} />
                    </li>
                ))}
            </ul>
        );
    }
}
