import { BadgeCheck, Star } from 'lucide-react';
import { Link } from 'react-router';
import { AddToCartButton } from '@/components/cart/AddToCartButton';
import { ButtonLink } from '@/components/ui/Button';
import { buyNowUrl } from '@/lib/cart';
import type { ProductDetail } from '@/lib/catalog';
import { formatPrice } from '@/lib/format';
import { sellerUrl } from '@/lib/sellers';

/**
 * The best (cheapest in-stock) offer, prominently (docs/DESIGN.md §4). The API already sorts
 * offers in stock first, cheapest first, so it is offers[0] when that one is in stock.
 * Text on surface-raised uses fg / fg-secondary / highlight / positive / accent only (contrast rule).
 * "Buy now" opens an express checkout of this offer only (the cart is left as it is); the icon
 * button adds it to the cart.
 */
export function BuyBox({ product }: { product: ProductDetail }) {
    const best = product.offers[0]?.in_stock ? product.offers[0] : undefined;
    const inStockCount = product.offers.filter((o) => o.in_stock).length;

    return (
        <section aria-labelledby="best-offer-heading" className="bg-surface-raised">
            <div className="p-5">
                <h2 id="best-offer-heading" className="text-xs font-extrabold tracking-wide text-accent uppercase">
                    {best ? 'Lowest price' : 'Currently unavailable'}
                </h2>

                {best ? (
                    <>
                        <p className="mt-4 flex min-h-[18px] items-center gap-2 text-xs font-extrabold">
                            {best.discount_percent > 0 && (
                                <>
                                    <span className="text-fg-secondary line-through">
                                        <span className="sr-only">Retail price </span>
                                        {formatPrice(product.retail_price_cents)}
                                    </span>
                                    <span className="text-positive">-{best.discount_percent}%</span>
                                </>
                            )}
                        </p>
                        <p className="mt-1 text-price-lg font-extrabold">{formatPrice(best.price_cents)}</p>

                        <div className="mt-4 space-y-1 text-sm">
                            <p className="flex flex-wrap items-center gap-x-2">
                                <span className="text-fg-secondary">Sold by</span>
                                <Link to={sellerUrl(best.seller.slug)} className="font-extrabold hover:text-accent hover:underline">
                                    {best.seller.name}
                                </Link>
                                {best.seller.is_verified && (
                                    <span className="inline-flex items-center gap-1 text-highlight">
                                        <BadgeCheck className="size-4" />
                                        <span className="text-xs font-semibold">Verified</span>
                                    </span>
                                )}
                            </p>
                            <p className="flex items-center gap-1 text-fg-secondary">
                                <Star className="size-4 fill-accent text-accent" />
                                <span className="font-semibold text-fg">{best.seller.rating.toFixed(1)}</span>
                                seller rating
                            </p>
                            <p className={best.stock <= 2 ? 'font-semibold text-accent' : 'text-fg-secondary'}>
                                {best.stock <= 2 ? `Only ${best.stock} left` : `${best.stock} in stock`}
                            </p>
                        </div>
                        <div className="mt-5 flex gap-3">
                            <ButtonLink to={buyNowUrl(best.id)} size="lg" className="flex-1" aria-label={`Buy now: ${product.title} from ${best.seller.name}`}>
                                Buy now
                            </ButtonLink>
                            <AddToCartButton offerId={best.id} iconOnly size="lg" className="w-14" label={`Add to cart: ${product.title} from ${best.seller.name}`} />
                        </div>
                    </>
                ) : (
                    <p className="mt-3 text-sm text-fg-secondary">All sellers are out of stock for this product right now.</p>
                )}
            </div>

            {product.offers.length > 1 && (
                <a href="#offers" className="flex min-h-12 items-center justify-center border-t border-surface-page px-5 text-sm text-accent hover:underline">
                    {inStockCount > 1 && best
                        ? `Compare ${inStockCount} offers from ${formatPrice(best.price_cents)}`
                        : `See all ${product.offers.length} offers`}
                </a>
            )}
        </section>
    );
}
