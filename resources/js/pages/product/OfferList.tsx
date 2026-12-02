import { Link } from 'react-router';
import { BadgeCheck, Star } from 'lucide-react';
import { AddToCartButton } from '@/components/cart/AddToCartButton';
import type { Offer, ProductDetail } from '@/lib/catalog';
import { formatCount, formatPrice } from '@/lib/format';
import { SellerAvatar } from '@/components/ui/SellerAvatar';
import { sellerUrl } from '@/lib/sellers';

/**
 * Seller comparison: every active offer, in stock first and cheapest first (API order),
 * on the darker surface-row band like the reference's "Recommended offers".
 */
export function OfferList({ product }: { product: ProductDetail }) {
    const bestId = product.offers[0]?.in_stock ? product.offers[0].id : null;

    return (
        <section id="offers" aria-labelledby="offers-heading" className="scroll-mt-5">
            <h2 id="offers-heading" className="text-lg font-extrabold">
                Compare sellers <span className="font-semibold text-fg-secondary">({product.offers.length})</span>
            </h2>
            <ul className="mt-4 space-y-2">
                {product.offers.map((offer) => (
                    <OfferRow key={offer.id} offer={offer} retailCents={product.retail_price_cents} best={offer.id === bestId} productTitle={product.title} />
                ))}
            </ul>
        </section>
    );
}

function OfferRow({ offer, retailCents, best, productTitle }: { offer: Offer; retailCents: number; best: boolean; productTitle: string }) {
    return (
        <li className={`grid grid-cols-[40px_1fr_auto] items-center md:grid-cols-[40px_1fr_auto_auto] gap-x-4 gap-y-1 bg-surface-row p-4 md:px-5 ${best ? 'outline outline-1 -outline-offset-1 outline-highlight' : ''}`}>
            <SellerAvatar name={offer.seller.name} slug={offer.seller.slug} />

            <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Link to={sellerUrl(offer.seller.slug)} className="text-sm font-extrabold hover:text-accent hover:underline md:text-base">
                        {offer.seller.name}
                    </Link>
                    {best && <span className="rounded-full border border-highlight px-2 text-2xs leading-4 font-extrabold text-highlight uppercase">Best price</span>}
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

            <div className="text-right">
                {offer.discount_percent > 0 && (
                    <p className="text-xs font-extrabold">
                        <span className="text-fg-muted line-through">
                            <span className="sr-only">Retail price </span>
                            {formatPrice(retailCents)}
                        </span>{' '}
                        <span className="text-positive">-{offer.discount_percent}%</span>
                    </p>
                )}
                <p className={`text-lg font-extrabold md:text-[20px] md:leading-[25px] ${offer.in_stock ? '' : 'text-fg-muted'}`}>{formatPrice(offer.price_cents)}</p>
                <p className={`text-xs ${!offer.in_stock ? 'text-fg-muted' : offer.stock <= 2 ? 'font-semibold text-accent' : 'text-fg-secondary'}`}>
                    {!offer.in_stock ? 'Out of stock' : offer.stock <= 2 ? `Only ${offer.stock} left` : `${offer.stock} in stock`}
                </p>
            </div>
            {offer.in_stock && (
                <div className="col-span-3 flex justify-end md:col-span-1 md:col-start-4 md:row-start-1">
                    <AddToCartButton offerId={offer.id} className="w-full md:w-auto" size="lg" label={`Add ${productTitle} from ${offer.seller.name} to cart`} />
                </div>
            )}
        </li>
    );
}
