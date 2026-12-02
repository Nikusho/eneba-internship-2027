import { ArrowDownWideNarrow, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { ProductCard, ProductCardSkeleton } from '@/components/catalog/ProductCard';
import { Button } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Drawer } from '@/components/ui/Drawer';
import { Notice } from '@/components/ui/Notice';
import { type CatalogFilters, SORT_LABELS, useCatalogFilters, useProducts } from '@/lib/catalog';
import { formatCount, formatPrice } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { FilterPanel } from './FilterPanel';
import { Pagination } from './Pagination';
import { PER_PAGE, type StoreParams, countFilters, toApiQuery, toFacetQuery, useStoreParams } from './storeParams';

/** /store: listing, search results, filters, sorting and pagination, all from the URL. */
export function StorePage() {
    const [params] = useStoreParams();
    const filters = useCatalogFilters(toFacetQuery(params));
    const title = pageTitle(params, filters.data);
    useDocumentTitle(title);

    return (
        <Container className="pt-6 pb-4 lg:pt-8">
            <h1 className="text-[24px] leading-[30px] font-bold lg:text-display">{title}</h1>
            <Catalog />
        </Container>
    );
}

/** Joins query strings, skipping empty ones. */
function joinQuery(...parts: string[]): string {
    return parts.filter(Boolean).join('&');
}

/**
 * Filters, sort, results and pagination, driven by the URL. `seller` scopes everything (products,
 * prices, stock, filter counts) to that seller's own offers (docs/SELLERS.md).
 */
export function Catalog({ seller }: { seller?: string }) {
    const [params, update] = useStoreParams();
    const scope = seller ? `seller=${encodeURIComponent(seller)}` : '';
    const filters = useCatalogFilters(joinQuery(toFacetQuery(params), scope)); // counts follow the active filters
    const products = useProducts(joinQuery(toApiQuery(params), scope));
    const countsLoading = filters.isPlaceholderData;
    const [drawerOpen, setDrawerOpen] = useState(false);

    // New page of results: start at the top.
    useEffect(() => {
        window.scrollTo({ top: 0 });
    }, [params.page]);

    const total = products.data?.meta.total;
    const refreshing = products.isFetching && products.isPlaceholderData;
    const filterCount = countFilters(params);

    return (
        <>
            <div className="mt-5 grid gap-5 lg:mt-8 lg:grid-cols-[220px_1fr]">
                {/* Sidebar (lg and up) */}
                <aside aria-label="Filters" className="hidden lg:block">
                    {filters.data ? <FilterPanel filters={filters.data} loading={countsLoading} params={params} update={update} /> : <FilterPanelSkeleton failed={filters.isError} />}
                </aside>

                <section aria-labelledby="results-heading" className="min-w-0">
                    <h2 id="results-heading" className="sr-only">
                        Results
                    </h2>
                    <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
                        <p className="text-sm text-fg-secondary" role="status" aria-live="polite">
                            {total === undefined ? (
                                <span className="invisible">Results found: 0</span>
                            ) : (
                                <>
                                    Results found: <strong className="font-extrabold text-fg">{formatCount(total)}</strong>
                                </>
                            )}
                        </p>
                        <div className="flex items-center gap-3">
                            <Button variant="outline" size="lg" className="rounded-full border-0 bg-surface-card lg:hidden" onClick={() => setDrawerOpen(true)}>
                                <SlidersHorizontal className="size-5" />
                                Sort and filter{filterCount > 0 && ` (${filterCount})`}
                            </Button>
                            <div className="hidden lg:block">
                                <SortSelect params={params} update={update} />
                            </div>
                        </div>
                    </div>

                    <ActiveFilters params={params} filters={filters.data} update={update} />

                    <Results params={params} products={products} refreshing={refreshing} update={update} sellerPrice={Boolean(seller)} />
                </section>
            </div>

            <Drawer
                open={drawerOpen}
                onClose={() => setDrawerOpen(false)}
                title="Sort and filter"
                side="right"
                footer={
                    <Button size="lg" className="w-full" onClick={() => setDrawerOpen(false)}>
                        {total === undefined ? 'Show results' : `Show ${formatCount(total)} result${total === 1 ? '' : 's'}`}
                    </Button>
                }
            >
                <div className="border-b border-surface-nav px-5 py-4">
                    <SortSelect params={params} update={update} />
                </div>
                {filters.data ? <FilterPanel filters={filters.data} loading={countsLoading} params={params} update={update} /> : <FilterPanelSkeleton failed={filters.isError} />}
            </Drawer>
        </>
    );
}

