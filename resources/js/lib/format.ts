const euro = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });
const count = new Intl.NumberFormat('en-IE');
const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** 4649 → "€46.49". The API always sends integer cents. */
export function formatPrice(cents: number): string {
    return euro.format(cents / 100);
}

/** 18240 → "18,240" */
export function formatCount(value: number): string {
    return count.format(value);
}

/** "2022-02-25" → "25 February 2022" */
export function formatDate(isoDate: string): string {
    return date.format(new Date(`${isoDate}T00:00:00Z`));
}
