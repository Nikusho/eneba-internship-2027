import { CheckCircle2 } from 'lucide-react';
import { Link, Navigate, useParams } from 'react-router';
import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Notice } from '@/components/ui/Notice';
import { ProductCover } from '@/components/ui/ProductCover';
import { ApiError } from '@/lib/api';
import { useUser } from '@/lib/auth';
import { useOrder } from '@/lib/cart';
import { productUrl } from '@/lib/catalog';
import { formatPrice } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { KeyRow } from '@/pages/orders/OrderPages';

/**
 * /checkout/complete/:reference: step 3, "Get your product" (docs/CHECKOUT.md § Layout). Shows the
 * paid order with each product's artwork and the delivered keys. Owner only: the API returns 404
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
    const keyCount = data.items.reduce((n, item) => n + (item.keys?.length ?? 0), 0);

    return (
        <Container className="py-8 md:py-12">
            <div role="status" className="flex items-start gap-3 border-l-4 border-highlight bg-surface-card p-5">
                <CheckCircle2 aria-hidden="true" className="size-7 shrink-0 text-highlight" />
                <div>
                    <h1 className="text-title font-bold">Payment successful</h1>
                    <p className="mt-1 text-sm text-fg-secondary">
                        Your {keyCount === 1 ? 'key is' : `${keyCount} keys are`} ready below. You can find {keyCount === 1 ? 'it' : 'them'} again any time in your order history.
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
                {data.items.map((item, i) => (
                    <li key={i} className="bg-surface-card p-4 md:p-5">
                        <div className="flex gap-4">
                            <div className="w-16 shrink-0 md:w-20">
                                <ProductCover src={item.cover_image_url} slug={item.product_slug ?? item.product_title} title={item.product_title} size="thumb" />
                            </div>
                            <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-4 gap-y-1">
                                <div className="min-w-0">
                                    <h2 className="text-base font-extrabold">{item.product_slug ? <Link to={productUrl(item.product_slug)} className="hover:underline">{item.product_title}</Link> : item.product_title}</h2>
                                    {(item.platform || item.region) && (
                                        <p className="text-xs font-extrabold text-region uppercase">{[item.platform, item.region].filter(Boolean).join(' · ')}</p>
                                    )}
                                    <p className="mt-0.5 text-xs text-fg-secondary">
                                        Sold by {item.seller_name} · {item.quantity} × {formatPrice(item.unit_price_cents)}
                                    </p>
                                </div>
                                <p className="font-extrabold">{formatPrice(item.line_total_cents)}</p>
                            </div>
                        </div>
                        {item.keys && item.keys.length > 0 && (
                            <div className="mt-4">
                                <h3 className="text-xs font-extrabold tracking-wide text-fg-secondary uppercase">Your digital key{item.keys.length > 1 ? 's' : ''}</h3>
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
            <div className="mt-6 flex flex-wrap gap-3">
                <ButtonLink to="/store">Continue shopping</ButtonLink>
                <ButtonLink to="/orders" variant="outline">
                    Your orders
                </ButtonLink>
            </div>
        </Container>
    );
}
