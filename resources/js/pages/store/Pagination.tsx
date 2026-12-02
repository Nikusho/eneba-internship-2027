import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { type StoreParams, toSearchString } from './storeParams';

/** Page links (real links: they work when shared or opened in a new tab). */
export function Pagination({ params, lastPage }: { params: StoreParams; lastPage: number }) {
    if (lastPage <= 1) return null;

    const current = params.page;
    const { pathname } = useLocation(); // the store or a seller profile
    const href = (page: number) => `${pathname}?${toSearchString({ ...params, page })}`;
    const pages = pageNumbers(current, lastPage);
    const box = 'flex size-11 items-center justify-center text-sm font-extrabold';

    return (
        <nav aria-label="Pagination" className="mt-8 flex justify-center">
            <ul className="flex items-center gap-1">
                <li>
                    {current > 1 ? (
                        <Link to={href(current - 1)} className={`${box} hover:text-accent`} aria-label="Previous page">
                            <ChevronLeft className="size-5" />
                        </Link>
                    ) : (
                        <span className={`${box} text-fg-muted`} aria-hidden="true">
                            <ChevronLeft className="size-5" />
                        </span>
                    )}
                </li>
                {pages.map((page, i) =>
                    page === null ? (
                        <li key={`gap-${i}`} className={`${box} text-fg-muted`} aria-hidden="true">
                            …
                        </li>
                    ) : (
                        <li key={page}>
                            <Link
                                to={href(page)}
                                aria-label={`Page ${page}`}
                                aria-current={page === current ? 'page' : undefined}
                                className={`${box} ${page === current ? 'bg-accent text-on-accent' : 'hover:text-accent'}`}
                            >
                                {page}
                            </Link>
                        </li>
                    ),
                )}
                <li>
                    {current < lastPage ? (
                        <Link to={href(current + 1)} className={`${box} hover:text-accent`} aria-label="Next page">
                            <ChevronRight className="size-5" />
                        </Link>
                    ) : (
                        <span className={`${box} text-fg-muted`} aria-hidden="true">
                            <ChevronRight className="size-5" />
                        </span>
                    )}
                </li>
            </ul>
        </nav>
    );
}

/** e.g. current 6 of 12 → [1, null, 5, 6, 7, null, 12] */
function pageNumbers(current: number, last: number): (number | null)[] {
    const wanted = new Set([1, last, current - 1, current, current + 1].filter((p) => p >= 1 && p <= last));
    const sorted = [...wanted].sort((a, b) => a - b);
    const result: (number | null)[] = [];
    sorted.forEach((page, i) => {
        if (i > 0 && page - sorted[i - 1]! > 1) result.push(null);
        result.push(page);
    });
    return result;
}
