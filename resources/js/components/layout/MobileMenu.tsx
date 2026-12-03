import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Drawer } from '@/components/ui/Drawer';
import { useLogout, useUser } from '@/lib/auth';
import { storeUrl, useCatalogFilters } from '@/lib/catalog';
import { LinkSkeletons } from './LinkSkeletons';
import { BROWSE_LINKS } from './navigation';

/** Navigation drawer below the `lg` breakpoint. */
export function MobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
    const filters = useCatalogFilters();
    const user = useUser();
    const logout = useLogout();

    return (
        <Drawer open={open} onClose={onClose} title="Menu">
            <nav aria-label="Mobile" className="space-y-6 px-5 py-5">
                <Section title={user.data ? `Signed in as ${user.data.name.split(' ')[0]}` : 'Account'}>
                    {user.data ? (
                        <>
                            <MenuLink to="/account">My account</MenuLink>
                            <MenuLink to="/orders">Your orders</MenuLink>
                            <MenuLink to="/wishlist">Wishlist</MenuLink>
                            <li>
                                <button
                                    type="button"
                                    onClick={() => logout.mutate(undefined, { onSuccess: onClose })}
                                    className="flex min-h-11 w-full items-center text-left text-base font-semibold hover:text-accent"
                                >
                                    Log out
                                </button>
                                {logout.isError && (
                                    <p role="alert" className="mt-3 text-sm font-semibold text-accent">
                                        You’re still signed in: logging out didn’t work. Check your connection and try again.
                                    </p>
                                )}
                            </li>
                        </>
                    ) : (
                        <>
                            <MenuLink to="/login">Log in</MenuLink>
                            <MenuLink to="/register">Create an account</MenuLink>
                        </>
                    )}
                </Section>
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
