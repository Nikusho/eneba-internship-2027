import { BadgeCheck, CalendarDays, ChevronRight, PackageCheck, ShoppingBag, Star, Tag } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Notice } from '@/components/ui/Notice';
import { SellerAvatar } from '@/components/ui/SellerAvatar';
import { ApiError } from '@/lib/api';
import { formatCount } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { type SellerProfile, useSeller } from '@/lib/sellers';
import { Catalog } from '@/pages/store/StorePage';

/**
 * /sellers/:slug: a seller's profile (from GET /api/sellers/{slug}) and their offers, using the
 * store's catalog (filters with faceted counts, sort, pagination, URL) scoped to this seller.
 * Cards show this seller's own price, stock and offer (docs/SELLERS.md).
 */
export function SellerPage() {
    const { slug = '' } = useParams();
    const seller = useSeller(slug);
    useDocumentTitle(seller.data ? `${seller.data.name}, seller` : 'Seller');

    if (seller.isError) {
        const notFound = seller.error instanceof ApiError && seller.error.status === 404;
        return (
            <Container className="py-8 md:py-12">
                <Notice
                    role="alert"
                    title={notFound ? 'Seller not found' : 'This seller couldn’t be loaded'}
                    action={<ButtonLink to="/store">Browse all games</ButtonLink>}
                >
                    {notFound ? 'This seller doesn’t exist or is no longer on the marketplace.' : 'Check your connection and try again.'}
                </Notice>
            </Container>
        );
    }

    return (
        <Container className="pt-5 pb-4">
            <nav aria-label="Breadcrumb">
                <ol className="flex items-center gap-1.5 text-sm text-fg-secondary">
                    <li>
                        <Link to="/store" className="hover:text-fg hover:underline">
                            Store
                        </Link>
                    </li>
                    <li aria-hidden="true">
                        <ChevronRight className="size-4" />
                    </li>
                    <li aria-current="page" className="text-fg">
                        {seller.data?.name ?? '…'}
                    </li>
                </ol>
            </nav>

            {seller.data ? <ProfileHeader seller={seller.data} /> : <ProfileSkeleton />}

            <h2 className="mt-8 text-[22px] leading-[28px] font-bold lg:mt-10 lg:text-display">
                {seller.data ? `Offers from ${seller.data.name}` : 'Offers'}
            </h2>
            <Catalog seller={slug} />
        </Container>
    );
}

/**
 * Compact profile bar: avatar, name and badge, then one row of statistics (icon, value, label)
 * from the API, then the full description (never shortened, so everyone can read all of it).
 */
function ProfileHeader({ seller }: { seller: SellerProfile }) {
    const since = seller.member_since ? new Date(`${seller.member_since}T00:00:00`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : null;
    const stats: { icon: typeof Star; value: string; label: string; tint: string }[] = [
        { icon: Star, value: seller.rating.toFixed(1), label: `rating · ${formatCount(seller.reviews_count)} review${seller.reviews_count === 1 ? '' : 's'}`, tint: 'text-accent' },
        { icon: ShoppingBag, value: formatCount(seller.stats.completed_sales), label: 'completed sales', tint: 'text-highlight' },
        { icon: Tag, value: formatCount(seller.stats.active_offers), label: 'active offers', tint: 'text-highlight' },
        { icon: PackageCheck, value: formatCount(seller.stats.offers_in_stock), label: 'in stock', tint: 'text-highlight' },
        ...(since ? [{ icon: CalendarDays, value: since, label: 'member since', tint: 'text-highlight' }] : []),
    ];

    return (
        <section aria-labelledby="seller-name" className="mt-5 flex gap-4 bg-surface-card p-4 md:gap-5 md:p-5">
            <SellerAvatar name={seller.name} slug={seller.slug} size="lg" />
            <div className="min-w-0 flex-1">
                <h1 id="seller-name" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[22px] leading-[28px] font-bold md:text-[26px] md:leading-[32px]">
                    {seller.name}
                    {seller.is_verified && (
                        <span className="inline-flex items-center gap-1 text-sm font-semibold text-highlight">
                            <BadgeCheck className="size-5" /> Verified seller
                        </span>
                    )}
                </h1>
                {/* Statistics spread evenly over the full width (equal columns, dividers on wide screens); 3, then 2 columns on smaller screens. */}
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-x-0">
                    {stats.map(({ icon: Icon, value, label, tint }, i) => (
                        <div key={label} className={`flex min-w-0 items-center gap-2 lg:justify-center lg:px-4 ${i > 0 ? 'lg:border-l lg:border-surface-row' : 'lg:justify-start lg:pl-0'}`}>
                            <Icon aria-hidden="true" className={`size-5 shrink-0 ${tint} ${Icon === Star ? 'fill-current' : ''}`} />
                            <div className="flex flex-col-reverse leading-tight">
                                <dt className="text-xs text-fg-secondary">{label}</dt>
                                <dd className="text-base font-extrabold">{value}</dd>
                            </div>
                        </div>
                    ))}
                </dl>
                {seller.about && <p className="mt-3 max-w-3xl text-sm text-fg-secondary">{seller.about}</p>}
            </div>
        </section>
    );
}

/** Same footprint as the profile bar, so nothing jumps when it arrives. */
function ProfileSkeleton() {
    return (
        <div aria-hidden="true" className="mt-5 flex gap-4 bg-surface-card p-4 md:gap-5 md:p-5">
            <div className="size-14 shrink-0 animate-pulse bg-surface-row md:size-16" />
            <div className="flex-1 space-y-3">
                <div className="h-7 w-48 animate-pulse bg-surface-row" />
                <div className="h-9 w-full max-w-2xl animate-pulse bg-surface-row" />
                <div className="h-4 w-80 max-w-full animate-pulse bg-surface-row" />
            </div>
        </div>
    );
}
