import { Menu, Search, X } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { CartButton } from '@/components/cart/CartButton';
import { SearchBox } from '@/components/search/SearchBox';
import { WishlistHeaderLink } from '@/components/wishlist/WishlistButton';
import { Container } from '@/components/ui/Container';
import { storeUrl, useCatalogFilters } from '@/lib/catalog';
import { DesktopAccountLinks, MobileAccountButton } from './AccountLinks';
import { CategoriesMenu } from './CategoriesMenu';
import { Logo } from './Logo';
import { LinkSkeletons } from './LinkSkeletons';
import { MobileMenu } from './MobileMenu';
import { BROWSE_LINKS } from './navigation';

/**
 * Desktop (lg+): 97px top row (logo + search) and a 50px navigation row (docs/DESIGN.md §2).
 * Below lg: one 56px row (menu, logo, search toggle); search opens as a full-width panel.
 * Wishlist, cart and account entries are on the right.
 */
export function Header() {
    const [menuOpen, setMenuOpen] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const searchPanelId = useId();
    const location = useLocation();

    useEffect(() => {
        setSearchOpen(false);
    }, [location]);

    return (
        <header className="bg-surface-page">
            {/* Below lg */}
            <div className="border-b border-surface-nav lg:hidden">
                <div className="flex h-14 items-center px-2 sm:gap-1 sm:px-3">
                    <button type="button" onClick={() => setMenuOpen(true)} className="flex size-11 shrink-0 items-center justify-center" aria-label="Open menu">
                        <Menu className="size-7" strokeWidth={1.75} />
                    </button>
                    <Logo />
                    <button
                        type="button"
                        onClick={() => setSearchOpen((value) => !value)}
                        aria-expanded={searchOpen}
                        aria-controls={searchPanelId}
                        aria-label={searchOpen ? 'Close search' : 'Open search'}
                        className="ml-auto flex size-11 shrink-0 items-center justify-center"
                    >
                        {searchOpen ? <X className="size-7" strokeWidth={1.75} /> : <Search className="size-7" strokeWidth={1.75} />}
                    </button>
                    <WishlistHeaderLink />
                    <CartButton />
                    <MobileAccountButton />
                </div>
                <div id={searchPanelId} hidden={!searchOpen} className="px-5 pb-4">
                    {searchOpen && <SearchBox autoFocus onNavigate={() => setSearchOpen(false)} />}
                </div>
            </div>
            <MobileMenu open={menuOpen} onClose={() => setMenuOpen(false)} />

            {/* lg and up */}
            <div className="hidden lg:block">
                <Container className="flex h-[97px] items-center gap-5">
                    <Logo />
                    <div className="ml-5 w-full max-w-[550px]">
                        <SearchBox />
                    </div>
                    <div className="ml-auto flex shrink-0 items-center gap-5">
                        <div className="flex items-center gap-1">
                            <WishlistHeaderLink />
                            <CartButton />
                        </div>
                        <DesktopAccountLinks />
                    </div>
                </Container>
                <nav aria-label="Main" className="bg-surface-nav">
                    <Container className="flex h-[50px] items-center gap-5 text-base">
                        <CategoriesMenu />
                        <DesktopLinks />
                    </Container>
                </nav>
            </div>
        </header>
    );
}

function DesktopLinks() {
    const filters = useCatalogFilters();
    const links = [...BROWSE_LINKS.slice(1, 3), ...(filters.data?.platforms ?? []).map((p) => ({ label: p.name, to: storeUrl({ platform: p.slug }) }))];

    return (
        <ul className="flex min-w-0 items-center gap-5 overflow-hidden">
            {!filters.data && <LinkSkeletons count={6} failed={filters.isError} className="order-last h-[50px] shrink-0 [&>span]:!w-24" />}
            {links.map((link) => (
                <li key={link.label} className="shrink-0">
                    <Link to={link.to} className="whitespace-nowrap hover:text-accent">
                        {link.label}
                    </Link>
                </li>
            ))}
        </ul>
    );
}
