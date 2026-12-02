import { ChevronRight, Cpu, Gamepad, Gamepad2, Globe, Info, Joystick, KeyRound, Laptop, type LucideIcon, Monitor, MonitorPlay, Terminal } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { ProductCover } from '@/components/ui/ProductCover';
import { WishlistButton } from '@/components/wishlist/WishlistButton';
import { Notice } from '@/components/ui/Notice';
import { Button } from '@/components/ui/Button';
import { ApiError } from '@/lib/api';
import { type ProductDetail, storeUrl, useProduct } from '@/lib/catalog';
import { formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { BuyBox } from './BuyBox';
import { OfferList } from './OfferList';

/**
 * /product/:slug (docs/DESIGN.md §4). DOM order follows the mobile reading order
 * (title → best offer → activation facts and "Works on" → offers → About); on lg the buy box moves
 * into a sticky 350px right column via grid placement. Publisher, developer, release date and genres
 * appear once, in About, at every screen size.
 */
export function ProductPage() {
    const { slug = '' } = useParams();
    const query = useProduct(slug);
    const product = query.data?.data;
    useDocumentTitle(product ? `${product.title} (${product.platform.name}, ${product.region.name})` : query.isError ? 'Product not found' : 'Loading…');

    if (query.isPending) return <ProductSkeleton />;

    if (query.isError) {
        const notFound = query.error instanceof ApiError && query.error.status === 404;
        return (
            <Container className="py-10">
                <Notice
                    role="alert"
                    title={notFound ? 'Product not found' : 'This product couldn’t be loaded'}
                    action={notFound ? <ButtonLink to="/store">Browse all games</ButtonLink> : <Button onClick={() => query.refetch()}>Try again</Button>}
                >
                    {notFound ? 'It may have been removed or the link may be wrong.' : 'Something went wrong. Check your connection and try again.'}
                </Notice>
            </Container>
        );
    }

    return <ProductView product={product!} />;
}

function ProductView({ product }: { product: ProductDetail }) {
    const regionText = product.region.code === 'GLOBAL' ? 'Can be activated in any country' : `Can be activated in ${product.region.name}`;

    return (
        <Container wide className="pt-5 pb-4">
            <Breadcrumbs product={product} />

            <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_350px] lg:gap-x-8">
                {/* Title block */}
                <div className="flex gap-4 md:gap-7 lg:col-start-1">
                    <ProductCover src={product.cover_image_url} slug={product.slug} title={product.title} priority className="w-[92px] shrink-0 self-start md:w-[224px]" />
                    <div className="min-w-0 flex-1">
                        {/* Chips and title on the left, the wishlist heart on the right (like the reference). */}
                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <ul className="flex flex-wrap gap-2" aria-label="Platform and region">
                                    <li className="rounded-full border border-highlight px-3 py-0.5 text-xs font-extrabold text-highlight md:text-sm">{product.platform.name}</li>
                                    <li className="rounded-full border border-region px-3 py-0.5 text-xs font-extrabold text-region uppercase md:text-sm">{product.region.name}</li>
                                </ul>
                                <h1 className="mt-3 text-lg font-bold md:text-title">
                                    {product.title}{' '}
                                    <span className="font-semibold text-fg-secondary">
                                        {product.platform.name} Key {product.region.code}
                                    </span>
                                </h1>
                            </div>
                            <WishlistButton slug={product.slug} title={product.title} variant="inline" />
                        </div>
                    </div>
                </div>

                {/* Best offer: right column on lg, directly under the title below lg */}
                <div className="lg:sticky lg:top-5 lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:self-start">
                    <BuyBox product={product} />
                </div>

                {/* Activation facts, then the devices this edition works on */}
                <div className="border-y border-surface-nav py-6 lg:col-start-1">
                    <section aria-label="Activation details" className="grid gap-5 sm:grid-cols-2">
                        <Fact icon={<Globe />} title={product.region.name}>
                            {regionText}.
                        </Fact>
                        <Fact icon={<MonitorPlay />} title={product.platform.name}>
                            Activate and redeem on {product.platform.name}.
                        </Fact>
                        <Fact icon={<KeyRound />} title="Digital key">
                            You receive a code instead of a boxed copy. <span className="font-semibold text-region">Instant delivery</span> after payment.
                        </Fact>
                        <Fact icon={<Info />} title="Demo listing">
                            Keys on this marketplace are fictional and can’t be redeemed. No real payments are taken.
                        </Fact>
                    </section>
                    <WorksOn devices={product.works_on} />
                </div>

                {/* Offers */}
                <div className="lg:col-start-1">
                    <OfferList product={product} />
                </div>

                {/* Description and details */}
                <section aria-labelledby="about-heading" className="lg:col-start-1">
                    <h2 id="about-heading" className="text-lg font-extrabold">
                        About {product.title}
                    </h2>
                    <p className="mt-3 max-w-3xl text-sm text-fg-secondary">{product.description}</p>
                    <dl className="mt-4 grid max-w-xl grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
                        <Detail label="Publisher">{product.publisher ?? '—'}</Detail>
                        <Detail label="Developer">{product.developer ?? '—'}</Detail>
                        <Detail label="Release date">{product.release_date ? formatDate(product.release_date) : '—'}</Detail>
                        <Detail label="Genres">
                            {product.genres.map((genre, i) => (
                                <span key={genre.slug}>
                                    {i > 0 && ', '}
                                    <Link to={storeUrl({ genre: genre.slug })} className="text-accent hover:underline">
                                        {genre.name}
                                    </Link>
                                </span>
                            ))}
                        </Detail>
                    </dl>
                </section>
            </div>
        </Container>
    );
}