function Results({
    params,
    products,
    refreshing,
    update,
    sellerPrice,
}: {
    params: StoreParams;
    products: ReturnType<typeof useProducts>;
    refreshing: boolean;
    update: (patch: Partial<StoreParams>) => void;
    sellerPrice: boolean;
}) {
    const grid = 'mt-4 grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-4';

    if (products.isPending) {
        return (
            <div className={grid} aria-busy="true" aria-label="Loading games">
                {Array.from({ length: 8 }, (_, i) => (
                    <ProductCardSkeleton key={i} />
                ))}
            </div>
        );
    }

    if (products.isError && !products.data) {
        return (
            <div className="mt-4">
                <Notice role="alert" title="Games couldn’t be loaded" action={<Button onClick={() => products.refetch()}>Try again</Button>}>
                    Something went wrong while loading the store. Check your connection and try again.
                </Notice>
            </div>
        );
    }

    const { data, meta } = products.data;
    if (data.length === 0) {
        const filtered = countFilters(params) > 0;
        return (
            <div className="mt-4">
                <Notice
                    role="status"
                    title={params.q ? `No results for “${params.q}”` : 'No games match these filters'}
                    action={
                        filtered ? (
                            <Button variant="outline" onClick={() => update({ platform: [], region: [], genre: [], price_min: null, price_max: null, in_stock: false, discount_min: null })}>
                                Clear filters
                            </Button>
                        ) : undefined
                    }
                >
                    {filtered ? 'Try removing some filters or widening the price range.' : 'Check the spelling, or try a shorter or different name.'}
                </Notice>
            </div>
        );
    }

    return (
        <>
            <ul className={`${grid} transition-opacity ${refreshing ? 'opacity-60' : ''}`} aria-busy={refreshing}>
                {data.map((product) => (
                    <li key={product.slug}>
                        <ProductCard product={product} sellerPrice={sellerPrice} />
                    </li>
                ))}
            </ul>
            <Pagination params={params} lastPage={meta.last_page} />
            {meta.last_page > 1 && (
                <p className="mt-2 text-center text-xs text-fg-secondary">
                    Showing {meta.from}–{meta.to} of {formatCount(meta.total)} (page {meta.current_page} of {meta.last_page}, {PER_PAGE} per page)
                </p>
            )}
        </>
    );
}

function SortSelect({ params, update }: { params: StoreParams; update: (patch: Partial<StoreParams>) => void }) {
    const id = useId();
    const current = params.sort ?? (params.q ? 'relevance' : 'bestselling');
    const options = Object.keys(SORT_LABELS).filter((sort) => sort !== 'relevance' || params.q);

    return (
        <div className="flex items-center gap-2">
            <ArrowDownWideNarrow className="size-5 shrink-0" />
            <label htmlFor={id} className="text-base font-extrabold whitespace-nowrap">
                Sort by:
            </label>
            <select
                id={id}
                value={current}
                onChange={(event) => update({ sort: event.target.value })}
                className="h-11 cursor-pointer bg-surface-inset px-3 text-base font-extrabold text-fg lg:h-9"
            >
                {options.map((sort) => (
                    <option key={sort} value={sort}>
                        {SORT_LABELS[sort]}
                    </option>
                ))}
            </select>
        </div>
    );
}

