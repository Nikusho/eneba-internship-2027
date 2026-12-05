import { Check } from 'lucide-react';
import { useEffect } from 'react';
import { Link, Outlet, useLocation, useSearchParams } from 'react-router';
import { AccountCartSync, CartNotice } from '@/components/cart/AccountCartSync';
import { useLogoutFromOtherTabs } from '@/lib/auth';
import { ErrorBoundary } from '@/components/layout/ErrorBoundary';
import { Logo } from '@/components/layout/Logo';
import { Container } from '@/components/ui/Container';

/**
 * Layout for /cart, /checkout and /checkout/complete/:reference (docs/CHECKOUT.md § Layout): a
 * simplified header with our logo and the progress steps, no search or navigation, and a slim
 * footer. The step comes from the route, so it always matches the real stage of the purchase.
 */
export function CheckoutShell() {
    useLogoutFromOtherTabs(); // a logout in another tab signs this one out too
    const { pathname } = useLocation();
    useEffect(() => {
        window.scrollTo({ top: 0 });
    }, [pathname]);

    return (
        <div className="flex min-h-dvh flex-col">
            <a href="#content" className="sr-only z-50 bg-accent px-4 py-3 font-extrabold text-on-accent focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
                Skip to content
            </a>
            <p className="bg-surface-footer px-5 py-1.5 text-center text-xs text-fg-secondary">Demo project for an internship assignment. Not affiliated with Eneba. No real payments.</p>
            <AccountCartSync />
            <header className="border-b border-surface-nav bg-surface-page">
                <Container className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-8 md:py-5">
                    <Logo />
                    <CheckoutSteps />
                </Container>
            </header>
            <CartNotice />
            <main id="content" tabIndex={-1} className="flex-1 outline-none">
                <ErrorBoundary resetKey={pathname}>
                    <Outlet />
                </ErrorBoundary>
            </main>
            <footer className="bg-surface-footer">
                <Container className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-5 text-xs text-fg-secondary">
                    <p>© 2026 Nevio (demo project). Payments are simulated; keys are fictional.</p>
                    <Link to="/store" className="font-semibold text-fg hover:underline">
                        Continue shopping
                    </Link>
                </Container>
            </footer>
        </div>
    );
}

type StepState = 'done' | 'current' | 'upcoming' | 'skipped';

/**
 * Cart → Payment → Get your product. Buy now skips the cart, so on its checkout and confirmation
 * the Cart step is marked "skipped" (express checkout never reads or changes the cart).
 */
export function CheckoutSteps() {
    const { pathname } = useLocation();
    const [search] = useSearchParams();
    const step = pathname.startsWith('/checkout/complete') ? 3 : pathname.startsWith('/checkout') ? 2 : 1;
    const express = step === 2 ? search.has('buy') : step === 3 ? search.get('via') === 'buy_now' : false;

    const states: StepState[] = [
        express ? 'skipped' : step > 1 ? 'done' : 'current',
        step > 2 ? 'done' : step === 2 ? 'current' : 'upcoming',
        step === 3 ? 'current' : 'upcoming',
    ];
    const labels = ['Cart', 'Payment', 'Get your product'];

    return (
        <nav aria-label="Checkout progress" className="w-full sm:w-auto">
            <ol className="flex items-start sm:items-center">
                {labels.map((label, i) => {
                    const state = states[i]!;
                    // From the cart checkout you can go back to the cart; finished orders and Buy now can't.
                    const back = i === 0 && step === 2 && state === 'done';
                    const content = (
                        <>
                            <StepMarker state={state} number={i + 1} />
                            <span className={`text-xs leading-tight font-bold sm:text-sm ${state === 'current' ? 'text-fg' : 'text-fg-secondary'}`}>
                                {label}
                                {state === 'skipped' && <span className="block text-2xs font-semibold sm:inline sm:text-xs"> (skipped)</span>}
                                {state === 'done' && <span className="sr-only"> (completed)</span>}
                            </span>
                        </>
                    );
                    return (
                        <li key={label} aria-current={state === 'current' ? 'step' : undefined} className="flex min-w-0 flex-1 items-start sm:flex-none sm:items-center">
                            {back ? (
                                <Link to="/cart" className="flex min-h-11 flex-col items-center gap-1.5 text-center hover:underline sm:flex-row sm:gap-2 sm:text-left">
                                    {content}
                                </Link>
                            ) : (
                                <span className="flex min-h-11 flex-col items-center gap-1.5 text-center sm:flex-row sm:gap-2 sm:text-left">{content}</span>
                            )}
                            {i < labels.length - 1 && <span aria-hidden="true" className={`mx-2 mt-3.5 h-px min-w-4 flex-1 sm:mx-3 sm:mt-0 sm:w-10 sm:flex-none ${states[i + 1] === 'upcoming' ? 'bg-surface-raised' : 'bg-highlight'}`} />}
                        </li>
                    );
                })}
            </ol>
        </nav>
    );
}

function StepMarker({ state, number }: { state: StepState; number: number }) {
    const base = 'flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold';
    if (state === 'done') {
        return (
            <span aria-hidden="true" className={`${base} bg-highlight text-surface-card`}>
                <Check className="size-4" strokeWidth={3} />
            </span>
        );
    }
    if (state === 'current') return <span aria-hidden="true" className={`${base} bg-accent text-on-accent`}>{number}</span>;
    if (state === 'skipped') return <span aria-hidden="true" className={`${base} border border-dashed border-fg-secondary text-fg-secondary`}>–</span>;
    return <span aria-hidden="true" className={`${base} border border-surface-raised text-fg-secondary`}>{number}</span>;
}
