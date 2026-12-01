/**
 * Placeholders for navigation links that come from the API. They take the same space as the
 * real links, so nothing below them moves when the data arrives (no layout shift).
 * `failed` keeps the space but drops the pulsing.
 */
const WIDTHS = ['w-14', 'w-24', 'w-32', 'w-12', 'w-28', 'w-16', 'w-20', 'w-24', 'w-14', 'w-28', 'w-20', 'w-16'];

export function LinkSkeletons({ count, className = '', failed = false }: { count: number; className?: string; failed?: boolean }) {
    return (
        <>
            {Array.from({ length: count }, (_, i) => (
                <li key={i} aria-hidden="true" className={`flex items-center ${className}`}>
                    <span className={`block h-3.5 ${WIDTHS[i % WIDTHS.length]} bg-surface-row ${failed ? '' : 'animate-pulse'}`} />
                </li>
            ))}
        </>
    );
}
