import { Link } from 'react-router';
import { ProductCover } from '@/components/ui/ProductCover';
import { type ProductListItem, productUrl } from '@/lib/catalog';
import { formatPrice } from '@/lib/format';

/**
 * Product card (docs/DESIGN.md §4), measured from the reference:
 * - md and up: vertical card, 3:4 cover with a platform strip, then title (12/18/800), region
 *   (teal caps), retail price + discount, "From" and the price (22/800) on surface-card.
 * - below md: horizontal list row with a small cover.
 * The whole card is one link; its accessible name is the title.
 */
export function ProductCard({ product }: { product: ProductListItem }) {
    return (
        <Link
            to={productUrl(product.slug)}
            className="group flex h-full bg-surface-card transition-shadow hover:shadow-card md:flex-col"
        >
            <div className="relative w-[92px] shrink-0 self-start md:w-full">
                <ProductCover src={product.cover_image_url} slug={product.slug} title={product.title} className="w-full" size="card" />
                <span className="absolute inset-x-0 bottom-0 hidden truncate bg-surface-footer/85 px-3 py-1.5 text-2xs font-extrabold md:block">
                    {product.platform.name}
                </span>
            </div>

            <div className="flex min-w-0 flex-1 flex-col p-3 md:p-[15px]">
                <h3 className="line-clamp-2 text-xs font-extrabold group-hover:underline md:min-h-9">{product.title}</h3>
                <p className="mt-1.5 text-xs font-extrabold text-region uppercase">
                    <span className="md:hidden">{product.platform.name} · </span>
                    {product.region.name}
                </p>

                <div className="mt-auto pt-3">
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
                            <p className="text-xs font-extrabold text-fg-muted">From</p>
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
            </div>
        </Link>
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
            </div>
        </div>
    );
}
