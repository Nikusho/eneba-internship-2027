import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router';
import { AccountCartSync, CartNotice } from '@/components/cart/AccountCartSync';
import { useLogoutFromOtherTabs } from '@/lib/auth';
import { ErrorBoundary } from './ErrorBoundary';
import { Footer } from './Footer';
import { Header } from './Header';

/** Every page: skip link, demo notice, header, main content, footer. */
export function AppShell() {
    useLogoutFromOtherTabs(); // a logout in another tab signs this one out too
    const { pathname } = useLocation();
    useEffect(() => {
        window.scrollTo({ top: 0 });
    }, [pathname]);

    return (
        <div className="flex min-h-dvh flex-col">
            <a
                href="#content"
                className="sr-only z-50 bg-accent px-4 py-3 font-extrabold text-on-accent focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
            >
                Skip to content
            </a>
            <p className="bg-surface-footer px-5 py-1.5 text-center text-xs text-fg-secondary">
                Demo project for an internship assignment. Not affiliated with Eneba. No real payments.
            </p>
            <AccountCartSync />
            <Header />
            <CartNotice />
            <main id="content" tabIndex={-1} className="flex-1 outline-none">
                <ErrorBoundary resetKey={pathname}>
                    <Outlet />
                </ErrorBoundary>
            </main>
            <Footer />
        </div>
    );
}
