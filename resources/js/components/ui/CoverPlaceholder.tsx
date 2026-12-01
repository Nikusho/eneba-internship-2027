/**
 * Our generated product cover, used while products have no authorised artwork
 * (docs/DESIGN.md §7): a gradient chosen deterministically from the slug, plus the title.
 * Decorative: the title is always shown as real text next to it.
 */

// Pairs drawn from the design tokens.
const GRADIENTS: [string, string][] = [
    ['#5825cc', '#1f0a4d'],
    ['#23c299', '#1f0a4d'],
    ['#eb002e', '#1f0a4d'],
    ['#fad318', '#5825cc'],
    ['#63e3c2', '#4618ac'],
    ['#4618ac', '#150734'],
];

function hash(text: string): number {
    let h = 0;
    for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
    return h;
}

function initials(title: string): string {
    const words = title.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter((w) => w && !/^(the|of|a)$/i.test(w));
    return words.slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}

export function CoverPlaceholder({ slug, title, size = 'card', className = '' }: { slug: string; title: string; size?: 'thumb' | 'card'; className?: string }) {
    const [from, to] = GRADIENTS[hash(slug) % GRADIENTS.length]!;

    return (
        <div
            aria-hidden="true"
            className={`relative flex aspect-[3/4] items-center justify-center overflow-hidden ${className}`}
            style={{ backgroundImage: `linear-gradient(150deg, ${from} 0%, ${to} 85%)` }}
        >
            {size === 'thumb' ? (
                <span className="text-xs font-extrabold text-fg drop-shadow">{initials(title)}</span>
            ) : (
                // Small on the 92px mobile covers, full size from md; long words wrap instead of being cut.
                <span className="line-clamp-4 px-2 text-center text-xs font-extrabold [overflow-wrap:anywhere] text-fg drop-shadow-[0_2px_6px_rgb(0_0_0/0.5)] md:px-4 md:text-lg">
                    {title}
                </span>
            )}
        </div>
    );
}
