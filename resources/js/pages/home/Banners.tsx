import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { buttonClass } from '@/components/ui/Button';
import type { Banner, BannerImageVariant } from '@/lib/home';

/**
 * Homepage banners (docs/HOMEPAGE.md § Banners): a hero carousel and two secondary banners.
 * Everything shown (text, links, artwork, order, schedule) comes from GET /api/home/banners.
 */

const AUTOPLAY_MS = 7000;

/** Our gradient, used when a banner has no artwork or its image fails to load. */
const FALLBACKS = [
    'linear-gradient(120deg, #1f0a4d 0%, #4618ac 55%, #5825cc 100%)',
    'linear-gradient(135deg, #23c299 0%, #1f0a4d 90%)',
    'linear-gradient(135deg, #eb002e 0%, #1f0a4d 90%)',
];

export function Banners({ banners, label }: { banners: Banner[]; label: string }) {
    const hero = banners.filter((b) => b.placement === 'hero');
    const side = banners.filter((b) => b.placement === 'side').slice(0, 2);

    return (
        <section aria-label={label} className={side.length > 0 && hero.length > 0 ? 'lg:grid lg:grid-cols-[2fr_1fr] lg:gap-5' : ''}>
            {hero.length > 0 && <HeroCarousel slides={hero} />}
            {side.length > 0 && <SideBanners banners={side} />}
        </section>
    );
}

// ---- Hero carousel --------------------------------------------------------------------------------

function useReducedMotion(): boolean {
    const query = '(prefers-reduced-motion: reduce)';
    const [reduced, setReduced] = useState(() => window.matchMedia(query).matches);
    useEffect(() => {
        const media = window.matchMedia(query);
        const update = () => setReduced(media.matches);
        media.addEventListener('change', update);
        return () => media.removeEventListener('change', update);
    }, []);
    return reduced;
}

/**
 * The slides sit in a native horizontal scroller with scroll snapping: swiping works everywhere
 * without a library, and arrows, dots and autoplay just scroll it. All slides share one height
 * (the tallest), and the controls sit outside the moving slides, so switching never shifts the page.
 *
 * Autoplay (7 s) pauses on hover, keyboard focus, a hidden tab and the pause button; it is off
 * with reduced motion. Slides that aren't showing are `inert` (out of the Tab order and hidden
 * from screen readers). Left/Right arrow keys switch slides while a carousel control has focus.
 */
