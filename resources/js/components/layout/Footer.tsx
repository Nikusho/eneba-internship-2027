import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Container } from '@/components/ui/Container';
import { storeUrl, useCatalogFilters } from '@/lib/catalog';
import { LinkSkeletons } from './LinkSkeletons';
import { BROWSE_LINKS } from './navigation';

/** Our own footer: real links only, plus the demo disclaimer. No payment or partner logos. */
export function Footer() {
    const filters = useCatalogFilters();

    return (
        <footer className="mt-16 bg-surface-footer">
            <Container className="grid gap-8 py-12 sm:grid-cols-2 lg:grid-cols-4">
                <Column title="Browse">
                    {BROWSE_LINKS.map((link) => (
                        <FooterLink key={link.label} to={link.to}>
                            {link.label}
                        </FooterLink>
                    ))}
                </Column>
                <Column title="Platforms">
                    {filters.data ? (
                        filters.data.platforms.map((platform) => (
                            <FooterLink key={platform.slug} to={storeUrl({ platform: platform.slug })}>
                                {platform.name}
                            </FooterLink>
                        ))
                    ) : (
                        <LinkSkeletons count={6} failed={filters.isError} className="h-8" />
                    )}
                </Column>
                <div className="sm:col-span-2">
                    <h2 className="mb-3 text-base font-extrabold">About this demo</h2>
                    <p className="mb-2 text-sm font-bold text-fg">Unlock your next adventure.</p>
                    <p className="max-w-prose text-sm text-fg-secondary">
                        Nevio is a fictional marketplace built for the Eneba Intern Assignment 2027. It is not affiliated with, endorsed by or
                        connected to Eneba. Sellers, prices and digital keys are fictional, keys can’t be redeemed, and no real payments are
                        taken.
                    </p>
                </div>
            </Container>
            <div className="border-t border-surface-nav">
                <Container className="py-5 text-xs text-fg-secondary">
                    © 2026 Nevio (demo project). Game titles and names are trademarks of their respective owners and are used for
                    identification only.
                </Container>
            </div>
        </footer>
    );
}

function Column({ title, children }: { title: string; children: ReactNode }) {
    return (
        <div>
            <h2 className="mb-3 text-base font-extrabold">{title}</h2>
            <ul className="space-y-1">{children}</ul>
        </div>
    );
}

function FooterLink({ to, children }: { to: string; children: ReactNode }) {
    return (
        <li>
            <Link to={to} className="inline-flex min-h-8 items-center text-sm hover:text-accent">
                {children}
            </Link>
        </li>
    );
}
