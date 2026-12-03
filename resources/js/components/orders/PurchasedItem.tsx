import { Check, Copy, Eye, LoaderCircle, TriangleAlert } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ProductCover } from '@/components/ui/ProductCover';
import { ApiError } from '@/lib/api';
import { type OrderItem, useRevealKeys } from '@/lib/cart';
import { productUrl } from '@/lib/catalog';
import { copyText } from '@/lib/clipboard';
import { formatPrice } from '@/lib/format';

const dateTime = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

/**
 * One purchased line, the same on the purchase confirmation and the order page (docs/CHECKOUT.md
 * § Key reveal): artwork, product, platform and region, seller, quantity and purchase price, the keys
 * (hidden until "Display key" is pressed) and how to activate them on that platform.
 */
export function PurchasedItem({ reference, item }: { reference: string; item: OrderItem }) {
    const plural = item.key_count > 1;

    return (
        <li className="bg-surface-card p-4 md:p-5">
            <div className="flex gap-4">
                <div className="w-16 shrink-0 md:w-20">
                    <ProductCover src={item.cover_image_url} slug={item.product_slug ?? item.product_title} title={item.product_title} size="thumb" />
                </div>
                <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-4 gap-y-1">
                    <div className="min-w-0">
                        <h2 className="text-base font-extrabold">
                            {item.product_slug ? (
                                <Link to={productUrl(item.product_slug)} className="hover:underline">
                                    {item.product_title}
                                </Link>
                            ) : (
                                item.product_title
                            )}
                        </h2>
                        {(item.platform || item.region) && (
                            <p className="text-xs font-extrabold text-region uppercase">{[item.platform?.name, item.region].filter(Boolean).join(' · ')}</p>
                        )}
                        <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 text-xs text-fg-secondary">
                            <dt>Seller</dt>
                            <dd className="font-semibold text-fg">{item.seller_name}</dd>
                            <dt>Quantity</dt>
                            <dd className="font-semibold text-fg">{item.quantity}</dd>
                            <dt>Price</dt>
                            <dd className="font-semibold text-fg">{formatPrice(item.unit_price_cents)} each</dd>
                        </dl>
                    </div>
                    <p className="font-extrabold" aria-label={`Line total ${formatPrice(item.line_total_cents)}`}>
                        {formatPrice(item.line_total_cents)}
                    </p>
                </div>
            </div>

            <KeyPanel reference={reference} item={item} plural={plural} />

            {item.activation && (
                <div className="mt-4 border-t border-surface-row pt-3">
                    <h3 className="text-xs font-extrabold tracking-wide text-fg-secondary uppercase">How to activate on {item.activation.where}</h3>
                    <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm marker:font-bold marker:text-highlight">
                        {item.activation.steps.map((step) => (
                            <li key={step}>{step}</li>
                        ))}
                    </ol>
                    <p className="mt-2 text-xs text-fg-secondary">Demo keys are fictional and can’t be redeemed on any platform.</p>
                </div>
            )}
        </li>
    );
}

/** Keys of one order line: masked until the owner presses "Display key"; then each code with Copy. */
function KeyPanel({ reference, item, plural }: { reference: string; item: OrderItem; plural: boolean }) {
    const reveal = useRevealKeys(reference, item.line);
    const listId = useId();
    const keys = reveal.data?.data.keys;
    const firstRevealed = reveal.data?.data.first_revealed_at ?? item.first_revealed_at;
    const error =
        reveal.error instanceof ApiError && reveal.error.status === 429
            ? 'Too many requests. Please wait a minute and try again.'
            : reveal.error instanceof ApiError && reveal.error.status === 401
              ? 'Your session has ended. Please log in again.'
              : reveal.error
                ? 'Your key couldn’t be displayed. Please try again.'
                : null;

    return (
        <div className="mt-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h3 className="text-xs font-extrabold tracking-wide text-fg-secondary uppercase">Your digital key{plural ? 's' : ''}</h3>
                {firstRevealed && <p className="text-xs text-fg-secondary">First displayed {dateTime.format(new Date(firstRevealed))}</p>}
            </div>
            <ul id={listId} className="mt-2 space-y-2" aria-live="polite">
                {keys
                    ? keys.map((code) => <KeyRow key={code} code={code} />)
                    : Array.from({ length: item.key_count }, (_, i) => (
                          <li key={i} className="flex min-h-11 items-center bg-surface-row px-4 py-2 font-mono text-base tracking-wider text-fg-secondary select-none" aria-label="Hidden key">
                              ••••-••••-••••-••••
                          </li>
                      ))}
            </ul>
            {!keys && (
                <button
                    type="button"
                    onClick={() => reveal.mutate()}
                    disabled={reveal.isPending}
                    aria-controls={listId}
                    className="mt-3 inline-flex min-h-11 items-center gap-2 bg-accent px-4 text-sm font-extrabold text-on-accent hover:brightness-95 disabled:opacity-60"
                >
                    {reveal.isPending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Eye aria-hidden="true" className="size-4" />}
                    {plural ? 'Display keys' : 'Display key'}
                </button>
            )}
            {error && (
                <p role="alert" className="mt-2 flex items-center gap-2 text-sm font-semibold text-accent">
                    <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
                    {error}
                </p>
            )}
        </div>
    );
}

/** One displayed key with a Copy button that always reports success or failure. */
function KeyRow({ code }: { code: string }) {
    const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
    const codeRef = useRef<HTMLElement>(null);
    const timer = useRef<number>(undefined);

    async function copy() {
        const ok = await copyText(code);
        setState(ok ? 'copied' : 'failed');
        if (!ok && codeRef.current) {
            // Select the key so it can be copied by hand.
            const range = document.createRange();
            range.selectNodeContents(codeRef.current);
            const selection = window.getSelection();
            selection?.removeAllRanges();
            selection?.addRange(range);
        }
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setState('idle'), ok ? 2000 : 6000);
    }

    return (
        <li className="bg-surface-row px-4 py-2">
            <div className="flex items-center gap-3">
                <code ref={codeRef} className="flex-1 font-mono text-base font-semibold tracking-wider break-all select-all">
                    {code}
                </code>
                <button type="button" onClick={copy} className="flex min-h-11 shrink-0 items-center gap-1.5 text-sm font-extrabold text-accent" aria-label={`Copy key ${code}`}>
                    {state === 'copied' ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
                    {state === 'copied' ? 'Copied' : 'Copy'}
                </button>
            </div>
            <p role="status" className={state === 'failed' ? 'mt-1 text-xs font-semibold text-accent' : 'sr-only'}>
                {state === 'copied' ? 'Key copied.' : state === 'failed' ? 'Couldn’t copy automatically. The key is selected: press Ctrl+C (⌘C on Mac).' : ''}
            </p>
        </li>
    );
}
