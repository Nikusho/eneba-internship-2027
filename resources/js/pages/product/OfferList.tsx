import { BadgeCheck, Star } from 'lucide-react';
import { Link } from 'react-router';
import { AddToCartButton } from '@/components/cart/AddToCartButton';
import { ButtonLink } from '@/components/ui/Button';
import { SellerAvatar } from '@/components/ui/SellerAvatar';
import { buyNowUrl } from '@/lib/cart';
import type { Offer, ProductDetail } from '@/lib/catalog';
import { formatCount, formatPrice } from '@/lib/format';
import { sellerUrl } from '@/lib/sellers';

/**
 * Seller comparison: every active offer, in stock first and cheapest first (API order).
 * Each row: the seller on the left; price, "Add to cart" (outlined icon) and "Buy now" on the right.
 * Both actions use THAT row's offer, so any seller can be chosen, not just the cheapest.
 * "Buy now" opens an express checkout of only this offer; the cart is left as it is.
 * The cheapest in-stock offer is marked "Lowest price": a fact, not a recommendation.
 */
export function OfferList({ product }: { product: ProductDetail }) {
    const lowestId = product.offers[0]?.in_stock ? product.offers[0].id : null;

    return (
        <section id="offers" aria-labelledby="offers-heading" className="scroll-mt-5">
            <h2 id="offers-heading" className="text-lg font-extrabold">
                Compare sellers <span className="font-semibold text-fg-secondary">({product.offers.length})</span>
            </h2>
            <ul className="mt-4 space-y-2">
                {product.offers.map((offer) => (
                    <OfferRow key={offer.id} offer={offer} retailCents={product.retail_price_cents} lowest={offer.id === lowestId} productTitle={product.title} />
                ))}
            </ul>
        </section>
    );
}

function OfferRow({ offer, retailCents, lowest, productTitle }: { offer: Offer; retailCents: number; lowest: boolean; productTitle: string }) {
    const seller = offer.seller.name;

    return (
        <li
            className={`flex flex-col gap-3 bg-surface-row p-4 md:flex-row md:items-center md:gap-5 md:px-5 ${lowest ? 'outline outline-1 -outline-offset-1 outline-highlight' : ''}`}
        >
            {/* Seller */}
            <div className="flex min-w-0 flex-1 items-center gap-3">
                <SellerAvatar name={seller} slug={offer.seller.slug} />
                <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <Link to={sellerUrl(offer.seller.slug)} className="text-sm font-extrabold hover:text-accent hover:underline md:text-base">
                            {seller}
                        </Link>
                        {lowest && <span className="rounded-full border border-highlight px-2 text-2xs leading-4 font-extrabold text-highlight uppercase">Lowest price</span>}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-fg-secondary">
                        {offer.seller.is_verified && (
                            <span className="inline-flex items-center gap-1 text-highlight">
                                <BadgeCheck className="size-4" /> Verified seller
                            </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                            <Star className="size-3.5 fill-accent text-accent" />
                            <span className="font-semibold text-fg">{offer.seller.rating.toFixed(1)}</span>
                            <span>({formatCount(offer.seller.reviews_count)} reviews)</span>
                        </span>
                    </p>
                </div>
            </div>

            {/* Price and actions */}
            <div className="flex items-center justify-between gap-4 md:justify-end md:gap-5">
                <div className="md:text-right">
                    <p className="min-h-4 text-xs font-extrabold">
                        {offer.discount_percent > 0 && (
                            <>
                                <span className="text-fg-muted line-through">
                                    <span className="sr-only">Retail price </span>
                                    {formatPrice(retailCents)}
                                </span>{' '}
                                <span className="text-positive">-{offer.discount_percent}%</span>
                            </>
                        )}
                    </p>
                    <p className={`text-lg font-extrabold md:text-[20px] md:leading-[25px] ${offer.in_stock ? '' : 'text-fg-muted'}`}>{formatPrice(offer.price_cents)}</p>
                    <p className={`text-xs ${!offer.in_stock ? 'text-fg-muted' : offer.stock <= 2 ? 'font-semibold text-accent' : 'text-fg-secondary'}`}>
                        {!offer.in_stock ? 'Out of stock' : offer.stock <= 2 ? `Only ${offer.stock} left` : `${offer.stock} in stock`}
                    </p>
                </div>
                {offer.in_stock && (
                    <div className="flex shrink-0 gap-2">
                        <AddToCartButton offerId={offer.id} iconOnly size="lg" className="w-11" label={`Add to cart: ${productTitle} from ${seller}`} />
                        <ButtonLink to={buyNowUrl(offer.id)} size="lg" aria-label={`Buy now: ${productTitle} from ${seller}`}>
                            Buy now
                        </ButtonLink>
                    </div>
                )}
            </div>
        </li>
    );
}
