import { KeyRound, LoaderCircle, Lock, Minus, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Notice } from '@/components/ui/Notice';
import { ProductCover } from '@/components/ui/ProductCover';
import { ApiError } from '@/lib/api';
import { useUser } from '@/lib/auth';
import { type CartItem, type CheckoutSource, MAX_QUANTITY, type Quote, cart, checkoutKey, purchaseSignature, useCart, useCartStatus, useCheckout, useQuote } from '@/lib/cart';
import { productUrl } from '@/lib/catalog';
import { formatPrice } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';

/** `?buy=<offer id>&qty=<1–10>` from the URL: an express checkout, or null (invalid ids are null). */
function readBuyNow(search: URLSearchParams): { offerId: number | null; quantity: number } | null {
    const buy = search.get('buy');
    if (buy === null) return null;
    const qty = Number(search.get('qty') ?? '1');
    return {
        offerId: /^\d{1,9}$/.test(buy) && Number(buy) > 0 ? Number(buy) : null,
        quantity: Number.isInteger(qty) && qty >= 1 && qty <= MAX_QUANTITY ? qty : 1,
    };
}

/**
 * /checkout (signed in): step 2 of Cart → Payment → Get your product, in the checkout layout. Review the
 * server-priced items and pay (simulated); success goes to /checkout/complete/:reference. See docs/CHECKOUT.md.
 * - From the cart: buys the whole cart, then empties it.
 * - Buy now (`?buy=<offer>&qty=<n>`): an express checkout of that one offer only. The cart isn't
 *   read, changed or emptied, even if it holds the same offer. Everything is in the URL, so a
 *   refresh shows the same purchase, and login returns here.
 * The buyer pays exactly the total shown: it's sent as expected_total_cents and the server refuses
 * (409) if its total differs. Every payment attempt carries an Idempotency-Key kept per purchase in
 * sessionStorage, so repeated clicks, retries and refreshes can never create a second order.
 */
