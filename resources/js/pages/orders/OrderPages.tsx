import { Check, CheckCircle2, Copy } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Notice } from '@/components/ui/Notice';
import { ApiError } from '@/lib/api';
import { useUser } from '@/lib/auth';
import { useOrder, useOrders } from '@/lib/cart';
import { productUrl } from '@/lib/catalog';
import { formatPrice } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';

const dateTime = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

/** /orders/:reference: order confirmation and detail, with the delivered keys (owner only). */
export function OrderPage() {
    const { reference = '' } = useParams();
    const [params] = useSearchParams();
    const isNew = params.get('new') === '1';
    useDocumentTitle(isNew ? 'Order confirmed' : 'Order');
    const user = useUser();
    const order = useOrder(reference);

    if (user.data === null) return <Navigate to={`/login?redirect=${encodeURIComponent(`/orders/${reference}`)}`} replace />;
    if (order.isPending) return <Container className="py-12"><div aria-busy="true" aria-label="Loading order" className="h-80 animate-pulse bg-surface-card" /></Container>;
    if (order.isError) {
        const notFound = order.error instanceof ApiError && order.error.status === 404;
        return (
            <Container className="py-10">
                <Notice role="alert" title={notFound ? 'Order not found' : 'This order couldn’t be loaded'} action={<ButtonLink to="/orders">Your orders</ButtonLink>} />
            </Container>
        );
    }

    const data = order.data.data;

    return (
        <Container className="py-8 md:py-12">
            {isNew && (
                <div role="status" className="mb-6 flex items-start gap-3 border-l-4 border-highlight bg-surface-card p-5">
                    <CheckCircle2 className="size-7 shrink-0 text-highlight" />
                    <div>
                        <h1 className="text-title font-bold">Payment successful</h1>
                        <p className="mt-1 text-sm text-fg-secondary">Your demo keys are below. You can find them again any time in your order history.</p>
                    </div>
                </div>
            )}
            {!isNew && <h1 className="text-[24px] leading-[30px] font-bold lg:text-display">Order details</h1>}

            <section aria-label="Order summary" className="mt-2 flex flex-wrap gap-x-8 gap-y-1 text-sm text-fg-secondary">
                <p>
                    Order <span className="font-semibold text-fg">{data.reference}</span>
                </p>
                {data.paid_at && <p>Paid {dateTime.format(new Date(data.paid_at))}</p>}
                <p>
                    Total <span className="font-extrabold text-fg">{formatPrice(data.total_cents)}</span>
                </p>
            </section>

            <ul className="mt-6 space-y-3">
                {data.items.map((item, i) => (
                    <li key={i} className="bg-surface-card p-5">
                        <div className="flex flex-wrap justify-between gap-2">
                            <div>
                                <h2 className="text-base font-extrabold">{item.product_slug ? <Link to={productUrl(item.product_slug)} className="hover:underline">{item.product_title}</Link> : item.product_title}</h2>
                                <p className="text-xs text-fg-secondary">
                                    Sold by {item.seller_name} · {item.quantity} × {formatPrice(item.unit_price_cents)}
                                </p>
                            </div>
                            <p className="font-extrabold">{formatPrice(item.line_total_cents)}</p>
                        </div>
                        {item.keys && (
                            <div className="mt-4">
                                <h3 className="text-xs font-extrabold tracking-wide text-fg-secondary uppercase">Your key{item.keys.length > 1 ? 's' : ''}</h3>
                                <ul className="mt-2 space-y-2">
                                    {item.keys.map((code) => (
                                        <KeyRow key={code} code={code} />
                                    ))}
                                </ul>
                            </div>
                        )}
                    </li>
                ))}
            </ul>
            <p className="mt-4 text-xs text-fg-secondary">These are demo keys for an internship project. They can’t be redeemed on any platform.</p>
            <ButtonLink to="/orders" variant="outline" className="mt-6">
                All orders
            </ButtonLink>
        </Container>
    );
}

export function KeyRow({ code }: { code: string }) {
    const [copied, setCopied] = useState(false);

    async function copy() {
        try {
            await navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            // Clipboard blocked: the code is selectable text, so it can still be copied by hand.
        }
    }

    return (
        <li className="flex items-center gap-3 bg-surface-row px-4 py-2">
            <code className="flex-1 font-mono text-base font-semibold tracking-wider break-all select-all">{code}</code>
            <button type="button" onClick={copy} className="flex min-h-11 items-center gap-1.5 text-sm font-extrabold text-accent" aria-label={`Copy key ${code}`}>
                {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                {copied ? 'Copied' : 'Copy'}
            </button>
            <span className="sr-only" role="status">
                {copied ? 'Key copied.' : ''}
            </span>
        </li>
    );
}

/** /orders: order history, newest first. Keys are on each order's page. */
export function OrdersPage() {
    useDocumentTitle('Your orders');
    const user = useUser();
    const [params, setParams] = useSearchParams();
    const page = Math.max(1, Number(params.get('page')) || 1);
    const orders = useOrders(page);

    if (user.data === null) return <Navigate to="/login?redirect=%2Forders" replace />;

    return (
        <Container className="py-8 md:py-12">
            <h1 className="text-[24px] leading-[30px] font-bold lg:text-display">Your orders</h1>
            <div className="mt-6">
                {orders.isPending ? (
                    <div aria-busy="true" aria-label="Loading orders" className="space-y-2">
                        {[0, 1, 2].map((i) => <div key={i} className="h-20 animate-pulse bg-surface-card" />)}
                    </div>
                ) : orders.isError ? (
                    <Notice role="alert" title="Your orders couldn’t be loaded" action={<Button onClick={() => orders.refetch()}>Try again</Button>} />
                ) : orders.data.data.length === 0 ? (
                    <Notice role="status" title="No orders yet" action={<ButtonLink to="/store">Browse games</ButtonLink>}>
                        When you buy a game, its keys will be kept here.
                    </Notice>
                ) : (
                    <>
                        <ul className="space-y-2">
                            {orders.data.data.map((order) => (
                                <li key={order.reference}>
                                    <Link to={`/orders/${order.reference}`} className="flex flex-wrap items-center justify-between gap-3 bg-surface-card p-4 hover:bg-surface-row md:px-5">
                                        <span className="min-w-0">
                                            <span className="block truncate text-sm font-extrabold">{order.items.map((i) => i.product_title).join(', ')}</span>
                                            <span className="block text-xs text-fg-secondary">
                                                {order.paid_at && dateTime.format(new Date(order.paid_at))} · {order.items.reduce((n, i) => n + i.quantity, 0)} key(s) · {order.reference}
                                            </span>
                                        </span>
                                        <span className="font-extrabold">{formatPrice(order.total_cents)}</span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                        {orders.data.meta.last_page > 1 && (
                            <div className="mt-6 flex items-center justify-center gap-3">
                                <Button variant="outline" disabled={page <= 1} onClick={() => setParams({ page: String(page - 1) })}>Newer</Button>
                                <span className="text-sm text-fg-secondary">Page {page} of {orders.data.meta.last_page}</span>
                                <Button variant="outline" disabled={page >= orders.data.meta.last_page} onClick={() => setParams({ page: String(page + 1) })}>Older</Button>
                            </div>
                        )}
                    </>
                )}
            </div>
        </Container>
    );
}
