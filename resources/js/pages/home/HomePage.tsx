import { ChevronRight, Gamepad2 } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ProductCard, ProductCardSkeleton } from '@/components/catalog/ProductCard';
import { Button, ButtonLink, buttonClass } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Notice } from '@/components/ui/Notice';
import { storeUrl, useCatalogFilters } from '@/lib/catalog';
import { type Banner, type HomeBlock, type ProductBlockData, useHomeBlock, useHomeLayout } from '@/lib/home';
import { useDocumentTitle } from '@/lib/hooks';

/**
 * The homepage is assembled from blocks (assignment requirement; decision D9):
 * GET /api/home gives the blocks in order, each with its own endpoint. Each block component
 * loads its endpoint independently; a block that fails or is empty simply hides, so the rest of
 * the page still works. The page itself contains no banner text or product data.
 */
export function HomePage() {
    useDocumentTitle('');
    const layout = useHomeLayout();

    return (
        <>
            <h1 className="sr-only">marketplace demo: game keys from verified sellers</h1>
            {layout.isPending ? (
                <Container className="space-y-10 pt-5 pb-4 lg:pt-6">
                    <BannerSkeleton />
                    <RailSkeleton count={10} />
                </Container>
            ) : layout.isError ? (
                <Container className="py-8">
                    <Notice role="alert" title="The homepage couldn’t be loaded" action={<div className="flex gap-3"><Button onClick={() => layout.refetch()}>Try again</Button><ButtonLink to="/store" variant="outline">Browse all games</ButtonLink></div>}>
                        You can still browse and search the store.
                    </Notice>
                </Container>
            ) : (
                <Container className="space-y-10 pt-5 pb-4 lg:space-y-14 lg:pt-6">
                    {layout.data.data.map((block, index) => (
                        <Fragment key={block.id}>
                            <Block block={block} />
                            {/* Platform shortcuts sit under the first block (the banners), like the reference. */}
                            {index === 0 && <PlatformShortcuts />}
                        </Fragment>
                    ))}
                </Container>
            )}
        </>
    );
}

/** Renders a block by its type. Unknown types render nothing. */
function Block({ block }: { block: HomeBlock }) {
    switch (block.type) {
        case 'banner':
            return <BannerBlock block={block} />;
        case 'best_sellers':
            return <ProductRail block={block} seeAll={storeUrl({ sort: 'bestselling' })} />;
        case 'deals':
            return <ProductRail block={block} seeAll={storeUrl({ sort: 'price_asc' })} />;
        default:
            return null;
    }
}

// ---- Banners ------------------------------------------------------------------------------------

/** Our own banner art: palette gradients and soft shapes (no third-party artwork; D10). */
const BANNER_STYLES = [
    'linear-gradient(120deg, #1f0a4d 0%, #4618ac 55%, #5825cc 100%)',
    'linear-gradient(135deg, #23c299 0%, #1f0a4d 90%)',
    'linear-gradient(135deg, #eb002e 0%, #1f0a4d 90%)',
];

function BannerBlock({ block }: { block: HomeBlock }) {
    const banners = useHomeBlock<Banner[]>(block.endpoint);

    if (banners.isPending) return <BannerSkeleton />;
    if (banners.isError || banners.data.data.length === 0) return null; // this block only

    const [main, ...side] = banners.data.data;

    return (
        <section aria-label={block.title}>
            {/* Desktop: one large banner beside smaller ones (like the reference). Mobile: swipeable row. */}
            <div className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-1 lg:mx-0 lg:grid lg:grid-cols-[2fr_1fr] lg:gap-5 lg:overflow-visible lg:px-0 lg:pb-0">
                <BannerCard banner={main!} index={0} large />
                {side.length > 0 && (
                    <div className="contents lg:grid lg:grid-rows-2 lg:gap-5">
                        {side.slice(0, 2).map((banner, i) => (
                            <BannerCard key={banner.id} banner={banner} index={i + 1} />
                        ))}
                    </div>
                )}
            </div>
        </section>
    );
}

function BannerCard({ banner, index, large = false }: { banner: Banner; index: number; large?: boolean }) {
    return (
        <article
            className={`relative flex w-[85%] shrink-0 snap-start flex-col justify-end overflow-hidden p-6 lg:w-auto ${large ? 'h-[220px] lg:h-[340px] lg:p-10' : 'h-[220px] lg:h-auto lg:min-h-[160px]'}`}
            style={{ backgroundImage: BANNER_STYLES[index % BANNER_STYLES.length] }}
        >
            {/* Decorative shapes */}
            <span aria-hidden="true" className="absolute -top-16 -right-16 size-64 rounded-full bg-fg/10" />
            <span aria-hidden="true" className="absolute right-10 bottom-[-60px] size-40 rounded-full border-[18px] border-accent/30" />
            <div className="relative max-w-md">
                <h2 className={`font-extrabold drop-shadow ${large ? 'text-[26px] leading-[31px] lg:text-[40px] lg:leading-[46px]' : 'text-[22px] leading-[27px]'}`}>{banner.title}</h2>
                {banner.subtitle && <p className="mt-2 text-sm text-fg">{banner.subtitle}</p>}
                {banner.cta_label && banner.cta_url && (
                    <CtaLink url={banner.cta_url} className={buttonClass('primary', large ? 'lg' : 'md', 'mt-4')}>
                        {banner.cta_label}
                    </CtaLink>
                )}
            </div>
        </article>
    );
}

