import { Menu } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { storeUrl, useCatalogFilters } from '@/lib/catalog';

/**
 * Desktop "☰ Categories" disclosure in the navigation row: genres from the API.
 * Closes on Esc (returning focus to the button), on an outside click and on navigation.
 */
export function CategoriesMenu() {
    const [open, setOpen] = useState(false);
    const panelId = useId();
    const rootRef = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const location = useLocation();
    const filters = useCatalogFilters();

    useEffect(() => {
        setOpen(false);
    }, [location]);

    useEffect(() => {
        if (!open) return;
        const onPointer = (event: PointerEvent) => {
            if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
        };
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setOpen(false);
                buttonRef.current?.focus();
            }
        };
        document.addEventListener('pointerdown', onPointer);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('pointerdown', onPointer);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    return (
        <div ref={rootRef} className="relative">
            <button
                ref={buttonRef}
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => setOpen((value) => !value)}
                className="flex h-[50px] items-center gap-2 text-base hover:text-accent"
            >
                <Menu className="size-6" strokeWidth={1.75} />
                Categories
            </button>

            <div id={panelId} hidden={!open} className="absolute top-full left-0 z-30 w-[520px] bg-surface-card p-5 shadow-popover">
                <h2 className="mb-3 text-sm font-extrabold text-fg-secondary uppercase">Genres</h2>
                {filters.isError ? (
                    <p className="text-sm text-fg-secondary">Categories couldn’t be loaded.</p>
                ) : (
                    <ul className="grid grid-cols-3 gap-x-4 gap-y-1">
                        {(filters.data?.genres ?? []).map((genre) => (
                            <li key={genre.slug}>
                                <Link to={storeUrl({ genre: genre.slug })} className="flex justify-between py-1.5 text-sm font-semibold hover:text-accent">
                                    {genre.name}
                                    <span className="text-fg-muted">{genre.product_count}</span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}
