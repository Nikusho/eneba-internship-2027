import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { type FormEvent, type ReactNode, useEffect, useId, useState } from 'react';
import type { CatalogFilters, FilterOption } from '@/lib/catalog';
import { DISCOUNT_OPTIONS, type StoreParams, discountLabel } from './storeParams';

const VISIBLE_OPTIONS = 5; // then "N more", as in the reference

/**
 * Store filters (docs/DESIGN.md §4): availability, discount, price range, platform, region, genre.
 * Every change is written to the URL immediately through `update`.
 * Counts are the number of active products per option (catalog-wide).
 */
export function FilterPanel({ filters, params, update }: { filters: CatalogFilters; params: StoreParams; update: (patch: Partial<StoreParams>) => void }) {
    const toggle = (key: 'platform' | 'region' | 'genre', slug: string) =>
        update({ [key]: params[key].includes(slug) ? params[key].filter((s) => s !== slug) : [...params[key], slug] });

    return (
        <div className="divide-y divide-surface-page bg-surface-raised lg:divide-surface-page">
            <Section title="Availability">
                <CheckboxRow label="In stock only" checked={params.in_stock} onChange={() => update({ in_stock: !params.in_stock })} />
            </Section>
            <Section title="Discount">
                <DiscountOptions filters={filters} selected={params.discount_min} onSelect={(discount_min) => update({ discount_min })} />
            </Section>
            <Section title="Price range (EUR)">
                <PriceRange params={params} update={update} />
            </Section>
            <OptionSection title="Platform" options={filters.platforms} selected={params.platform} onToggle={(slug) => toggle('platform', slug)} />
            <OptionSection title="Region" options={filters.regions} selected={params.region} onToggle={(slug) => toggle('region', slug)} />
            <OptionSection title="Genre" options={filters.genres} selected={params.genre} onToggle={(slug) => toggle('genre', slug)} />
        </div>
    );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
    const [open, setOpen] = useState(true);
    const id = useId();

    return (
        <fieldset className="px-5 py-4">
            {/* The legend names the group for screen readers; the button collapses it. */}
            <legend className="sr-only">{title}</legend>
            <button
                type="button"
                aria-expanded={open}
                aria-controls={id}
                onClick={() => setOpen((value) => !value)}
                className="flex min-h-11 w-full items-center justify-between text-base font-extrabold lg:min-h-7"
            >
                {title}
                {open ? <ChevronUp className="size-5" /> : <ChevronDown className="size-5" />}
            </button>
            <div id={id} hidden={!open} className="mt-3">
                {children}
            </div>
        </fieldset>
    );
}

