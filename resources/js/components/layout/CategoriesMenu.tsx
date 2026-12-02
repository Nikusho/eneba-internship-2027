import { Menu } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { storeUrl, useCatalogFilters } from '@/lib/catalog';
import { BROWSE_LINKS } from './navigation';

/**
 * Desktop "☰ Categories" disclosure in the navigation row: browse shortcuts, platforms and genres
 * (from the API). It holds every link of the navigation row, so links hidden there for lack of
 * space stay reachable.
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

            <div id={panelId} hidden={!open} className="absolute top-full left-0 z-30 grid w-[720px] grid-cols-[150px_180px_1fr] gap-6 bg-surface-card p-5 shadow-popover">
                <MenuGroup title="Browse" links={BROWSE_LINKS.map((l) => ({ ...l, count: undefined }))} />
                {filters.isError ? (
                    <p className="col-span-2 text-sm text-fg-secondary">Categories couldn’t be loaded.</p>
                ) : (
                    <>
                        <MenuGroup title="Platforms" links={(filters.data?.platforms ?? []).map((p) => ({ label: p.name, to: storeUrl({ platform: p.slug }), count: p.product_count }))} />
                        <MenuGroup title="Genres" columns links={(filters.data?.genres ?? []).map((g) => ({ label: g.name, to: storeUrl({ genre: g.slug }), count: g.product_count }))} />
                    </>
                )}
            </div>
        </div>
    );
}

function MenuGroup({ title, links, columns = false }: { title: string; links: { label: string; to: string; count: number | undefined }[]; columns?: boolean }) {
    return (
        <section>
            <h2 className="mb-3 text-sm font-extrabold text-fg-secondary uppercase">{title}</h2>
            <ul className={columns ? 'grid grid-cols-2 gap-x-4 gap-y-1' : 'space-y-1'}>
                {links.map((link) => (
                    <li key={link.label}>
                        <Link to={link.to} className="flex justify-between gap-2 py-1.5 text-sm font-semibold hover:text-accent">
                            {link.label}
                            {link.count !== undefined && <span className="text-fg-muted">{link.count}</span>}
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    );
}
