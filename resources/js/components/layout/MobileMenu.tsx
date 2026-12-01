import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Drawer } from '@/components/ui/Drawer';
import { storeUrl, useCatalogFilters } from '@/lib/catalog';
import { LinkSkeletons } from './LinkSkeletons';
import { BROWSE_LINKS } from './navigation';

/** Navigation drawer below the `lg` breakpoint. */
export function MobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
    const filters = useCatalogFilters();

    return (
        <Drawer open={open} onClose={onClose} title="Menu">
            <nav aria-label="Mobile" className="space-y-6 px-5 py-5">
                <Section title="Browse">
                    {BROWSE_LINKS.map((link) => (
                        <MenuLink key={link.label} to={link.to}>
                            {link.label}
                        </MenuLink>
                    ))}
                </Section>
                <Section title="Platforms">
                    {filters.data ? (
                        filters.data.platforms.map((platform) => (
                            <MenuLink key={platform.slug} to={storeUrl({ platform: platform.slug })}>
                                {platform.name}
                            </MenuLink>
                        ))
                    ) : (
                        <LinkSkeletons count={6} className="h-11" />
                    )}
                </Section>
                <Section title="Genres">
                    {filters.data ? (
                        filters.data.genres.map((genre) => (
                            <MenuLink key={genre.slug} to={storeUrl({ genre: genre.slug })}>
                                {genre.name}
                            </MenuLink>
                        ))
                    ) : (
                        <LinkSkeletons count={12} className="h-11" />
                    )}
                </Section>
                {filters.isError && <p className="text-sm text-fg-secondary">Platforms and genres couldn’t be loaded.</p>}
            </nav>
        </Drawer>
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
