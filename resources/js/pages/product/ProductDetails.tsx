import { ChevronDown, ChevronUp } from 'lucide-react';
import { type KeyboardEvent, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ProductDetail, RequirementPlatform, Requirements } from '@/lib/catalog';

/**
 * Product details below the offers (docs/PRODUCT_DETAILS.md): the description with gameplay
 * features, collapsed behind "Read more" only when it's taller than the preview, and the System
 * requirements section (PC tabs per platform, or console facts). All content comes from the API.
 */

/** Height of the collapsed preview, about five lines of description text. */
const PREVIEW_PX = 140;

export function ProductDescription({ product }: { product: ProductDetail }) {
    const contentId = useId();
    const ref = useRef<HTMLDivElement>(null);
    const [expanded, setExpanded] = useState(false);
    const [overflows, setOverflows] = useState(false);

    // Measure the real content (fonts, width), so the button appears only when something is hidden.
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        const measure = () => setOverflows(el.scrollHeight > PREVIEW_PX + 24); // don't collapse for one stray line
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        return () => observer.disconnect();
    }, [product.slug]);

    const paragraphs = product.description.split(/\n\s*\n/).filter(Boolean);
    const collapsed = overflows && !expanded;

    return (
        <div className="mt-3 max-w-3xl">
            <div
                id={contentId}
                ref={ref}
                className={`relative overflow-hidden text-sm text-fg-secondary ${collapsed ? 'after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-14 after:bg-gradient-to-t after:from-surface-page after:to-transparent' : ''}`}
                style={collapsed ? { maxHeight: PREVIEW_PX } : undefined}
            >
                {paragraphs.map((p, i) => (
                    <p key={i} className={i > 0 ? 'mt-3' : undefined}>
                        {p}
                    </p>
                ))}
                {product.features.length > 0 && (
                    <>
                        <h3 className="mt-4 text-sm font-bold text-fg">Features</h3>
                        <ul className="mt-2 list-disc space-y-1 pl-5 marker:text-highlight">
                            {product.features.map((feature) => (
                                <li key={feature}>{feature}</li>
                            ))}
                        </ul>
                    </>
                )}
            </div>
            {overflows && (
                <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={contentId}
                    onClick={() => setExpanded((v) => !v)}
                    className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-bold text-accent hover:underline"
                >
                    {expanded ? 'Read less' : 'Read more'}
                    {expanded ? <ChevronUp aria-hidden="true" className="size-4" /> : <ChevronDown aria-hidden="true" className="size-4" />}
                </button>
            )}
        </div>
    );
}

const PLATFORM_NAMES: Record<RequirementPlatform, string> = { windows: 'Windows', macos: 'macOS', linux: 'Linux' };
const PLATFORM_ORDER: RequirementPlatform[] = ['windows', 'macos', 'linux'];
const FIELD_LABELS: [keyof Requirements, string][] = [
    ['os', 'OS'],
    ['processor', 'Processor'],
    ['memory', 'Memory'],
    ['graphics', 'Graphics'],
    ['directx', 'DirectX'],
    ['storage', 'Storage'],
    ['notes', 'Notes'],
];

/** PC requirements (tabs per platform) or console facts; nothing when neither is verified. */
export function SystemRequirements({ product }: { product: ProductDetail }) {
    const platforms = PLATFORM_ORDER.filter((p) => product.system_requirements[p]);
    const hasConsole = product.console_details.length > 0;
    if (platforms.length === 0 && !hasConsole) return null;

    return (
        <section aria-labelledby="requirements-heading" className="max-md:order-2 lg:col-start-1">
            <h2 id="requirements-heading" className="text-lg font-extrabold">
                System requirements
            </h2>
            {platforms.length > 0 ? <PcRequirements product={product} platforms={platforms} /> : <ConsoleDetails product={product} />}
        </section>
    );
}

