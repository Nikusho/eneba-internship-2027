import { useId } from 'react';
import { Link } from 'react-router';

/**
 * Our own mark and wordmark (docs/DESIGN.md §7, decision 1): a gradient diamond
 * with the lowercase name and a small "demo" tag. Deliberately not Eneba's logo.
 */
export function Logo({ onClick }: { onClick?: () => void }) {
    // Unique per instance: the logo renders in both the mobile and desktop headers, and a duplicate
    // id would point the visible copy at the gradient inside the hidden one, which doesn't paint.
    const gradientId = `logo-gradient-${useId().replace(/:/g, '')}`;

    return (
        <Link to="/" onClick={onClick} className="flex min-w-0 items-center gap-1.5 sm:gap-2" aria-label="marketplace demo, home">
            <svg viewBox="0 0 32 32" className="size-6 shrink-0 sm:size-7 lg:size-9" aria-hidden="true">
                <defs>
                    <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0" stopColor="#fad318" />
                        <stop offset="1" stopColor="#63e3c2" />
                    </linearGradient>
                </defs>
                <rect x="6" y="6" width="20" height="20" rx="3" transform="rotate(45 16 16)" fill={`url(#${gradientId})`} />
                <path d="M11 20v-7.5l5 4.5 5-4.5V20" fill="none" stroke="#1f0a4d" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {/* Narrow phones: smaller, and below 360px the mark alone, so the five header icons keep 44px targets. */}
            <span className="text-[18px] leading-none font-extrabold tracking-tight max-[374px]:text-[16px] max-[359px]:hidden sm:text-[22px] lg:text-[28px]">marketplace</span>
            <span className="hidden shrink-0 border border-highlight px-1 py-px text-2xs font-extrabold tracking-wider text-highlight uppercase min-[440px]:inline-block">demo</span>
        </Link>
    );
}
