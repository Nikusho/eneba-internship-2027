import { useState } from 'react';
import { CoverPlaceholder } from '@/components/ui/CoverPlaceholder';

/**
 * A product cover: the artwork from `cover_image_url` (docs/ARTWORK.md), or our generated
 * placeholder when there is none or the image fails to load.
 *
 * The 3:4 frame and the img's width/height are fixed, so nothing shifts while the image loads.
 * Lazy by default; pass `priority` for the one cover that is above the fold (product page).
 * Decorative (`alt=""`): the title is always shown as text next to it.
 */
export function ProductCover({
    src,
    slug,
    title,
    size = 'card',
    priority = false,
    className = '',
}: {
    src: string | null;
    slug: string;
    title: string;
    size?: 'thumb' | 'card';
    priority?: boolean;
    className?: string;
}) {
    // Remember which URL failed, so a new URL (e.g. after the list re-renders) is tried again.
    const [failedSrc, setFailedSrc] = useState<string | null>(null);

    if (!src || failedSrc === src) {
        return <CoverPlaceholder slug={slug} title={title} size={size} className={className} />;
    }

    return (
        <div className={`relative aspect-[3/4] overflow-hidden bg-surface-row ${className}`}>
            <img
                src={src}
                alt=""
                width={450}
                height={600}
                loading={priority ? 'eager' : 'lazy'}
                fetchPriority={priority ? 'high' : 'auto'}
                decoding="async"
                onError={() => setFailedSrc(src)}
                className="absolute inset-0 h-full w-full object-cover"
            />
        </div>
    );
}
