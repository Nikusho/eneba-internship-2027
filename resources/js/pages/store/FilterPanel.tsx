import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { type FormEvent, type ReactNode, useEffect, useId, useState } from 'react';
import type { CatalogFilters, FilterOption } from '@/lib/catalog';
import { DISCOUNT_OPTIONS, type StoreParams, discountLabel } from './storeParams';

const VISIBLE_OPTIONS = 5; // then "N more", as in the reference

/**
 * Store filters (docs/DESIGN.md §4): availability, discount, price range, platform, region, genre.
 * Every change is written to the URL immediately through `update`.
 * Counts are faceted (docs/API.md § Filter counts): each group counts with the other groups'
 * filters, so they show what each extra choice would give. Options with no results are disabled,
 * unless selected (so they can always be removed). While new counts load (`loading`), the old
 * ones are shown dimmed and nothing is disabled on their basis.
 */
export function FilterPanel({ filters, loading = false, params, update }: { filters: CatalogFilters; loading?: boolean; params: StoreParams; update: (patch: Partial<StoreParams>) => void }) {
    const toggle = (key: 'platform' | 'region' | 'genre', slug: string) =>
        update({ [key]: params[key].includes(slug) ? params[key].filter((s) => s !== slug) : [...params[key], slug] });

    return (
        <div className="divide-y divide-surface-page bg-surface-raised lg:divide-surface-page" aria-busy={loading}>
            <Section title="Availability">
                <CheckboxRow
                    label="In stock only"
                    count={filters.in_stock_count}
                    loading={loading}
                    checked={params.in_stock}
                    onChange={() => update({ in_stock: !params.in_stock })}
                />
            </Section>
            <Section title="Discount">
                <DiscountOptions filters={filters} loading={loading} selected={params.discount_min} onSelect={(discount_min) => update({ discount_min })} />
            </Section>
            <Section title="Price range (EUR)">
                <PriceRange params={params} update={update} range={filters.price} />
            </Section>
            <OptionSection title="Platform" loading={loading} options={filters.platforms} selected={params.platform} onToggle={(slug) => toggle('platform', slug)} />
            <OptionSection title="Region" loading={loading} options={filters.regions} selected={params.region} onToggle={(slug) => toggle('region', slug)} />
            <OptionSection title="Genre" loading={loading} options={filters.genres} selected={params.genre} onToggle={(slug) => toggle('genre', slug)} />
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

function OptionSection({ title, loading, options, selected, onToggle }: { title: string; loading: boolean; options: FilterOption[]; selected: string[]; onToggle: (slug: string) => void }) {
    const [expanded, setExpanded] = useState(false);
    // Selected options are always visible, even beyond the first five.
    const visible = expanded ? options : options.filter((o, i) => i < VISIBLE_OPTIONS || selected.includes(o.slug));
    const hidden = options.length - visible.length;

    return (
        <Section title={title}>
            <ul className="space-y-0.5">
                {visible.map((option) => (
                    <li key={option.slug}>
                        <CheckboxRow label={option.name} count={option.product_count} loading={loading} checked={selected.includes(option.slug)} onChange={() => onToggle(option.slug)} />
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

/** No results with the other filters: disabled, unless already selected or while new counts load. */
function unavailable(count: number | undefined, selected: boolean, loading: boolean): boolean {
    return count === 0 && !selected && !loading;
}

function CheckboxRow({ label, count, loading = false, checked, onChange }: { label: string; count?: number; loading?: boolean; checked: boolean; onChange: () => void }) {
    const disabled = unavailable(count, checked, loading);
    return (
        <label className={`flex min-h-11 items-center gap-3 text-sm font-semibold lg:min-h-9 ${disabled ? 'cursor-not-allowed opacity-45' : 'cursor-pointer'}`}>
            <span className="relative flex shrink-0">
                <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={onChange}
                    className="peer size-5 cursor-pointer appearance-none border-2 border-fg checked:border-accent checked:bg-accent disabled:cursor-not-allowed"
                />
                <Check className="pointer-events-none absolute inset-0 m-auto hidden size-4 text-on-accent peer-checked:block" strokeWidth={3.5} />
            </span>
            <span className="flex-1">{label}</span>
            {/* white 70% (fg-secondary) is the muted text that passes AA on surface-raised */}
            {count !== undefined && <span className={`text-fg-secondary tabular-nums transition-opacity ${loading ? 'opacity-50' : ''}`}>{count}</span>}
        </label>
    );
}

/**
 * Single choice, as native radio buttons (arrow keys move between them). "All products" clears the
 * filter. Counts are catalog-wide, like the other sections; "All products" is every active product.
 */
function DiscountOptions({ filters, loading, selected, onSelect }: { filters: CatalogFilters; loading: boolean; selected: number | null; onSelect: (min: number | null) => void }) {
    const name = useId();
    const counts = new Map(filters.discounts.map((d) => [d.min_percent, d.product_count]));
    const total = filters.discount_all_count;
    const options: { value: number | null; label: string; count: number | undefined }[] = [
        { value: null, label: 'All products', count: total },
        ...DISCOUNT_OPTIONS.map((min) => ({ value: min, label: discountLabel(min), count: counts.get(min) })),
    ];

    return (
        <ul className="space-y-0.5">
            {options.map((option) => {
                const checked = selected === option.value;
                const disabled = option.value !== null && unavailable(option.count, checked, loading);
                return (
                    <li key={option.label}>
                        <label className={`flex min-h-11 items-center gap-3 text-sm font-semibold lg:min-h-9 ${disabled ? 'cursor-not-allowed opacity-45' : 'cursor-pointer'}`}>
                            <span className="relative flex shrink-0">
                                <input
                                    type="radio"
                                    name={name}
                                    checked={checked}
                                    disabled={disabled}
                                    onChange={() => onSelect(option.value)}
                                    className="peer size-5 cursor-pointer appearance-none rounded-full border-2 border-fg checked:border-accent disabled:cursor-not-allowed"
                                />
                                <span className="pointer-events-none absolute inset-0 m-auto hidden size-2.5 rounded-full bg-accent peer-checked:block" />
                            </span>
                            <span className="flex-1">{option.label}</span>
                            {option.count !== undefined && <span className={`text-fg-secondary tabular-nums transition-opacity ${loading ? 'opacity-50' : ''}`}>{option.count}</span>}
                        </label>
                    </li>
                );
            })}
        </ul>
    );
}

/** Two euro inputs, applied together (button or Enter). Converted to cents for the API. */
function PriceRange({ params, update, range }: { params: StoreParams; update: (patch: Partial<StoreParams>) => void; range: CatalogFilters['price'] }) {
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
            {range.min_cents !== null && range.max_cents !== null && (
                <p className="mt-2 text-xs text-fg-secondary">
                    Prices €{(range.min_cents / 100).toFixed(2)} – €{(range.max_cents / 100).toFixed(2)} with your other filters
                </p>
            )}
        </form>
    );
}
