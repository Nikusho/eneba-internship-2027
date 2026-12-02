import { Check, ShoppingCart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { buttonClass } from '@/components/ui/Button';
import { cart } from '@/lib/cart';

/**
 * Adds one key of an offer to the cart ("Buy now" is a separate express checkout link: buyNowUrl).
 * Confirms briefly on the button and announces it to screen readers.
 */
export function AddToCartButton({
    offerId,
    label,
    variant = 'outline',
    size = 'md',
    iconOnly = false,
    alwaysLabel = false,
    textOnly = false,
    className = '',
}: {
    offerId: number;
    label: string; // accessible name, e.g. "Add Elden Ring from PixelVault to cart"
    textOnly?: boolean; // no icon, just "Add to cart" / "Added" (product card actions)
    alwaysLabel?: boolean; // use `label` even when text is shown (it must contain the visible text, e.g. "Add to cart: Elden Ring")
    variant?: 'primary' | 'outline';
    size?: 'md' | 'lg';
    iconOnly?: boolean;
    className?: string;
}) {
    const [added, setAdded] = useState(false);

    useEffect(() => {
        if (!added) return;
        const timer = setTimeout(() => setAdded(false), 2000);
        return () => clearTimeout(timer);
    }, [added]);

    function add() {
        // A full cart says why in the cart notice under the header; nothing is added.
        if (!cart.add(offerId)) return;
        setAdded(true);
    }

    return (
        <>
            <button type="button" onClick={add} aria-label={iconOnly || alwaysLabel ? label : undefined} className={buttonClass(variant, size, className)}>
                {textOnly ? null : added ? <Check className="size-5" strokeWidth={3} /> : <ShoppingCart className="size-5" />}
                {!iconOnly && (added ? 'Added' : 'Add to cart')}
            </button>
            <span className="sr-only" role="status" aria-live="polite">
                {added ? 'Added to cart.' : ''}
            </span>
        </>
    );
}
