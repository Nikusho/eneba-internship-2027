import { useEffect, useState } from 'react';

/** The value, but only after it has stopped changing for `delay` ms (used to debounce search). */
export function useDebouncedValue<T>(value: T, delay: number): T {
    const [debounced, setDebounced] = useState(value);

    useEffect(() => {
        const timer = setTimeout(() => setDebounced(value), delay);
        return () => clearTimeout(timer);
    }, [value, delay]);

    return debounced;
}

/** Sets the browser tab title for the current page. */
export function useDocumentTitle(title: string): void {
    useEffect(() => {
        document.title = title ? `${title} · Nevio` : 'Nevio – Digital Games Marketplace';
    }, [title]);
}
