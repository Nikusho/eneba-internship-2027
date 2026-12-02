import { LoaderCircle, Lock } from 'lucide-react';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Notice } from '@/components/ui/Notice';
import { ApiError } from '@/lib/api';
import { useUser } from '@/lib/auth';
import { type Quote, cart, newIdempotencyKey, useCart, useCartStatus, useCheckout, useQuote } from '@/lib/cart';
import { formatPrice } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';

/**
 * /checkout (signed in): review the server-priced cart and pay (simulated).
 * The buyer pays exactly the total shown here: it's sent as expected_total_cents, and the
 * server refuses (409) if its own total differs. See docs/CHECKOUT.md.
 */
export function CheckoutPage() {
    useDocumentTitle('Checkout');
    const user = useUser();
    const items = useCart();
    const status = useCartStatus();
    const quote = useQuote(items);
    const checkout = useCheckout();
    const navigate = useNavigate();

    // One idempotency key per checkout attempt: a double click or a retry re-sends the SAME key, so
    // the server returns the order it already created instead of making a second one. A new key is
    // only made after the server rejects the attempt (e.g. prices changed), i.e. for a new attempt.
    const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey);
    const [changed, setChanged] = useState<string | null>(null);

    if (user.isPending || (user.data && !status.ready && !checkout.isSuccess)) return <Container className="py-12" ><div className="h-64 animate-pulse bg-surface-card" /></Container>;
    if (!user.data) return <Navigate to="/login?redirect=%2Fcheckout" replace />;
    if (items.length === 0 && !checkout.isSuccess) return <Navigate to="/cart" replace />;

    function pay(current: Quote) {
        setChanged(null);
        checkout.mutate(
            { items, expectedTotalCents: current.total_cents, idempotencyKey },
            {
                onSuccess: ({ data }) => {
                    cart.clear();
                    navigate(`/orders/${data.reference}?new=1`, { replace: true });
                },
                onError: (error) => {
                    if (error instanceof ApiError && error.status === 409) {
                        // Prices or stock changed: show the fresh quote; paying again is a new attempt.
                        const code = (error.body as { code?: string } | null)?.code;
                        setChanged(
                            code === 'price_changed'
                                ? 'Prices changed since you last saw your cart. The total above is up to date: check it, then pay again.'
                                : 'Some items sold out or changed while you were checking out. Nothing was charged. Please review your cart.',
                        );
                        setIdempotencyKey(newIdempotencyKey());
                        quote.refetch();
                    }
                },
            },
        );
    }

    const data = quote.data;
    const blocked = !data || data.has_problems || data.lines.length === 0;
    const errorText =
        checkout.error instanceof ApiError && checkout.error.status === 409
            ? null // shown as `changed` below
            : checkout.error instanceof ApiError && checkout.error.status === 402
              ? 'The payment was declined. Nothing was charged.'
              : checkout.error instanceof ApiError && checkout.error.status === 429
                ? 'Too many attempts. Please wait a minute.'
                : checkout.error
                  ? 'Something went wrong. Nothing was charged. Please try again.'
                  : null;

    return (
        <Container className="py-8 md:py-12">
            <h1 className="text-[24px] leading-[30px] font-bold lg:text-display">Checkout</h1>

            <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_350px] lg:items-start">
                <section aria-labelledby="review-heading" className="bg-surface-card p-5">
                    <h2 id="review-heading" className="text-lg font-extrabold">
                        Review your order
                    </h2>
                    {quote.isPending ? (
                        <div className="mt-4 h-24 animate-pulse bg-surface-row" />
                    ) : quote.isError || !data ? (
                        <Notice role="alert" title="Your cart couldn’t be checked" action={<Button onClick={() => quote.refetch()}>Try again</Button>} />
                    ) : (
                        <ul className="mt-4 divide-y divide-surface-row">
                            {data.lines.map((line) => (
                                <li key={line.offer_id} className="flex justify-between gap-4 py-3 text-sm">
                                    <span className="min-w-0">
                                        <span className="font-extrabold">{line.product?.title ?? 'Unavailable product'}</span>
                                        <span className="block text-xs text-fg-secondary">
                                            {line.product && `${line.product.platform.name} · ${line.product.region.name} · `}
                                            {line.seller && `${line.seller.name} · `}
                                            {line.quantity} × {line.unit_price_cents !== null ? formatPrice(line.unit_price_cents) : '—'}
                                        </span>
                                        {line.problem && <span className="block text-xs font-semibold text-accent">Changed since you added it. Review in your cart.</span>}
                                    </span>
                                    <span className="shrink-0 font-extrabold">{formatPrice(line.line_total_cents)}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>

                <aside aria-labelledby="pay-heading" className="bg-surface-raised p-5 lg:sticky lg:top-5">
                    <h2 id="pay-heading" className="text-lg font-extrabold">
                        Payment
                    </h2>
                    <p className="mt-2 text-sm text-fg-secondary">Simulated payment for this demo: no card details, no real money.</p>
                    <div className="mt-4 flex items-baseline justify-between border-t border-surface-page pt-3">
                        <span className="font-extrabold">Total</span>
                        <span className="text-price-lg font-extrabold">{data ? formatPrice(data.total_cents) : '—'}</span>
                    </div>

                    {changed && (
                        <p role="alert" className="mt-4 border-l-4 border-accent bg-surface-page px-4 py-3 text-sm font-semibold">
                            {changed}
                        </p>
                    )}
                    {errorText && (
                        <p role="alert" className="mt-4 border-l-4 border-accent bg-surface-page px-4 py-3 text-sm font-semibold">
                            {errorText}
                        </p>
                    )}

                    {data?.has_problems ? (
                        <ButtonLink to="/cart" size="lg" className="mt-5 w-full">
                            Review cart
                        </ButtonLink>
                    ) : (
                        <Button
                            size="lg"
                            className="mt-5 w-full"
                            // Disabled while paying, but even a second click that gets through re-sends the same key.
                            disabled={blocked || checkout.isPending || quote.isFetching}
                            aria-busy={checkout.isPending}
                            onClick={() => data && pay(data)}
                        >
                            {checkout.isPending ? <LoaderCircle className="size-5 animate-spin" /> : <Lock className="size-5" />}
                            {data ? `Pay ${formatPrice(data.total_cents)} (simulated)` : 'Pay'}
                        </Button>
                    )}
                    <p className="mt-3 text-xs text-fg-secondary">Your demo keys appear right after payment and in your order history.</p>
                </aside>
            </div>
        </Container>
    );
}