function Breadcrumbs({ product }: { product: ProductDetail }) {
    const crumbs = [
        { label: 'Store', to: '/store' },
        { label: product.platform.name, to: storeUrl({ platform: product.platform.slug }) },
    ];

    return (
        <nav aria-label="Breadcrumb">
            <ol className="flex flex-wrap items-center gap-1 text-sm text-fg-secondary">
                {crumbs.map((crumb) => (
                    <li key={crumb.to} className="flex items-center gap-1">
                        <Link to={crumb.to} className="hover:text-fg hover:underline">
                            {crumb.label}
                        </Link>
                        <ChevronRight className="size-4" />
                    </li>
                ))}
                <li aria-current="page" className="truncate text-fg">
                    {product.title}
                </li>
            </ol>
        </nav>
    );
}

/** Generic icons by device slug (no brand logos); the names come from the API. */
const DEVICE_ICONS: Record<string, LucideIcon> = {
    windows: Monitor,
    macos: Laptop,
    linux: Terminal,
    ps4: Gamepad2,
    ps5: Gamepad2,
    'xbox-one': Joystick,
    'xbox-series': Joystick,
    switch: Gamepad,
};

/** "Works on:" the verified devices of this edition (docs/COMPATIBILITY.md). Nothing when none are verified. */
function WorksOn({ devices }: { devices: ProductDetail['works_on'] }) {
    if (devices.length === 0) return null;
    return (
        <section aria-labelledby="works-on-heading" className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2">
            <h3 id="works-on-heading" className="text-sm font-bold">
                Works on:
            </h3>
            <ul className="flex flex-wrap gap-2">
                {devices.map((device) => {
                    const Icon = DEVICE_ICONS[device.slug] ?? Cpu;
                    return (
                        <li key={device.slug} className="inline-flex items-center gap-1.5 rounded-full border border-surface-raised bg-surface-card px-3 py-1 text-xs font-extrabold">
                            <Icon aria-hidden="true" className="size-4 text-highlight" />
                            {device.name}
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

function Fact({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
    return (
        <div className="flex gap-4">
            <span className="mt-0.5 shrink-0 text-highlight [&>svg]:size-8 [&>svg]:stroke-[1.5]">{icon}</span>
            <div>
                <h3 className="text-base font-bold">{title}</h3>
                <p className="mt-1 text-xs text-fg-secondary">{children}</p>
            </div>
        </div>
    );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
    return (
        <>
            <dt className="text-fg-secondary">{label}</dt>
            <dd className="font-semibold">{children}</dd>
        </>
    );
}

/** Same layout as the real page, so nothing jumps when the product arrives. */
function ProductSkeleton() {
    const bar = 'animate-pulse bg-surface-row';
    return (
        <Container wide className="pt-5 pb-4" >
            <div aria-busy="true" aria-label="Loading product">
                <div className={`h-4 w-48 ${bar}`} />
                <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_350px] lg:gap-x-8">
                    <div className="flex gap-4 md:gap-7">
                        <div className={`aspect-[3/4] w-[92px] shrink-0 md:w-[224px] ${bar}`} />
                        <div className="flex-1 space-y-3">
                            <div className={`h-6 w-40 ${bar}`} />
                            <div className={`h-8 w-3/4 ${bar}`} />
                            <div className={`h-4 w-1/2 ${bar}`} />
                        </div>
                    </div>
                    <div className={`h-[300px] lg:row-span-3 ${bar}`} />
                    <div className={`h-40 ${bar}`} />
                </div>
            </div>
        </Container>
    );
}