/** Removable chips for the active search and filters, plus "Clear all". */
function ActiveFilters({ params, filters, update }: { params: StoreParams; filters?: CatalogFilters; update: (patch: Partial<StoreParams>) => void }) {
    const name = (key: 'platforms' | 'regions' | 'genres', slug: string) => filters?.[key].find((o) => o.slug === slug)?.name ?? slug;
    const chips: { label: string; remove: () => void }[] = [];

    if (params.q) chips.push({ label: `Search: “${params.q}”`, remove: () => update({ q: '', sort: params.sort === 'relevance' ? null : params.sort }) });
    params.platform.forEach((slug) => chips.push({ label: name('platforms', slug), remove: () => update({ platform: params.platform.filter((s) => s !== slug) }) }));
    params.region.forEach((slug) => chips.push({ label: name('regions', slug), remove: () => update({ region: params.region.filter((s) => s !== slug) }) }));
    params.genre.forEach((slug) => chips.push({ label: name('genres', slug), remove: () => update({ genre: params.genre.filter((s) => s !== slug) }) }));
    if (params.price_min !== null || params.price_max !== null) {
        const label = params.price_min !== null && params.price_max !== null ? `${formatPrice(params.price_min)} – ${formatPrice(params.price_max)}` : params.price_min !== null ? `From ${formatPrice(params.price_min)}` : `Up to ${formatPrice(params.price_max!)}`;
        chips.push({ label, remove: () => update({ price_min: null, price_max: null }) });
    }
    if (params.in_stock) chips.push({ label: 'In stock only', remove: () => update({ in_stock: false }) });
    if (params.discount_min !== null) chips.push({ label: params.discount_min === 1 ? 'Any discount' : `${params.discount_min}% or more off`, remove: () => update({ discount_min: null }) });

    if (chips.length === 0) return null;

    return (
        <ul className="mt-3 flex flex-wrap items-center gap-2" aria-label="Active filters">
            {chips.map((chip) => (
                <li key={chip.label}>
                    <button
                        type="button"
                        onClick={chip.remove}
                        className="flex min-h-9 items-center gap-1.5 rounded-full border border-highlight px-3 text-sm font-semibold text-highlight hover:bg-highlight/10"
                        aria-label={`Remove filter: ${chip.label}`}
                    >
                        {chip.label}
                        <X className="size-4" />
                    </button>
                </li>
            ))}
            {chips.length > 1 && (
                <li>
                    <button
                        type="button"
                        onClick={() => update({ q: '', platform: [], region: [], genre: [], price_min: null, price_max: null, in_stock: false, discount_min: null, sort: null })}
                        className="flex min-h-9 items-center px-2 text-sm font-extrabold text-accent hover:underline"
                    >
                        Clear all
                    </button>
                </li>
            )}
        </ul>
    );
}

function FilterPanelSkeleton({ failed }: { failed: boolean }) {
    if (failed) {
        return <p className="bg-surface-raised p-5 text-sm text-fg">Filters couldn’t be loaded. Reload the page to try again.</p>;
    }
    return (
        <div aria-hidden="true" className="space-y-6 bg-surface-raised p-5">
            {Array.from({ length: 5 }, (_, i) => (
                <div key={i} className="space-y-3">
                    <div className="h-4 w-2/3 animate-pulse bg-surface-page" />
                    <div className="h-3 w-full animate-pulse bg-surface-page" />
                    <div className="h-3 w-4/5 animate-pulse bg-surface-page" />
                </div>
            ))}
        </div>
    );
}

function pageTitle(params: StoreParams, filters?: CatalogFilters): string {
    if (params.q) return `Results for “${params.q}”`;
    if (params.platform.length === 1 && params.region.length + params.genre.length === 0) {
        const platform = filters?.platforms.find((p) => p.slug === params.platform[0]);
        if (platform) return `${platform.name} games`;
    }
    if (params.genre.length === 1 && params.platform.length + params.region.length === 0) {
        const genre = filters?.genres.find((g) => g.slug === params.genre[0]);
        if (genre) return `${genre.name} games`;
    }
    return 'All games';
}