function PcRequirements({ product, platforms }: { product: ProductDetail; platforms: RequirementPlatform[] }) {
    const first = platforms[0]!; // the caller renders this only with at least one platform
    const [active, setActive] = useState<RequirementPlatform>(first);
    const current: RequirementPlatform = platforms.includes(active) ? active : first;
    const base = useId();
    const tabRefs = useRef<Partial<Record<RequirementPlatform, HTMLButtonElement | null>>>({});

    // WAI-ARIA tabs: arrow keys move between tabs (and select), Home/End jump to the ends.
    const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
        const index = platforms.indexOf(current);
        const next =
            event.key === 'ArrowRight' ? platforms[(index + 1) % platforms.length]
            : event.key === 'ArrowLeft' ? platforms[(index - 1 + platforms.length) % platforms.length]
            : event.key === 'Home' ? platforms[0]
            : event.key === 'End' ? platforms[platforms.length - 1]
            : null;
        if (!next) return;
        event.preventDefault();
        setActive(next);
        tabRefs.current[next]?.focus();
    };

    const tiers = product.system_requirements[current]!;

    return (
        <div className="mt-3">
            {platforms.length > 1 && (
                <div role="tablist" aria-label="Operating system" className="flex gap-1 border-b border-surface-nav">
                    {platforms.map((p) => (
                        <button
                            key={p}
                            ref={(el) => {
                                tabRefs.current[p] = el;
                            }}
                            type="button"
                            role="tab"
                            id={`${base}-tab-${p}`}
                            aria-selected={p === current}
                            aria-controls={`${base}-panel`}
                            tabIndex={p === current ? 0 : -1}
                            onClick={() => setActive(p)}
                            onKeyDown={onKeyDown}
                            className={`-mb-px min-h-11 border-b-2 px-4 text-sm font-bold ${p === current ? 'border-accent text-fg' : 'border-transparent text-fg-secondary hover:text-fg'}`}
                        >
                            {PLATFORM_NAMES[p]}
                        </button>
                    ))}
                </div>
            )}
            <div
                id={`${base}-panel`}
                {...(platforms.length > 1 ? { role: 'tabpanel', 'aria-labelledby': `${base}-tab-${current}`, tabIndex: 0 } : {})}
                className="mt-4 grid gap-4 md:grid-cols-2"
            >
                {platforms.length === 1 && <p className="text-sm font-bold md:col-span-2">{PLATFORM_NAMES[current]}</p>}
                {(['minimum', 'recommended'] as const).map((tier) =>
                    tiers[tier] ? <RequirementColumn key={tier} title={tier === 'minimum' ? 'Minimum' : 'Recommended'} values={tiers[tier]!} /> : null,
                )}
            </div>
        </div>
    );
}

function RequirementColumn({ title, values }: { title: string; values: Requirements }) {
    return (
        <div className="bg-surface-card p-4">
            <h3 className="text-sm font-extrabold">{title}</h3>
            <dl className="mt-3 space-y-2.5 text-sm">
                {FIELD_LABELS.filter(([key]) => values[key]).map(([key, label]) => (
                    <div key={key}>
                        <dt className="text-xs text-fg-secondary">{label}</dt>
                        <dd className="font-semibold break-words">{values[key]}</dd>
                    </div>
                ))}
            </dl>
        </div>
    );
}

function ConsoleDetails({ product }: { product: ProductDetail }) {
    return (
        <dl className="mt-3 grid gap-x-6 gap-y-2.5 bg-surface-card p-4 text-sm sm:grid-cols-[auto_1fr]">
            {product.works_on.length > 0 && (
                <div className="contents">
                    <dt className="text-fg-secondary">Platform</dt>
                    <dd className="font-semibold">{product.works_on.map((d) => d.name).join(', ')}</dd>
                </div>
            )}
            {product.console_details.map((row) => (
                <div key={row.label} className="contents">
                    <dt className="text-fg-secondary max-sm:mt-1">{row.label}</dt>
                    <dd className="font-semibold">{row.value}</dd>
                </div>
            ))}
        </dl>
    );
}
