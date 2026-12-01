const euro = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });

/** 4649 → "€46.49". The API always sends integer cents. */
export function formatPrice(cents: number): string {
    return euro.format(cents / 100);
}
