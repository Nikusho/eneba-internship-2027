import { X } from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router';
import { storeUrl, useCatalogFilters } from '@/lib/catalog';
import { BROWSE_LINKS } from './navigation';

/**
 * Navigation drawer below the `lg` breakpoint. A native <dialog> opened with showModal():
 * the browser traps focus, closes it on Esc and returns focus to the menu button.
 */
export function MobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const location = useLocation();
    const filters = useCatalogFilters();

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (open && !dialog.open) dialog.showModal();
        if (!open && dialog.open) dialog.close();
    }, [open]);

    // Navigating closes the menu (closing an already closed menu does nothing).
    // onClose is deliberately not a dependency: only a route change should trigger this.
    useEffect(() => onClose(), [location]);

    return (
        <dialog
            ref={dialogRef}
            onClose={onClose}
            onClick={(event) => event.target === dialogRef.current && onClose()} // click on the backdrop
            aria-label="Menu"
            className="m-0 h-dvh max-h-none w-[min(320px,85vw)] max-w-none bg-surface-page text-fg backdrop:bg-surface-footer/70"
        >
            <div className="flex h-14 items-center justify-between border-b border-surface-nav px-5">
                <span className="text-base font-extrabold">Menu</span>
                <button type="button" onClick={onClose} className="-mr-2 flex size-11 items-center justify-center" aria-label="Close menu">
                    <X className="size-6" />
                </button>
            </div>

            <nav aria-label="Mobile" className="space-y-6 px-5 py-5">
                <Section title="Browse">
                    {BROWSE_LINKS.map((link) => (
                        <MenuLink key={link.label} to={link.to}>
                            {link.label}
                        </MenuLink>
                    ))}
                </Section>
                <Section title="Platforms">
                    {(filters.data?.platforms ?? []).map((platform) => (
                        <MenuLink key={platform.slug} to={storeUrl({ platform: platform.slug })}>
                            {platform.name}
                        </MenuLink>
                    ))}
                </Section>
                <Section title="Genres">
                    {(filters.data?.genres ?? []).map((genre) => (
                        <MenuLink key={genre.slug} to={storeUrl({ genre: genre.slug })}>
                            {genre.name}
                        </MenuLink>
                    ))}
                </Section>
                {filters.isError && <p className="text-sm text-fg-secondary">Platforms and genres couldn’t be loaded.</p>}
            </nav>
        </dialog>
    );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section>
            <h2 className="mb-1 text-xs font-extrabold tracking-wide text-fg-secondary uppercase">{title}</h2>
            <ul>{children}</ul>
        </section>
    );
}

function MenuLink({ to, children }: { to: string; children: ReactNode }) {
    return (
        <li>
            <Link to={to} className="flex min-h-11 items-center text-base font-semibold hover:text-accent">
                {children}
            </Link>
        </li>
    );
}
