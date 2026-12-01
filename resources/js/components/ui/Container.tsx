import type { ReactNode } from 'react';

/**
 * Centred page width with 20px side padding (docs/DESIGN.md §3):
 * default 1200px of content, `wide` 1360px (product page).
 */
export function Container({ wide = false, className = '', children }: { wide?: boolean; className?: string; children: ReactNode }) {
    return <div className={`mx-auto w-full px-5 ${wide ? 'max-w-[1400px]' : 'max-w-[1240px]'} ${className}`}>{children}</div>;
}