/** Internal paths use the router; anything else opens as a normal external link. */
function CtaLink({ url, className, children }: { url: string; className: string; children: ReactNode }) {
    return url.startsWith('/') && !url.startsWith('//') ? (
        <Link to={url} className={className}>
            {children}
        </Link>
    ) : (
        <a href={url} className={className} rel="noopener noreferrer">
            {children}
        </a>
    );
}

function BannerSkeleton() {
    return (
        <div aria-hidden="true" className="-mx-5 flex gap-3 overflow-hidden px-5 lg:mx-0 lg:grid lg:grid-cols-[2fr_1fr] lg:gap-5 lg:px-0">
            <div className="h-[220px] w-[85%] shrink-0 animate-pulse bg-surface-card lg:h-[340px] lg:w-auto" />
            <div className="h-[220px] w-[85%] shrink-0 animate-pulse bg-surface-card lg:grid lg:h-auto lg:w-auto lg:grid-rows-2 lg:gap-5 lg:bg-transparent">
                <div className="hidden animate-pulse bg-surface-card lg:block" />
                <div className="hidden animate-pulse bg-surface-card lg:block" />
            </div>
        </div>
    );
}

// ---- Product rails (best sellers, deals) ---------------------------------------------------------

const RAIL_GRID = 'mt-4 grid grid-cols-1 gap-3 md:grid-cols-4 md:gap-5 lg:mt-5 lg:grid-cols-5';

/** Whole rows only: 10 cards on desktop (5 × 2), 8 on tablets (4 × 2), 6 in the phone list. */
function railItemClass(index: number): string {
    return [index >= 6 ? 'max-md:hidden' : '', index >= 8 ? 'md:max-lg:hidden' : ''].join(' ');
}

function ProductRail({ block, seeAll }: { block: HomeBlock; seeAll: string }) {
    const products = useHomeBlock<ProductBlockData>(block.endpoint);
    const count = block.settings.limit ?? 10;

    if (products.isPending) return <RailSkeleton count={count} title={block.title} />;
    if (products.isError || products.data.data.length === 0) return null; // this block only

    return (
        <section aria-labelledby={`block-${block.id}`}>
            <RailHeading id={`block-${block.id}`} title={block.title} seeAll={seeAll} />
            <ul className={RAIL_GRID}>
                {products.data.data.map((product, index) => (
                    <li key={product.slug} className={railItemClass(index)}>
                        <ProductCard product={product} />
                    </li>
                ))}
            </ul>
        </section>
    );
}

function RailHeading({ id, title, seeAll }: { id?: string; title: string; seeAll?: string }) {
    return (
        <div className="flex items-end justify-between gap-4">
            <h2 id={id} className="text-[24px] leading-[30px] font-bold lg:text-display">
                {title}
            </h2>
            {seeAll && (
                <Link to={seeAll} className="flex min-h-11 shrink-0 items-center gap-1 text-sm font-extrabold text-accent hover:underline">
                    See all
                    <ChevronRight className="size-4" />
                </Link>
            )}
        </div>
    );
}

/** Same footprint as the loaded rail: heading + `count` cards (count comes from the layout). */
function RailSkeleton({ count, title }: { count: number; title?: string }) {
    return (
        <div aria-busy="true" aria-label={title ? `Loading ${title}` : 'Loading'}>
            {title ? <RailHeading title={title} /> : <div className="h-[30px] w-48 animate-pulse bg-surface-card lg:h-[37.5px]" />}
            <div className={RAIL_GRID}>
                {Array.from({ length: count }, (_, i) => (
                    <div key={i} className={railItemClass(i)}>
                        <ProductCardSkeleton />
                    </div>
                ))}
            </div>
        </div>
    );
}

// ---- Platform shortcuts (like the reference's category icon row) --------------------------------

/** Quick links to each platform, from the filters API (not hardcoded). */
function PlatformShortcuts() {
    const filters = useCatalogFilters();
    const platforms = filters.data?.platforms ?? [];

    return (
        <nav aria-label="Browse by platform">
            <ul className="-mx-5 flex gap-3 overflow-x-auto px-5 lg:mx-0 lg:grid lg:grid-cols-6 lg:gap-5 lg:overflow-visible lg:px-0">
                {(platforms.length ? platforms : Array.from({ length: 6 }, () => null)).map((platform, i) => (
                    <li key={platform?.slug ?? i} className="shrink-0 lg:shrink">
                        {platform ? (
                            <Link to={storeUrl({ platform: platform.slug })} className="flex h-[88px] w-[128px] flex-col items-center justify-center gap-2 bg-surface-raised px-3 text-center text-sm font-extrabold hover:bg-surface-card lg:w-auto">
                                <Gamepad2 className="size-7" strokeWidth={1.5} />
                                {platform.name}
                            </Link>
                        ) : (
                            <div aria-hidden="true" className="h-[88px] w-[128px] animate-pulse bg-surface-raised lg:w-auto" />
                        )}
                    </li>
                ))}
            </ul>
        </nav>
    );
}
