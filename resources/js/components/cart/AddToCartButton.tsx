import { Check, ShoppingCart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { buttonClass } from '@/components/ui/Button';
import { cart } from '@/lib/cart';

/**
 * Adds one key of an offer to the browser cart. `buyNow` also goes to the cart.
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
    buyNow = false,
    className = '',
}: {
    offerId: number;
    label: string; // accessible name, e.g. "Add Elden Ring from PixelVault to cart"
    textOnly?: boolean; // no icon, just "Add to cart" / "Added" (product card actions)
    alwaysLabel?: boolean; // use `label` even when text is shown (it must contain the visible text, e.g. "Add to cart: Elden Ring")
    variant?: 'primary' | 'outline';
    size?: 'md' | 'lg';
    iconOnly?: boolean;
    buyNow?: boolean;
    className?: string;
}) {
    const navigate = useNavigate();
    const [added, setAdded] = useState(false);

    useEffect(() => {
        if (!added) return;
        const timer = setTimeout(() => setAdded(false), 2000);
        return () => clearTimeout(timer);
    }, [added]);

    function add() {
        // A full cart says why in the cart notice under the header; nothing is added.
        if (!cart.add(offerId)) return;
        if (buyNow) navigate('/cart');
        else setAdded(true);
    }

    return (
        <>
            <button type="button" onClick={add} aria-label={iconOnly || alwaysLabel ? label : undefined} className={buttonClass(variant, size, className)}>
                {textOnly ? null : added ? <Check className="size-5" strokeWidth={3} /> : iconOnly || !buyNow ? <ShoppingCart className="size-5" /> : null}
                {!iconOnly && (added ? 'Added' : buyNow ? 'Buy now' : 'Add to cart')}
            </button>
            <span className="sr-only" role="status" aria-live="polite">
                {added ? 'Added to cart.' : ''}
            </span>
        </>
    );
}