function HeroCarousel({ slides }: { slides: Banner[] }) {
    const track = useRef<HTMLDivElement>(null);
    const [active, setActive] = useState(0);
    const [userPaused, setUserPaused] = useState(false);
    const [hovered, setHovered] = useState(false);
    const [focused, setFocused] = useState(false);
    const [hidden, setHidden] = useState(document.visibilityState === 'hidden');
    const reduced = useReducedMotion();
    const count = slides.length;
    const playing = count > 1 && !userPaused && !hovered && !focused && !hidden && !reduced;

    const go = useCallback(
        (index: number) => {
            const el = track.current;
            if (!el) return;
            const target = (index + count) % count;
            el.scrollTo({ left: target * el.clientWidth, behavior: reduced ? 'auto' : 'smooth' });
        },
        [count, reduced],
    );

    // Which slide is showing, from the scroll position (works for swipes, arrows, dots and autoplay).
    useEffect(() => {
        const el = track.current;
        if (!el) return;
        let frame = 0;
        const onScroll = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => setActive(Math.min(count - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth)))));
        };
        el.addEventListener('scroll', onScroll, { passive: true });
        return () => {
            el.removeEventListener('scroll', onScroll);
            cancelAnimationFrame(frame);
        };
    }, [count]);

    // Keep the same slide in view when the width changes (rotation, resizing).
    const activeRef = useRef(active);
    activeRef.current = active;
    useEffect(() => {
        const el = track.current;
        if (!el) return;
        const observer = new ResizeObserver(() => el.scrollTo({ left: activeRef.current * el.clientWidth, behavior: 'auto' }));
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        const update = () => setHidden(document.visibilityState === 'hidden');
        document.addEventListener('visibilitychange', update);
        return () => document.removeEventListener('visibilitychange', update);
    }, []);

    useEffect(() => {
        if (!playing) return;
        const timer = setInterval(() => go(activeRef.current + 1), AUTOPLAY_MS);
        return () => clearInterval(timer);
    }, [playing, go]);

    return (
        <div
            aria-roledescription="carousel"
            aria-label="Featured offers"
            className="relative bg-surface-card"
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onFocus={() => setFocused(true)}
            onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
            }}
        >
            <div
                ref={track}
                aria-live={playing ? 'off' : 'polite'}
                className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
                {slides.map((slide, i) => (
                    <div
                        key={slide.id}
                        role="group"
                        aria-roledescription="slide"
                        aria-label={`${i + 1} of ${count}`}
                        inert={i !== active}
                        className="relative flex w-full shrink-0 snap-start snap-always flex-col"
                    >
                        <div className="relative aspect-[4/3] overflow-hidden md:aspect-[12/5]">
                            <BannerArt
                                banner={slide}
                                fallback={i}
                                priority={i === 0}
                                // The next slide is fetched ahead, so it's ready when it scrolls in.
                                eager={i === (active + 1) % count}
                                sizes="(min-width: 1024px) 790px, (min-width: 768px) 100vw"
                            />
                            <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(0deg,rgb(31_10_77/0.9)_0%,transparent_30%)] md:bg-[linear-gradient(90deg,rgb(21_7_52/0.85)_0%,rgb(21_7_52/0.55)_38%,transparent_65%)]" />
                        </div>
                        {/* Phones: text on the card below the artwork. md+: over the artwork's dark left side. */}
                        <div className="relative -mt-6 flex min-h-[138px] flex-1 flex-col items-start px-5 pb-5 md:absolute md:inset-y-0 md:left-0 md:mt-0 md:min-h-0 md:max-w-[460px] md:justify-center md:p-0 md:pl-16">
                            {slide.eyebrow && (
                                <span className="border border-highlight px-2 py-0.5 text-2xs font-extrabold tracking-wider text-highlight uppercase">{slide.eyebrow}</span>
                            )}
                            <h2 className="mt-2 text-[24px] leading-[29px] font-extrabold md:mt-3 md:text-[30px] md:leading-[36px] md:drop-shadow lg:text-[36px] lg:leading-[42px]">{slide.title}</h2>
                            {slide.subtitle && <p className="mt-1.5 text-sm text-fg-secondary md:mt-2 md:text-[15px] md:text-fg">{slide.subtitle}</p>}
                            {slide.cta_label && slide.cta_url && (
                                <CtaLink url={slide.cta_url} className={buttonClass('primary', 'lg', 'mt-3 md:mt-5')}>
                                    {slide.cta_label}
                                </CtaLink>
                            )}
                        </div>
                    </div>
                ))}
            </div>

            {count > 1 && (
                // An overlay the size of the artwork, so the controls sit on the image at every width.
                // Left/Right arrow keys switch slides while a control has focus (controls are never inert,
                // so focus is never lost when the slide changes).
                <div
                    className="pointer-events-none absolute inset-x-0 top-0 aspect-[4/3] md:aspect-[12/5]"
                    onKeyDown={(event) => {
                        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                        event.preventDefault();
                        go(active + (event.key === 'ArrowRight' ? 1 : -1));
                    }}
                >
                    <ArrowButton side="prev" onClick={() => go(active - 1)} />
                    <ArrowButton side="next" onClick={() => go(active + 1)} />
                    <div className="pointer-events-auto absolute right-3 bottom-3 flex items-center gap-1 bg-surface-footer/75 pl-2 md:right-4 md:bottom-4 md:left-16 md:justify-between md:bg-transparent md:pl-0">
                        <div className="flex items-center">
                            {slides.map((slide, i) => (
                                <button
                                    key={slide.id}
                                    type="button"
                                    onClick={() => go(i)}
                                    aria-label={`Show slide ${i + 1} of ${count}: ${slide.title}`}
                                    aria-current={i === active ? 'true' : undefined}
                                    className="group/dot flex size-6 items-center justify-center md:size-7"
                                >
                                    <span
                                        aria-hidden="true"
                                        className={`block h-2.5 rounded-full transition-all motion-reduce:transition-none ${i === active ? 'w-7 bg-accent' : 'w-2.5 bg-fg/45 group-hover/dot:bg-fg/80'}`}
                                    />
                                </button>
                            ))}
                        </div>
                        <button
                            type="button"
                            onClick={() => setUserPaused((value) => !value)}
                            aria-label={userPaused || reduced ? 'Play slideshow' : 'Pause slideshow'}
                            aria-pressed={userPaused}
                            className="flex size-9 items-center justify-center md:bg-surface-footer/75 hover:text-accent"
                        >
                            {userPaused || reduced ? <Play className="size-4" fill="currentColor" /> : <Pause className="size-4" fill="currentColor" />}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}

function ArrowButton({ side, onClick }: { side: 'prev' | 'next'; onClick: () => void }) {
    const Icon = side === 'prev' ? ChevronLeft : ChevronRight;
    return (
        <button
            type="button"
            onClick={onClick}
            aria-label={side === 'prev' ? 'Previous slide' : 'Next slide'}
            className={`pointer-events-auto absolute top-1/2 hidden size-10 -translate-y-1/2 items-center justify-center bg-surface-footer/70 hover:bg-surface-footer hover:text-accent md:flex ${side === 'prev' ? 'left-3' : 'right-3'}`}
        >
            <Icon className="size-6" />
        </button>
    );
}

// ---- Secondary banners -------------------------------------------------------------------------------

/** Two smaller banners: stacked beside the hero on desktop, side by side on tablets, a swipe row on phones. */
function SideBanners({ banners }: { banners: Banner[] }) {
    return (
        <ul className="-mx-5 mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 [scrollbar-width:none] md:mx-0 md:mt-5 md:grid md:grid-cols-2 md:gap-5 md:overflow-visible md:px-0 lg:mt-0 lg:grid-cols-1 lg:grid-rows-2 [&::-webkit-scrollbar]:hidden">
            {banners.map((banner, i) => (
                <li key={banner.id} className="w-[85%] shrink-0 snap-start md:w-auto lg:min-h-0">
                    <CtaLink url={banner.cta_url ?? '/store'} className="group relative block aspect-[5/2] overflow-hidden bg-surface-card lg:aspect-auto lg:h-full">
                        <BannerArt banner={banner} fallback={i + 1} sizes="(min-width: 1024px) 395px, (min-width: 768px) 50vw, 85vw" zoom />
                        <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(90deg,rgb(21_7_52/0.85)_0%,rgb(21_7_52/0.4)_45%,transparent_70%)]" />
                        <span className="absolute inset-y-0 left-0 flex max-w-[62%] flex-col justify-center pl-5 lg:pl-6">
                            <span className="block text-[20px] leading-[25px] font-extrabold lg:text-[22px] lg:leading-[27px]">{banner.title}</span>
                            {banner.subtitle && <span className="mt-1 block text-xs text-fg-secondary lg:text-[13px]">{banner.subtitle}</span>}
                            <span className="mt-2 block text-sm font-extrabold text-accent group-hover:underline">
                                {banner.cta_label ?? 'Explore'} <span aria-hidden="true">→</span>
                            </span>
                        </span>
                    </CtaLink>
                </li>
            ))}
        </ul>
    );
}

