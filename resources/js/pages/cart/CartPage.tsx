import { AlertTriangle, Minus, Plus, Trash2 } from 'lucide-react';
import { Link } from 'react-router';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { ProductCover } from '@/components/ui/ProductCover';
import { Notice } from '@/components/ui/Notice';
import { useUser } from '@/lib/auth';
import { MAX_QUANTITY, type QuoteLine, cart, useCart, useCartStatus, useQuote } from '@/lib/cart';
import { productUrl } from '@/lib/catalog';
import { formatPrice } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';

/** /cart: step 1 of Cart → Payment → Get your product (checkout layout). The browser cart, priced and checked by the server (POST /api/cart/quote). */
export function CartPage() {
    useDocumentTitle('Cart');
    const items = useCart();
    const quote = useQuote(items);
    const user = useUser();
    const status = useCartStatus();

    // Until we know whose cart this is (guest or account), show a placeholder, not "empty".
    if (!status.ready) {
        return (
            <Container className="py-6 md:py-10">
                <h1 className="text-[24px] leading-[30px] font-bold lg:text-display">Cart</h1>
                <div aria-busy="true" aria-label="Loading cart" className="mt-6 h-[132px] animate-pulse bg-surface-card" />
            </Container>
        );
    }

    if (items.length === 0) {
        return (
            <Container className="py-6 md:py-10">
                <h1 className="text-[24px] leading-[30px] font-bold lg:text-display">Cart</h1>
                <div className="mt-6">
                    <Notice role="status" title="Your cart is empty" action={<ButtonLink to="/store">Browse games</ButtonLink>}>
                        Find a game, compare sellers and add the offer you like.
                    </Notice>
                </div>
            </Container>
        );
    }

    const lines = quote.data?.lines ?? [];
    const purchasable = lines.filter((l) => l.quantity > 0);
    const problems = lines.filter((l) => l.problem !== null);

    return (
        <Container className="py-6 md:py-10">
            <h1 className="text-[24px] leading-[30px] font-bold lg:text-display">Cart</h1>

            <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_350px] lg:items-start">
                <section aria-label="Items in your cart" aria-busy={quote.isFetching}>
                    {quote.isPending ? (
                        <div aria-label="Loading cart" className="space-y-2">
                            {items.map((item) => (
                                <div key={item.offer_id} className="h-[132px] animate-pulse bg-surface-card" />
                            ))}
                        </div>
                    ) : quote.isError ? (
                        <Notice role="alert" title="Your cart couldn’t be checked" action={<Button onClick={() => quote.refetch()}>Try again</Button>}>
                            Prices and stock couldn’t be loaded. Check your connection and try again.
                        </Notice>
                    ) : (
                        <ul className="space-y-2">
                            {lines.map((line) => (
                                <CartLine key={line.offer_id} line={line} quantity={items.find((i) => i.offer_id === line.offer_id)?.quantity ?? line.requested_quantity} />
                            ))}
                        </ul>
                    )}
                </section>

                <aside aria-labelledby="summary-heading" className="bg-surface-raised p-5 lg:sticky lg:top-5">
                    <h2 id="summary-heading" className="text-lg font-extrabold">
                        Order summary
                    </h2>
                    <dl className="mt-4 space-y-2 text-sm">
                        <div className="flex justify-between">
                            <dt className="text-fg-secondary">Keys</dt>
                            <dd className="font-semibold">{purchasable.reduce((n, l) => n + l.quantity, 0)}</dd>
                        </div>
                        <div className="flex items-baseline justify-between border-t border-surface-page pt-3">
                            <dt className="font-extrabold">Total</dt>
                            <dd className="text-price font-extrabold">{quote.data ? formatPrice(quote.data.total_cents) : '—'}</dd>
                        </div>
                    </dl>

                    {problems.length > 0 && (
                        <p role="alert" className="mt-4 flex gap-2 text-sm font-semibold">
                            <AlertTriangle className="size-5 shrink-0 text-accent" />
                            Some items changed. Review the highlighted lines before checking out.
                        </p>
                    )}

                    {user.data ? (
                        <ButtonLink to="/checkout" size="lg" className={`mt-5 w-full ${purchasable.length === 0 || problems.length > 0 || quote.isFetching ? 'pointer-events-none opacity-50' : ''}`}>
                            Proceed to checkout
                        </ButtonLink>
                    ) : (
                        <ButtonLink to="/login?redirect=%2Fcheckout" size="lg" className="mt-5 w-full">
                            Log in to check out
                        </ButtonLink>
                    )}
                    <p className="mt-3 text-xs text-fg-secondary">Prices are checked again when you pay. Payment is simulated; no card is needed.</p>
                </aside>
            </div>
        </Container>
    );
}

