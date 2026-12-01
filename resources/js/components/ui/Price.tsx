import { formatPrice } from '@/lib/format';

const sizes = {
    inline: 'text-sm font-extrabold',
    card: 'text-price font-extrabold',
    large: 'text-price-lg font-extrabold',
};

/**
 * A price from integer cents. Shows "Out of stock" instead of a price when there is none,
 * so a missing price can never render as €0.00 or €NaN.
 */
export function Price({ cents, size = 'inline', className = '' }: { cents: number | null; size?: keyof typeof sizes; className?: string }) {
    if (cents === null) {
        return <span className={`text-xs font-extrabold text-fg-muted ${className}`}>Out of stock</span>;
    }

    return <span className={`${sizes[size]} ${className}`}>{formatPrice(cents)}</span>;
}