function OptionSection({ title, options, selected, onToggle }: { title: string; options: FilterOption[]; selected: string[]; onToggle: (slug: string) => void }) {
    const [expanded, setExpanded] = useState(false);
    // Selected options are always visible, even beyond the first five.
    const visible = expanded ? options : options.filter((o, i) => i < VISIBLE_OPTIONS || selected.includes(o.slug));
    const hidden = options.length - visible.length;

    return (
        <Section title={title}>
            <ul className="space-y-0.5">
                {visible.map((option) => (
                    <li key={option.slug}>
                        <CheckboxRow label={option.name} count={option.product_count} checked={selected.includes(option.slug)} onChange={() => onToggle(option.slug)} />
                    </li>
                ))}
            </ul>
            {(hidden > 0 || expanded) && options.length > VISIBLE_OPTIONS && (
                <button type="button" onClick={() => setExpanded((value) => !value)} className="mt-2 flex min-h-11 items-center gap-1 text-sm font-extrabold text-accent lg:min-h-8">
                    {expanded ? 'Show less' : `${hidden} more`}
                    {expanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                </button>
            )}
        </Section>
    );
}

function CheckboxRow({ label, count, checked, onChange }: { label: string; count?: number; checked: boolean; onChange: () => void }) {
    return (
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold lg:min-h-9">
            <span className="relative flex shrink-0">
                <input type="checkbox" checked={checked} onChange={onChange} className="peer size-5 cursor-pointer appearance-none border-2 border-fg checked:border-accent checked:bg-accent" />
                <Check className="pointer-events-none absolute inset-0 m-auto hidden size-4 text-on-accent peer-checked:block" strokeWidth={3.5} />
            </span>
            <span className="flex-1">{label}</span>
            {/* white 70% (fg-secondary) is the muted text that passes AA on surface-raised */}
            {count !== undefined && <span className="text-fg-secondary">{count}</span>}
        </label>
    );
}

/**
 * Single choice, as native radio buttons (arrow keys move between them). "All products" clears the
 * filter. Counts are catalog-wide, like the other sections; "All products" is every active product.
 */
function DiscountOptions({ filters, selected, onSelect }: { filters: CatalogFilters; selected: number | null; onSelect: (min: number | null) => void }) {
    const name = useId();
    const counts = new Map(filters.discounts.map((d) => [d.min_percent, d.product_count]));
    const total = filters.platforms.reduce((sum, p) => sum + p.product_count, 0);
    const options: { value: number | null; label: string; count: number | undefined }[] = [
        { value: null, label: 'All products', count: total },
        ...DISCOUNT_OPTIONS.map((min) => ({ value: min, label: discountLabel(min), count: counts.get(min) })),
    ];

    return (
        <ul className="space-y-0.5">
            {options.map((option) => (
                <li key={option.label}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold lg:min-h-9">
                        <span className="relative flex shrink-0">
                            <input
                                type="radio"
                                name={name}
                                checked={selected === option.value}
                                onChange={() => onSelect(option.value)}
                                className="peer size-5 cursor-pointer appearance-none rounded-full border-2 border-fg checked:border-accent"
                            />
                            <span className="pointer-events-none absolute inset-0 m-auto hidden size-2.5 rounded-full bg-accent peer-checked:block" />
                        </span>
                        <span className="flex-1">{option.label}</span>
                        {option.count !== undefined && <span className="text-fg-secondary">{option.count}</span>}
                    </label>
                </li>
            ))}
        </ul>
    );
}

/** Two euro inputs, applied together (button or Enter). Converted to cents for the API. */
function PriceRange({ params, update }: { params: StoreParams; update: (patch: Partial<StoreParams>) => void }) {
    const toEuros = (cents: number | null) => (cents === null ? '' : String(cents / 100));
    const [min, setMin] = useState(toEuros(params.price_min));
    const [max, setMax] = useState(toEuros(params.price_max));
    const [error, setError] = useState<string | null>(null);
    const errorId = useId();

    // Follow the URL (e.g. "Clear all", back/forward).
    useEffect(() => {
        setMin(toEuros(params.price_min));
    }, [params.price_min]);
    useEffect(() => {
        setMax(toEuros(params.price_max));
    }, [params.price_max]);

    function apply(event: FormEvent) {
        event.preventDefault();
        const parse = (value: string) => (value.trim() === '' ? null : Math.round(Number(value.replace(',', '.')) * 100));
        const minCents = parse(min);
        const maxCents = parse(max);
        if ([minCents, maxCents].some((v) => v !== null && (!Number.isFinite(v) || v < 0))) {
            setError('Enter prices as numbers, e.g. 10 or 24.99.');
            return;
        }
        if (minCents !== null && maxCents !== null && maxCents < minCents) {
            setError('The maximum must be at least the minimum.');
            return;
        }
        setError(null);
        update({ price_min: minCents, price_max: maxCents });
    }

    const input = 'h-11 w-full min-w-0 bg-surface-inset px-3 text-base font-semibold text-fg lg:h-10';

    return (
        <form onSubmit={apply} noValidate>
            <div className="flex items-center gap-2">
                <label className="sr-only" htmlFor={`${errorId}-min`}>
                    Minimum price in euros
                </label>
                <input id={`${errorId}-min`} inputMode="decimal" placeholder="Min" value={min} onChange={(e) => setMin(e.target.value)} aria-describedby={error ? errorId : undefined} className={input} />
                <span aria-hidden="true">–</span>
                <label className="sr-only" htmlFor={`${errorId}-max`}>
                    Maximum price in euros
                </label>
                <input id={`${errorId}-max`} inputMode="decimal" placeholder="Max" value={max} onChange={(e) => setMax(e.target.value)} aria-describedby={error ? errorId : undefined} className={input} />
            </div>
            {error && (
                <p id={errorId} role="alert" className="mt-2 text-xs font-semibold text-fg">
                    {error}
                </p>
            )}
            <button type="submit" className="mt-3 flex min-h-11 items-center text-sm font-extrabold text-accent hover:underline lg:min-h-8">
                Apply price
            </button>
        </form>
    );
}
