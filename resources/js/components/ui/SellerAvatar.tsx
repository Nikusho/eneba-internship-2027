/**
 * A seller's initial-letter avatar (docs/DESIGN.md §7: no seller logos). The background colour is
 * picked from the slug, so each seller keeps the same colour everywhere.
 */
const BACKGROUNDS = ['bg-surface-raised', 'bg-region', 'bg-danger', 'bg-highlight', 'bg-accent'];
const FOREGROUNDS = ['text-fg', 'text-on-accent', 'text-fg', 'text-on-accent', 'text-on-accent'];

function hash(text: string): number {
    let h = 0;
    for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
    return h;
}

export function SellerAvatar({ name, slug, size = 'md' }: { name: string; slug: string; size?: 'md' | 'lg' }) {
    const i = hash(slug) % BACKGROUNDS.length;
    return (
        <span
            aria-hidden="true"
            className={`flex shrink-0 items-center justify-center font-extrabold ${BACKGROUNDS[i]} ${FOREGROUNDS[i]} ${size === 'lg' ? 'size-14 text-[24px] md:size-16 md:text-[28px]' : 'size-10 text-base'}`}
        >
            {name[0]}
        </span>
    );
}
