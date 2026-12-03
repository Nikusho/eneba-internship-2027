import { CheckCircle2 } from 'lucide-react';
import { Navigate, useParams } from 'react-router';
import { PurchasedItem } from '@/components/orders/PurchasedItem';
import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Notice } from '@/components/ui/Notice';
import { ApiError } from '@/lib/api';
import { useUser } from '@/lib/auth';
import { useOrder } from '@/lib/cart';
import { formatPrice } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';

/**
 * /checkout/complete/:reference: step 3, "Get your product" (docs/CHECKOUT.md § Layout). Shows the
 * paid order with each product's artwork; keys stay hidden until "Display key". Owner only: the API returns 404
 * for anyone else's reference, exactly like /orders/:reference.
 */
export function CheckoutCompletePage() {
    const { reference = '' } = useParams();
    useDocumentTitle('Order confirmed');
    const user = useUser();
    const order = useOrder(reference);

    if (user.data === null) return <Navigate to={`/login?redirect=${encodeURIComponent(`/orders/${reference}`)}`} replace />;
    if (order.isPending) {
        return (
            <Container className="py-8 md:py-12">
                <div aria-busy="true" aria-label="Loading order" className="h-80 animate-pulse bg-surface-card" />
            </Container>
        );
    }
    if (order.isError) {
        const notFound = order.error instanceof ApiError && order.error.status === 404;
        return (
            <Container className="py-8 md:py-12">
                <Notice role="alert" title={notFound ? 'Order not found' : 'This order couldn’t be loaded'} action={<ButtonLink to="/orders">Your orders</ButtonLink>} />
            </Container>
        );
    }

    const data = order.data.data;
    const keyCount = data.items.reduce((n, item) => n + item.key_count, 0);

    return (
        <Container className="py-8 md:py-12">
            <div role="status" className="flex items-start gap-3 border-l-4 border-highlight bg-surface-card p-5">
                <CheckCircle2 aria-hidden="true" className="size-7 shrink-0 text-highlight" />
                <div>
                    <h1 className="text-title font-bold">Payment successful</h1>
                    <p className="mt-1 text-sm text-fg-secondary">
                        Your {keyCount === 1 ? 'key is' : `${keyCount} keys are`} ready. Select Display {keyCount === 1 ? 'key' : 'keys'} below; you can display {keyCount === 1 ? 'it' : 'them'} again any time from your order history.
                    </p>
                </div>
            </div>

            <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-1 text-sm text-fg-secondary">
                <div className="flex gap-1.5">
                    <dt>Order</dt>
                    <dd className="font-semibold text-fg">{data.reference}</dd>
                </div>
                <div className="flex gap-1.5">
                    <dt>Total paid</dt>
                    <dd className="font-extrabold text-fg">{formatPrice(data.total_cents)}</dd>
                </div>
            </dl>

            <ul className="mt-6 space-y-3" aria-label="Purchased products">
                {data.items.map((item) => (
                    <PurchasedItem key={item.line} reference={data.reference} item={item} />
                ))}
            </ul>
            <div className="mt-6 flex flex-wrap gap-3">
                <ButtonLink to="/store">Continue shopping</ButtonLink>
                <ButtonLink to="/orders" variant="outline">
                    Your orders
                </ButtonLink>
            </div>
        </Container>
    );
}
