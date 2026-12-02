import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { AddToCartButton } from '@/components/cart/AddToCartButton';
import { ButtonLink } from '@/components/ui/Button';
import { ProductCover } from '@/components/ui/ProductCover';
import { WishlistButton } from '@/components/wishlist/WishlistButton';
import { type ProductListItem, productUrl } from '@/lib/catalog';
import { formatPrice } from '@/lib/format';

/**
 * Product card (docs/DESIGN.md §4), used on the homepage rails and the store (including search results).
 * - md and up: vertical card, 3:4 cover, then the info panel: platform strip (riding on top of the panel),
 *   title (12/18/800), region (teal caps), retail price + discount, "From" and the price.
 * - below md: horizontal list row with a small cover and a cart icon button.
 *
 * The wishlist heart sits in the cover's top-right corner, always visible.
 * Quick actions ("Add to cart" for the cheapest in-stock offer, "View offers"), like eneba.com:
 * on devices that can hover, the info panel sits lower with the actions clipped below the card, and
 * slides up over the cover on hover or keyboard focus (transform only, so nothing else moves).
 * Touch screens at md+ always show the actions; phones get the icon button.
 *
 * overflow-clip (not hidden): the clipped actions must never scroll the card when focused.
 * No nested controls: a full-card link sits behind the panel (hidden from keyboard and screen readers,
 * since the title link is the real one); the panel lets clicks through except on its own links/buttons.
 */

// Height of the actions block: 35px buttons, 8px gap, 15px top padding (the panel's own padding, so the
// hidden buttons start exactly at the card's bottom edge and the revealed panel is evenly spaced).
const ACTIONS_HEIGHT = { inStock: '93px', outOfStock: '50px' };

/** `sellerPrice`: the card shows one seller's own offer (seller profile), so the price isn't "From". */
export function ProductCard({ product, sellerPrice = false }: { product: ProductListItem; sellerPrice?: boolean }) {
    const url = productUrl(product.slug);
    const offerId = product.in_stock ? product.cheapest_offer_id : null;
    const actionsHeight = { '--actions': offerId ? ACTIONS_HEIGHT.inStock : ACTIONS_HEIGHT.outOfStock } as CSSProperties;

    return (
        <article className="group relative flex h-full overflow-clip bg-surface-card transition-shadow hover:shadow-card md:flex-col" style={actionsHeight}>
            <div className="relative w-[92px] shrink-0 self-start md:w-full">
                <ProductCover src={product.cover_image_url} slug={product.slug} title={product.title} className="w-full" size="card" />
                {/* Above the full-card link and the sliding panel, so it is never covered. */}
                <WishlistButton slug={product.slug} title={product.title} />
            </div>

            {/* The whole card opens the product; the title link below is the accessible one. */}
            <Link to={url} tabIndex={-1} aria-hidden="true" className="absolute inset-0 z-[1]" />

            <div
                className={[
                    'pointer-events-none relative z-[2] flex min-w-0 flex-1 flex-col bg-surface-card p-3 md:p-[15px]',
                    // Hover devices, md+: actions start clipped below the card and slide in.
                    'md:can-hover:mb-[calc(var(--actions)*-1)]',
                    'md:can-hover:group-hover:-translate-y-(--actions) md:can-hover:group-focus-within:-translate-y-(--actions)',
                    'motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-in-out',
                ].join(' ')}
            >
                <span className="absolute inset-x-0 bottom-full hidden truncate bg-surface-footer/85 px-3 py-1.5 text-2xs font-extrabold md:block">
                    {product.platform.name}
                </span>

                <h3 className="line-clamp-2 text-xs font-extrabold md:min-h-9">
                    <Link to={url} className="pointer-events-auto group-hover:underline">
                        {product.title}
                    </Link>
                </h3>
                <p className="mt-1.5 text-xs font-extrabold text-region uppercase">
                    <span className="md:hidden">{product.platform.name} · </span>
                    {product.region.name}
                </p>

                <div className="mt-auto pt-3 max-md:pr-14">
                    {product.in_stock && product.lowest_price_cents !== null ? (
                        <>
                            <p className="flex min-h-[18px] items-center gap-1.5 text-xs font-extrabold">
                                {product.discount_percent > 0 && (
                                    <>
                                        <span className="text-fg-muted line-through">{formatPrice(product.retail_price_cents)}</span>
                                        <span className="text-positive">-{product.discount_percent}%</span>
                                    </>
                                )}
                            </p>
                            <p className="text-xs font-extrabold text-fg-muted">{sellerPrice ? 'Price' : 'From'}</p>
                            <p className="text-price font-extrabold">{formatPrice(product.lowest_price_cents)}</p>
                        </>
                    ) : (
                        <>
                            <p className="min-h-[18px]" />
                            <p className="text-xs font-extrabold text-fg-muted">Unavailable</p>
                            <p className="text-price font-extrabold text-fg-secondary">Out of stock</p>
                        </>
                    )}
                </div>

                {/* md+: quick actions */}
                <div className="pointer-events-auto hidden flex-col gap-2 pt-[15px] md:flex">
                    {offerId && (
                        <AddToCartButton offerId={offerId} variant="primary" textOnly alwaysLabel label={`Add to cart: ${product.title}`} className="w-full" />
                    )}
                    <ButtonLink to={url} variant="outline" aria-label={`View offers: ${product.title}`} className="w-full">
                        View offers
                    </ButtonLink>
                </div>
            </div>

            {/* Phones: cart icon button at the bottom right of the row. */}
            {offerId && (
                <div className="absolute right-3 bottom-3 z-[2] md:hidden">
                    <AddToCartButton offerId={offerId} iconOnly size="lg" className="w-11" label={`Add to cart: ${product.title}`} />
                </div>
            )}
        </article>
    );
}

/** Same footprint as ProductCard, so content doesn't jump when data arrives. */
export function ProductCardSkeleton() {
    return (
        <div aria-hidden="true" className="flex bg-surface-card md:flex-col">
            <div className="aspect-[3/4] w-[92px] shrink-0 animate-pulse bg-surface-row md:w-full" />
            <div className="flex flex-1 flex-col gap-2 p-3 md:p-[15px]">
                <div className="h-3 w-4/5 animate-pulse bg-surface-row" />
                <div className="h-3 w-1/2 animate-pulse bg-surface-row md:mb-3" />
                <div className="h-3 w-1/3 animate-pulse bg-surface-row" />
                <div className="mt-auto h-[22px] w-1/2 animate-pulse bg-surface-row" />
                {/* Touch screens at md+ show the actions block (93px, minus the 8px gap above). */}
                <div className="hidden h-[85px] md:block md:can-hover:hidden" />
            </div>
        </div>
    );
}