export function CheckoutPage() {
    const [search, setSearch] = useSearchParams();
    const location = useLocation();
    const buyNow = readBuyNow(search);
    const express = buyNow !== null;
    useDocumentTitle(express ? 'Buy now' : 'Checkout');
    const user = useUser();
    const cartItems = useCart();
    const status = useCartStatus();
    const items: CartItem[] = useMemo(
        () => (buyNow ? (buyNow.offerId ? [{ offer_id: buyNow.offerId, quantity: buyNow.quantity }] : []) : cartItems),
        [buyNow?.offerId, buyNow?.quantity, express, cartItems],
    );
    const source: CheckoutSource = express ? 'buy_now' : 'cart';
    const quote = useQuote(items);
    const checkout = useCheckout();
    const navigate = useNavigate();
    const purchase = purchaseSignature(source, items);
    const [, setVersion] = useState(0); // re-read the key after rotate()
    const keys = checkoutKey(purchase);
    const [changed, setChanged] = useState<string | null>(null);

    if (user.isPending || (!express && user.data && !status.ready && !checkout.isSuccess)) {
        return (
            <Container className="py-12">
                <div className="h-64 animate-pulse bg-surface-card" />
            </Container>
        );
    }
    // Guests log in (or register) and come back to exactly this checkout, Buy now included.
    if (!user.data) return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname + location.search)}`} replace />;
    if (express && buyNow.offerId === null) {
        return (
            <Container className="py-8 md:py-12">
                <Notice role="alert" title="This Buy now link isn’t valid" action={<ButtonLink to="/store">Browse games</ButtonLink>}>
                    Open a product and choose Buy now on the offer you want.
                </Notice>
            </Container>
        );
    }
    if (!express && items.length === 0 && !checkout.isSuccess) return <Navigate to="/cart" replace />;

    function pay(current: Quote) {
        setChanged(null);
        checkout.mutate(
            { items, expectedTotalCents: current.total_cents, idempotencyKey: keys.key, source },
            {
                onSuccess: ({ data }) => {
                    keys.forget();
                    if (!express) cart.clear(); // Buy now leaves the cart as it is
                    navigate(`/checkout/complete/${data.reference}${express ? '?via=buy_now' : ''}`, { replace: true });
                },
                onError: (error) => {
                    if (error instanceof ApiError && error.status === 409) {
                        // Prices or stock changed: show the fresh quote; paying again is a new attempt.
                        const code = (error.body as { code?: string } | null)?.code;
                        setChanged(
                            code === 'price_changed'
                                ? `The price changed since you last saw it. The total above is up to date: check it, then pay again.`
                                : express
                                  ? 'This offer sold out or changed while you were checking out. Nothing was charged.'
                                  : 'Some items sold out or changed while you were checking out. Nothing was charged. Please review your cart.',
                        );
                        keys.rotate();
                        setVersion((v) => v + 1);
                        quote.refetch();
                    }
                },
            },
        );
    }

    const setQuantity = (quantity: number) => {
        const next = new URLSearchParams(search);
        if (quantity > 1) next.set('qty', String(quantity));
        else next.delete('qty');
        setSearch(next, { replace: true });
        setChanged(null);
    };

    const data = quote.data;
    const line = express ? data?.lines[0] : undefined;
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

    const keyCount = data ? data.lines.reduce((n, l) => n + l.quantity, 0) : 0;

    return (
        <Container className="py-6 md:py-10">
            <h1 className="text-[24px] leading-[30px] font-bold lg:text-display">{express ? 'Buy now' : 'Checkout'}</h1>
            {express && <p className="mt-2 text-sm text-fg-secondary">You’re buying only this offer. Your cart isn’t changed.</p>}

            {/* Phones: summary → payment method → total and Pay (DOM order). lg: payment method left, summary and Pay right. */}
            <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-x-8 lg:gap-y-0">
                <section aria-labelledby="review-heading" className="bg-surface-raised p-5 lg:col-start-2 lg:row-start-1">
                    <h2 id="review-heading" className="text-lg font-extrabold">
                        Order summary
                    </h2>
                    {quote.isPending ? (
                        <div className="mt-4 h-24 animate-pulse bg-surface-row" />
                    ) : quote.isError || !data ? (
                        <Notice role="alert" title="Your order couldn’t be checked" action={<Button onClick={() => quote.refetch()}>Try again</Button>} />
                    ) : (
                        <ul className="mt-4 divide-y divide-surface-page">
                            {data.lines.map((l) => (
                                <li key={l.offer_id} className="flex gap-3 py-3 first:pt-0">
                                    <div className="w-14 shrink-0">
                                        {l.product ? (
                                            <ProductCover src={l.product.cover_image_url} slug={l.product.slug} title={l.product.title} size="thumb" />
                                        ) : (
                                            <div className="aspect-[3/4] bg-surface-row" />
                                        )}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-start justify-between gap-3">
                                            <h3 className="text-sm font-extrabold">{l.product?.title ?? 'Unavailable product'}</h3>
                                            <span className="shrink-0 text-sm font-extrabold">{formatPrice(l.line_total_cents)}</span>
                                        </div>
                                        {l.product && (
                                            <p className="text-xs font-extrabold text-region uppercase">
                                                {l.product.platform.name} · {l.product.region.name}
                                            </p>
                                        )}
                                        {l.seller && <p className="mt-0.5 text-xs text-fg-secondary">Sold by {l.seller.name}</p>}
                                        <p className="mt-0.5 text-xs text-fg-secondary">
                                            Qty {l.quantity} × {l.unit_price_cents !== null ? formatPrice(l.unit_price_cents) : '—'}
                                        </p>
                                        {l.problem && (
                                            <p className="mt-1 text-xs font-semibold text-accent">
                                                {express
                                                    ? l.problem === 'quantity_reduced'
                                                        ? `Only ${l.stock} left: lower the quantity to continue.`
                                                        : 'This offer is no longer available.'
                                                    : 'Changed since you added it. Review in your cart.'}
                                            </p>
                                        )}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                    {express && line && line.problem !== 'unavailable' && line.problem !== 'out_of_stock' && (
                        <div className="mt-3 flex items-center gap-3 border-t border-surface-page pt-3" role="group" aria-label="Quantity">
                            <span className="text-sm text-fg-secondary">Quantity</span>
                            <StepButton label="Decrease quantity" disabled={buyNow.quantity <= 1 || checkout.isPending} onClick={() => setQuantity(buyNow.quantity - 1)}>
                                <Minus className="size-4" />
                            </StepButton>
                            <span className="w-8 text-center text-base font-extrabold" aria-live="polite">
                                {buyNow.quantity}
                            </span>
                            <StepButton
                                label="Increase quantity"
                                disabled={buyNow.quantity >= Math.min(MAX_QUANTITY, line.stock) || checkout.isPending}
                                onClick={() => setQuantity(buyNow.quantity + 1)}
                            >
                                <Plus className="size-4" />
                            </StepButton>
                        </div>
                    )}
                </section>

                <section aria-labelledby="method-heading" className="lg:col-start-1 lg:row-span-2 lg:row-start-1">
                    <h2 id="method-heading" className="text-lg font-extrabold">
                        Payment method
                    </h2>
                    <fieldset className="mt-4">
                        <legend className="sr-only">Choose how to pay</legend>
                        <label className="flex cursor-pointer items-start gap-3 border-2 border-accent bg-surface-card p-4">
                            <input type="radio" name="payment-method" value="simulated" checked readOnly className="mt-1 size-4 accent-accent" />
                            <span>
                                <span className="block text-sm font-extrabold">Simulated payment (demo)</span>
                                <span className="mt-1 block text-xs text-fg-secondary">No card details and no real money. The payment is approved instantly for this demo.</span>
                            </span>
                        </label>
                    </fieldset>
                    <p className="mt-4 flex items-start gap-2 text-xs text-fg-secondary">
                        <KeyRound aria-hidden="true" className="size-4 shrink-0 text-highlight" />
                        {keyCount === 1 ? 'Your digital key appears right after payment and stays in your order history.' : 'Your digital keys appear right after payment and stay in your order history.'}
                    </p>
                </section>

                <section aria-labelledby="pay-heading" className="bg-surface-raised p-5 lg:col-start-2 lg:row-start-2 lg:border-t lg:border-surface-page">
                    <h2 id="pay-heading" className="sr-only">
                        Payment
                    </h2>
                    <dl className="space-y-2 text-sm">
                        <div className="flex justify-between">
                            <dt className="text-fg-secondary">Keys</dt>
                            <dd className="font-semibold">{data ? keyCount : '—'}</dd>
                        </div>
                        <div className="flex items-baseline justify-between border-t border-surface-page pt-3">
                            <dt className="font-extrabold">Total</dt>
                            <dd className="text-price-lg font-extrabold">{data ? formatPrice(data.total_cents) : '—'}</dd>
                        </div>
                    </dl>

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

                    {express && line && (line.problem === 'unavailable' || line.problem === 'out_of_stock') ? (
                        <ButtonLink to={line.product ? productUrl(line.product.slug) : '/store'} size="lg" className="mt-5 w-full">
                            {line.product ? 'See other offers' : 'Browse games'}
                        </ButtonLink>
                    ) : !express && data?.has_problems ? (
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
                    <p className="mt-3 text-xs text-fg-secondary">Prices and stock are checked again on the server when you pay.</p>
                </section>
            </div>
        </Container>
    );
}

function StepButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
    return (
        <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="flex size-11 items-center justify-center border border-fg disabled:cursor-not-allowed disabled:opacity-40 md:size-9">
            {children}
        </button>
    );
}