const PROBLEM_TEXT: Record<NonNullable<QuoteLine['problem']>, string> = {
    unavailable: 'This offer is no longer available. Remove it to continue.',
    out_of_stock: 'This offer is out of stock. Remove it to continue.',
    quantity_reduced: 'Not enough keys in stock.',
};

/** `quantity` comes from the cart itself, so quick repeated clicks never act on a stale server answer. */
function CartLine({ line, quantity }: { line: QuoteLine; quantity: number }) {
    const max = Math.min(MAX_QUANTITY, line.stock);
    const title = line.product?.title ?? 'Unavailable product';

    return (
        <li className={`flex gap-4 bg-surface-card p-4 ${line.problem ? 'outline outline-1 -outline-offset-1 outline-accent' : ''}`}>
            {line.product ? (
                <Link to={productUrl(line.product.slug)} tabIndex={-1} aria-hidden="true" className="w-16 shrink-0 md:w-20">
                    <ProductCover src={line.product.cover_image_url} slug={line.product.slug} title={line.product.title} size="thumb" />
                </Link>
            ) : (
                <div className="aspect-[3/4] w-16 shrink-0 bg-surface-row md:w-20" />
            )}

            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                    <div className="min-w-0">
                        <h3 className="text-sm font-extrabold">{line.product ? <Link to={productUrl(line.product.slug)} className="hover:underline">{title}</Link> : title}</h3>
                        {line.product && (
                            <p className="text-xs font-extrabold text-region uppercase">
                                {line.product.platform.name} · {line.product.region.name}
                            </p>
                        )}
                        {line.seller && <p className="mt-0.5 text-xs text-fg-secondary">Sold by {line.seller.name}</p>}
                    </div>
                    <p className="text-lg font-extrabold">{formatPrice(line.line_total_cents)}</p>
                </div>

                {line.problem && (
                    <p className="mt-2 text-xs font-semibold text-accent">
                        {PROBLEM_TEXT[line.problem]}
                        {line.problem === 'quantity_reduced' && ` Only ${line.stock} available; you’ll get ${line.quantity}.`}
                    </p>
                )}

                <div className="mt-3 flex items-center justify-between gap-3">
                    {line.quantity > 0 ? (
                        <div className="flex items-center" role="group" aria-label={`Quantity of ${title}`}>
                            <StepButton label="Decrease quantity" disabled={quantity <= 1} onClick={() => cart.setQuantity(line.offer_id, quantity - 1)}>
                                <Minus className="size-4" />
                            </StepButton>
                            <span className="w-10 text-center text-base font-extrabold" aria-live="polite">
                                {quantity}
                            </span>
                            <StepButton label="Increase quantity" disabled={quantity >= max} onClick={() => cart.setQuantity(line.offer_id, quantity + 1)}>
                                <Plus className="size-4" />
                            </StepButton>
                            {line.unit_price_cents !== null && <span className="ml-3 text-xs text-fg-secondary">{formatPrice(line.unit_price_cents)} each</span>}
                        </div>
                    ) : (
                        <span />
                    )}
                    <button type="button" onClick={() => cart.remove(line.offer_id)} className="flex min-h-11 items-center gap-1.5 text-sm font-semibold text-fg-secondary hover:text-fg" aria-label={`Remove ${title} from cart`}>
                        <Trash2 className="size-4" />
                        <span className="hidden sm:inline">Remove</span>
                    </button>
                </div>
            </div>
        </li>
    );
}

function StepButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
    return (
        <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="flex size-11 items-center justify-center border border-fg disabled:cursor-not-allowed disabled:opacity-40 md:size-9">
            {children}
        </button>
    );
}
