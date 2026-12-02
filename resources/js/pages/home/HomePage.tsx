import { ChevronRight, Gamepad, Gamepad2, Joystick, type LucideIcon, MonitorPlay, Swords, Trophy } from 'lucide-react';
import { Fragment } from 'react';
import { Link } from 'react-router';
import { ProductCard, ProductCardSkeleton } from '@/components/catalog/ProductCard';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Notice } from '@/components/ui/Notice';
import { storeUrl, useCatalogFilters } from '@/lib/catalog';
import { type Banner, type HomeBlock, type ProductBlockData, useHomeBlock, useHomeLayout } from '@/lib/home';
import { useDocumentTitle } from '@/lib/hooks';
import { Banners, BannersSkeleton } from './Banners';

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
                    <BannersSkeleton />
                    <RailSkeleton count={10} />
                </Container>
            ) : layout.isError ? (
                <Container className="py-8">
                    <Notice role="alert" title="The homepage couldn’t be loaded" action={<div className="flex gap-3"><Button onClick={() => layout.refetch()}>Try again</Button><ButtonLink to="/store" variant="outline">Browse all games</ButtonLink></div>}>
                        You can still browse and search the store.
                    </Notice>
                </Container>
            ) : (
                <Container className="space-y-7 pt-4 pb-4 md:space-y-10 md:pt-5 lg:space-y-14 lg:pt-6">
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
            return <ProductRail block={block} />;
        case 'deals':
            return <ProductRail block={block} />;
        default:
            return null;
    }
}

// ---- Banners (pages/home/Banners.tsx) -----------------------------------------------------------

function BannerBlock({ block }: { block: HomeBlock }) {
    const banners = useHomeBlock<Banner[]>(block.endpoint);

    if (banners.isPending) return <BannersSkeleton />;
    if (banners.isError || banners.data.data.length === 0) return null; // this block only

    return <Banners banners={banners.data.data} label={block.title} />;
}

// ---- Product rails (best sellers, deals) ---------------------------------------------------------

const RAIL_GRID = 'mt-4 grid grid-cols-1 gap-3 md:grid-cols-4 md:gap-5 lg:mt-5 lg:grid-cols-5';

/** Whole rows only: 10 cards on desktop (5 × 2), 8 on tablets (4 × 2), 6 in the phone list. */
function railItemClass(index: number): string {
    return [index >= 6 ? 'max-md:hidden' : '', index >= 8 ? 'md:max-lg:hidden' : ''].join(' ');
}

function ProductRail({ block }: { block: HomeBlock }) {
    const products = useHomeBlock<ProductBlockData>(block.endpoint);
    const count = block.settings.limit ?? 10;

    if (products.isPending) return <RailSkeleton count={count} title={block.title} />;
    if (products.isError || products.data.data.length === 0) return null; // this block only

    return (
        <section aria-labelledby={`block-${block.id}`}>
            <RailHeading id={`block-${block.id}`} title={block.title} seeAll={block.see_all_url ?? undefined} />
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
/**
 * Our own generic icons per platform (no platform logos: they're trademarks; docs/DESIGN.md §7).
 * Presentation only, keyed by slug; the platforms and their game counts come from the API.
 */
const PLATFORM_ICONS: Record<string, { icon: LucideIcon; tint: string }> = {
    steam: { icon: MonitorPlay, tint: 'text-highlight' },
    playstation: { icon: Gamepad2, tint: 'text-region' },
    xbox: { icon: Joystick, tint: 'text-positive' },
    'nintendo-eshop': { icon: Gamepad, tint: 'text-danger' },
    'ea-app': { icon: Trophy, tint: 'text-accent' },
    'ubisoft-connect': { icon: Swords, tint: 'text-fg' },
};

function PlatformShortcuts() {
    const filters = useCatalogFilters();
    const platforms = filters.data?.platforms ?? [];
    if (filters.isError) return null; // independent: the rest of the page keeps working

    return (
        <nav aria-label="Browse by platform">
            <ul className="-mx-5 flex snap-x gap-3 overflow-x-auto px-5 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-6 lg:gap-5 lg:overflow-visible lg:px-0 [&::-webkit-scrollbar]:hidden">
                {(platforms.length ? platforms : Array.from({ length: 6 }, () => null)).map((platform, i) => {
                    if (!platform) {
                        return (
                            <li key={i} className="shrink-0 lg:shrink">
                                <div aria-hidden="true" className="h-[72px] w-[190px] animate-pulse bg-surface-raised lg:w-auto" />
                            </li>
                        );
                    }
                    const { icon: Icon, tint } = PLATFORM_ICONS[platform.slug] ?? { icon: Gamepad2, tint: 'text-fg' };
                    return (
                        <li key={platform.slug} className="shrink-0 snap-start lg:shrink">
                            <Link
                                to={storeUrl({ platform: platform.slug })}
                                className="group flex h-[72px] w-[190px] items-center gap-3 bg-surface-raised px-4 transition-colors hover:bg-surface-card motion-reduce:transition-none lg:w-auto"
                            >
                                <span aria-hidden="true" className={`flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-card group-hover:bg-surface-raised ${tint}`}>
                                    <Icon className="size-5" strokeWidth={2} />
                                </span>
                                <span className="min-w-0">
                                    <span className="block text-sm leading-[17px] font-extrabold group-hover:underline">{platform.name}</span>
                                    <span className="block text-xs text-fg-secondary">
                                        {platform.product_count} {platform.product_count === 1 ? 'game' : 'games'}
                                    </span>
                                </span>
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </nav>
    );
}