// ---- Shared ----------------------------------------------------------------------------------------

/**
 * A banner's artwork: phones get the 4:3 "narrow" crop when there is one, everything else the
 * "wide" crop, each with a srcset so the browser picks the size it needs. Decorative (alt=""):
 * the text is real text. Lazy unless `priority` (first hero slide) or `eager` (next slide).
 */
function BannerArt({ banner, fallback, sizes, priority = false, eager = false, zoom = false }: { banner: Banner; fallback: number; sizes: string; priority?: boolean; eager?: boolean; zoom?: boolean }) {
    const [failed, setFailed] = useState(false);
    const background = FALLBACKS[fallback % FALLBACKS.length];
    const image = banner.image;
    if (!image || failed) return <span aria-hidden="true" className="absolute inset-0" style={{ backgroundImage: background }} />;

    const srcset = (crop: BannerImageVariant['crop']) =>
        image.variants
            .filter((v) => v.crop === crop)
            .sort((a, b) => a.width - b.width)
            .map((v) => `${v.url} ${v.width}w`)
            .join(', ');
    const wide = image.variants.filter((v) => v.crop === 'wide').sort((a, b) => b.width - a.width)[0];
    const narrow = srcset('narrow');

    return (
        <picture>
            {narrow && <source media="(max-width: 767px)" srcSet={narrow} sizes="100vw" />}
            <img
                src={image.url}
                srcSet={srcset('wide')}
                sizes={sizes}
                alt=""
                width={wide?.width}
                height={wide?.height}
                loading={priority || eager ? 'eager' : 'lazy'}
                fetchPriority={priority ? 'high' : 'auto'}
                decoding="async"
                onError={() => setFailed(true)}
                style={{ backgroundImage: background }}
                className={`absolute inset-0 size-full object-cover ${zoom ? 'transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100' : ''}`}
            />
        </picture>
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

/** Same footprint as the loaded banners (phones: 4:3 art + text + the side row), so nothing jumps. */
export function BannersSkeleton() {
    return (
        <div aria-hidden="true" className="lg:grid lg:grid-cols-[2fr_1fr] lg:gap-5">
            <div className="bg-surface-card">
                <div className="aspect-[4/3] animate-pulse bg-surface-row md:aspect-[12/5]" />
                <div className="min-h-[138px] md:hidden" />
            </div>
            <div className="-mx-5 mt-3 flex gap-3 overflow-hidden px-5 md:mx-0 md:mt-5 md:grid md:grid-cols-2 md:gap-5 md:px-0 lg:mt-0 lg:grid-cols-1 lg:grid-rows-2">
                <div className="aspect-[5/2] w-[85%] shrink-0 animate-pulse bg-surface-card md:w-auto lg:aspect-auto" />
                <div className="aspect-[5/2] w-[85%] shrink-0 animate-pulse bg-surface-card md:w-auto lg:aspect-auto" />
            </div>
        </div>
    );
}
