import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { LoaderCircle, Search, X } from 'lucide-react';
import { type FormEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { ProductCover } from '@/components/ui/ProductCover';
import { Price } from '@/components/ui/Price';
import { ApiError, apiGet } from '@/lib/api';
import { type ProductListItem, productUrl, storeUrl } from '@/lib/catalog';
import { useDebouncedValue } from '@/lib/hooks';

const MIN_LENGTH = 2; // matches the API's validation
const DEBOUNCE_MS = 200;

type Option = { kind: 'product'; product: ProductListItem } | { kind: 'all' };

/**
 * Global search with suggestions (ARIA 1.2 combobox with a listbox popup).
 * - Suggestions come from GET /api/search/suggest, debounced, from 2 characters.
 * - ↑/↓ move through suggestions, Enter opens the highlighted one (or all results),
 *   Esc closes the list (a second Esc clears the input), Tab closes it.
 * - Submitting goes to /store?q=… (the full results page).
 */
export function SearchBox({ autoFocus = false, onNavigate }: { autoFocus?: boolean; onNavigate?: () => void }) {
    const navigate = useNavigate();
    const location = useLocation();
    const [searchParams] = useSearchParams();
    const id = useId();
    const listboxId = `${id}-listbox`;
    const inputRef = useRef<HTMLInputElement>(null);

    const [value, setValue] = useState('');
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(-1);

    // Keep the input in sync with the query on the results page (e.g. after back/forward).
    const urlQuery = location.pathname === '/store' ? (searchParams.get('q') ?? '') : '';
    useEffect(() => {
        setValue(urlQuery);
    }, [urlQuery]);

    const typed = value.trim();
    const term = useDebouncedValue(typed, DEBOUNCE_MS);
    const enabled = term.length >= MIN_LENGTH;

    const suggestions = useQuery({
        queryKey: ['search-suggest', term],
        queryFn: ({ signal }) => apiGet<{ data: ProductListItem[] }>(`/search/suggest?q=${encodeURIComponent(term)}`, signal),
        enabled,
        staleTime: 60_000,
        placeholderData: keepPreviousData, // keep showing the last results while the next ones load
        retry: false,
    });

    const products = enabled ? (suggestions.data?.data ?? []) : [];
    const waiting = typed !== term || suggestions.isFetching; // debouncing or loading
    const showPopup = open && typed.length >= MIN_LENGTH;
    const firstLoad = waiting && suggestions.data === undefined;

    const errorMessage =
        suggestions.error instanceof ApiError && suggestions.error.status === 429
            ? 'Too many searches. Please wait a moment.'
            : suggestions.isError
              ? 'Search is unavailable right now.'
              : null;

    // Only options that are actually visible can be highlighted with the keyboard.
    const options: Option[] =
        showPopup && !firstLoad && !errorMessage && products.length > 0
            ? [...products.map((product) => ({ kind: 'product' as const, product })), { kind: 'all' as const }]
            : [];

    // A new result set invalidates the highlighted option.
    useEffect(() => {
        setActive(-1);
    }, [term]);

    const status = !showPopup
        ? ''
        : errorMessage
          ? errorMessage
          : firstLoad
            ? 'Searching…'
            : products.length === 0
              ? `No games found for “${term}”.`
              : `${products.length} suggestion${products.length === 1 ? '' : 's'} available. Use the up and down arrows to browse.`;

    function close() {
        setOpen(false);
        setActive(-1);
    }

    function go(url: string, { keepValue }: { keepValue: boolean }) {
        close();
        if (!keepValue) setValue('');
        inputRef.current?.blur();
        onNavigate?.();
        navigate(url);
    }

    function choose(option: Option) {
        if (option.kind === 'product') go(productUrl(option.product.slug), { keepValue: false });
        else go(storeUrl({ q: typed }), { keepValue: true });
    }

    function onSubmit(event: FormEvent) {
        event.preventDefault();
        if (typed) go(storeUrl({ q: typed }), { keepValue: true });
    }

    function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
        switch (event.key) {
            case 'ArrowDown':
            case 'ArrowUp': {
                event.preventDefault();
                setOpen(true);
                const count = options.length;
                if (count === 0) return;
                // Wraps around at both ends; from "nothing highlighted", ↓ goes to the first and ↑ to the last.
                setActive((current) =>
                    event.key === 'ArrowDown' ? (current + 1) % count : current <= 0 ? count - 1 : current - 1,
                );
                break;
            }
            case 'Enter':
                // Handled here rather than relying on implicit form submission.
                event.preventDefault();
                if (showPopup && active >= 0 && options[active]) choose(options[active]);
                else if (typed) go(storeUrl({ q: typed }), { keepValue: true });
                break;
            case 'Escape':
                // type="search" inputs clear themselves on Esc by default; we want Esc to close the list first.
                event.preventDefault();
                if (showPopup) close();
                else setValue('');
                break;
            case 'Tab':
                close();
                break;
        }
    }

    return (
        <form role="search" onSubmit={onSubmit} className="relative w-full" aria-label="Site search">
            <label htmlFor={`${id}-input`} className="sr-only">
                Search for games
            </label>
            <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-4 size-6 -translate-y-1/2 text-fg" strokeWidth={1.75} />
                <input
                    ref={inputRef}
                    id={`${id}-input`}
                    type="search"
                    role="combobox"
                    aria-expanded={showPopup}
                    aria-controls={listboxId}
                    aria-autocomplete="list"
                    aria-activedescendant={showPopup && active >= 0 ? `${id}-option-${active}` : undefined}
                    autoComplete="off"
                    spellCheck={false}
                    enterKeyHint="search"
                    autoFocus={autoFocus}
                    placeholder="Search for games"
                    value={value}
                    onChange={(event) => {
                        setValue(event.target.value);
                        setOpen(true);
                    }}
                    onFocus={() => setOpen(true)}
                    onBlur={close}
                    onKeyDown={onKeyDown}
                    maxLength={100}
                    className="h-12 w-full border border-fg bg-transparent pr-12 pl-[52px] text-base font-extrabold text-fg outline-offset-0 [&::-webkit-search-cancel-button]:hidden lg:h-[57px] lg:text-search"
                />
                <div className="absolute top-1/2 right-3 flex -translate-y-1/2 items-center">
                    {waiting && typed.length >= MIN_LENGTH ? (
                        <LoaderCircle className="size-5 animate-spin text-fg-secondary" aria-hidden="true" />
                    ) : value ? (
                        <button
                            type="button"
                            onMouseDown={(event) => event.preventDefault()} // keep focus in the input
                            onClick={() => {
                                setValue('');
                                inputRef.current?.focus();
                            }}
                            className="flex size-8 items-center justify-center text-fg-secondary hover:text-fg"
                            aria-label="Clear search"
                        >
                            <X className="size-5" />
                        </button>
                    ) : null}
                </div>
            </div>

            {/* Announced to screen readers; visually the list itself shows the state. */}
            <div className="sr-only" role="status" aria-live="polite">
                {status}
            </div>

            <ul
                id={listboxId}
                role="listbox"
                aria-label="Search suggestions"
                hidden={!showPopup}
                onMouseDown={(event) => event.preventDefault()} // clicking an option must not blur the input first
                className="absolute top-full right-0 left-0 z-40 max-h-[70vh] overflow-y-auto border border-t-0 border-fg bg-surface-card shadow-popover"
            >
                {showPopup && firstLoad && <SkeletonRows />}

                {showPopup && !firstLoad && errorMessage && <li className="px-4 py-4 text-sm text-fg-secondary">{errorMessage}</li>}

                {showPopup && !firstLoad && !errorMessage && products.length === 0 && (
                    <li className="px-4 py-4 text-sm text-fg-secondary">No games found for “{term}”. Check the spelling or try fewer words.</li>
                )}

                {options.map((option, index) =>
                        option.kind === 'product' ? (
                            <li
                                key={option.product.slug}
                                id={`${id}-option-${index}`}
                                role="option"
                                aria-selected={index === active}
                                onClick={() => choose(option)}
                                onMouseEnter={() => setActive(index)}
                                className={`flex cursor-pointer items-center gap-3 border-l-[3px] px-4 py-2 ${index === active ? 'border-accent bg-surface-row' : 'border-transparent'}`}
                            >
                                <ProductCover src={option.product.cover_image_url} slug={option.product.slug} title={option.product.title} size="thumb" className="w-9 shrink-0" />
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-extrabold">{option.product.title}</span>
                                    <span className="block truncate text-xs text-fg-muted">
                                        {option.product.platform.name} · <span className="font-extrabold text-region">{option.product.region.code}</span>
                                    </span>
                                </span>
                                <Price cents={option.product.lowest_price_cents} className="shrink-0" />
                            </li>
                        ) : (
                            <li
                                key="all"
                                id={`${id}-option-${index}`}
                                role="option"
                                aria-selected={index === active}
                                onClick={() => choose(option)}
                                onMouseEnter={() => setActive(index)}
                                className={`flex cursor-pointer items-center gap-2 border-t border-l-[3px] border-t-surface-row px-4 py-3 text-sm font-extrabold text-accent ${index === active ? 'border-l-accent bg-surface-row' : 'border-l-transparent'}`}
                            >
                                <Search className="size-4" strokeWidth={2.5} />
                                See all results for “{typed}”
                            </li>
                        ),
                    )}
            </ul>
        </form>
    );
}

function SkeletonRows() {
    return (
        <>
            {[0, 1, 2].map((i) => (
                <li key={i} aria-hidden="true" className="flex items-center gap-3 px-4 py-2">
                    <span className="aspect-[3/4] w-9 animate-pulse bg-surface-row" />
                    <span className="flex-1 space-y-2">
                        <span className="block h-3 w-2/3 animate-pulse bg-surface-row" />
                        <span className="block h-3 w-1/3 animate-pulse bg-surface-row" />
                    </span>
                </li>
            ))}
        </>
    );
}
