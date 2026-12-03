import { CheckCircle2 } from 'lucide-react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router';
import { PurchasedItem } from '@/components/orders/PurchasedItem';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Notice } from '@/components/ui/Notice';
import { ProductCover } from '@/components/ui/ProductCover';
import { ApiError } from '@/lib/api';
import { useUser } from '@/lib/auth';
import { useOrder, useOrders } from '@/lib/cart';
import { formatPrice } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';

const dateTime = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

/** /orders/:reference: order detail (owner only). Keys are hidden until "Display key" (docs/CHECKOUT.md § Key reveal). */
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
                        <p className="mt-1 text-sm text-fg-secondary">Display your keys below. You can find them again any time in your order history.</p>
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

            <ul className="mt-6 space-y-3" aria-label="Purchased products">
                {data.items.map((item) => (
                    <PurchasedItem key={item.line} reference={data.reference} item={item} />
                ))}
            </ul>
            <ButtonLink to="/orders" variant="outline" className="mt-6">
                All orders
            </ButtonLink>
        </Container>
    );
}

/** /orders: order history, newest first, with artwork. Keys are displayed on each order's page. */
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
                                    <Link to={`/orders/${order.reference}`} className="flex items-center gap-3 bg-surface-card p-4 hover:bg-surface-row md:px-5">
                                        <span className="flex shrink-0 -space-x-4" aria-hidden="true">
                                            {order.items.slice(0, 3).map((item) => (
                                                <span key={item.line} className="w-10 ring-2 ring-surface-card">
                                                    <ProductCover src={item.cover_image_url} slug={item.product_slug ?? item.product_title} title={item.product_title} size="thumb" />
                                                </span>
                                            ))}
                                        </span>
                                        <span className="min-w-0 flex-1">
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
