import { BadgeCheck, ChevronRight, Star } from 'lucide-react';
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

function ProfileHeader({ seller }: { seller: SellerProfile }) {
    const since = seller.member_since ? new Date(`${seller.member_since}T00:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : null;
    const stats = [
        { label: 'Completed sales', value: seller.stats.completed_sales },
        { label: 'Active offers', value: seller.stats.active_offers },
        { label: 'In stock', value: seller.stats.offers_in_stock },
    ];

    return (
        <section aria-labelledby="seller-name" className="mt-5 grid gap-5 bg-surface-card p-5 md:grid-cols-[1fr_auto] md:items-center md:p-7">
            <div className="flex gap-4 md:gap-6">
                <SellerAvatar name={seller.name} slug={seller.slug} size="lg" />
                <div className="min-w-0">
                    <h1 id="seller-name" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[24px] leading-[30px] font-bold md:text-title">
                        {seller.name}
                        {seller.is_verified && (
                            <span className="inline-flex items-center gap-1 text-sm font-semibold text-highlight">
                                <BadgeCheck className="size-5" /> Verified seller
                            </span>
                        )}
                    </h1>
                    <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-secondary">
                        <span className="inline-flex items-center gap-1">
                            <Star className="size-4 fill-accent text-accent" />
                            <span className="font-semibold text-fg">{seller.rating.toFixed(1)}</span>
                            <span>
                                ({formatCount(seller.reviews_count)} review{seller.reviews_count === 1 ? '' : 's'})
                            </span>
                        </span>
                        {since && <span>Member since {since}</span>}
                    </p>
                    {seller.about && <p className="mt-3 max-w-xl text-sm">{seller.about}</p>}
                </div>
            </div>
            <dl className="grid grid-cols-3 gap-2 md:gap-3">
                {stats.map((stat) => (
                    <div key={stat.label} className="flex flex-col-reverse items-center bg-surface-row px-2 py-3 text-center md:min-w-28 md:px-4">
                        <dt className="text-xs text-fg-secondary">{stat.label}</dt>
                        <dd className="text-[22px] leading-[28px] font-extrabold">{formatCount(stat.value)}</dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}

/** Same footprint as the header, so nothing jumps when the profile arrives. */
function ProfileSkeleton() {
    return (
        <div aria-hidden="true" className="mt-5 grid gap-5 bg-surface-card p-5 md:grid-cols-[1fr_auto] md:items-center md:p-7">
            <div className="flex gap-4 md:gap-6">
                <div className="size-16 animate-pulse bg-surface-row md:size-20" />
                <div className="flex-1 space-y-3">
                    <div className="h-7 w-48 animate-pulse bg-surface-row" />
                    <div className="h-4 w-64 animate-pulse bg-surface-row" />
                    <div className="h-4 w-80 max-w-full animate-pulse bg-surface-row" />
                </div>
            </div>
            <div className="grid grid-cols-3 gap-2 md:gap-3">
                {[0, 1, 2].map((i) => (
                    <div key={i} className="h-[70px] animate-pulse bg-surface-row md:w-28" />
                ))}
            </div>
        </div>
    );
}
