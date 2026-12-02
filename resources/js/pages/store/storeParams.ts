import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { SORT_LABELS } from '@/lib/catalog';

/**
 * The store's state lives in the URL (shareable, reloadable, back/forward work). URL keys are the
 * same as the API's query parameters (docs/API.md), so one parsed object drives both. Parsing drops
 * invalid values, so a hand-edited URL can't trigger a 422 from the API.
 */
export type StoreParams = {
    q: string;
    platform: string[];
    region: string[];
    genre: string[];
    price_min: number | null; // cents
    price_max: number | null; // cents
    in_stock: boolean;
    discount_min: number | null; // at least N% off; one of DISCOUNT_OPTIONS
    sort: string | null; // null = API default (relevance with q, bestselling without)
    page: number;
};

export const PER_PAGE = 24; // divisible by the 3- and 4-column grids

/** The discount filter's options, exactly the values the API accepts (ProductCatalog::DISCOUNT_OPTIONS). */
export const DISCOUNT_OPTIONS = [1, 10, 25, 50] as const;

export function discountLabel(min: number): string {
    return min === 1 ? 'Any discount' : `${min}% or more`;
}

const SLUG = /^[a-z0-9-]{1,100}$/;

function cents(value: string | null): number | null {
    if (value === null || !/^\d{1,9}$/.test(value)) return null;
    return Number(value);
}

export function parseStoreParams(search: URLSearchParams): StoreParams {
    const list = (key: string) => [...new Set(search.getAll(`${key}[]`).filter((v) => SLUG.test(v)))].slice(0, 20);
    const sort = search.get('sort');
    let priceMin = cents(search.get('price_min'));
    let priceMax = cents(search.get('price_max'));
    if (priceMin !== null && priceMax !== null && priceMax < priceMin) [priceMin, priceMax] = [priceMax, priceMin];
    const page = Number(search.get('page'));
    const discount = Number(search.get('discount_min'));

    return {
        q: (search.get('q') ?? '').trim().slice(0, 100),
        platform: list('platform'),
        region: list('region'),
        genre: list('genre'),
        price_min: priceMin,
        price_max: priceMax,
        in_stock: search.get('in_stock') === '1',
        discount_min: (DISCOUNT_OPTIONS as readonly number[]).includes(discount) ? discount : null,
        sort: sort && sort in SORT_LABELS ? sort : null,
        page: Number.isInteger(page) && page > 1 ? page : 1,
    };
}

/** Clean URL search string, without defaults (page 1, no sort…). */
export function toSearchString(params: StoreParams): string {
    const search = new URLSearchParams();
    if (params.q) search.set('q', params.q);
    for (const key of ['platform', 'region', 'genre'] as const) params[key].forEach((v) => search.append(`${key}[]`, v));
    if (params.price_min !== null) search.set('price_min', String(params.price_min));
    if (params.price_max !== null) search.set('price_max', String(params.price_max));
    if (params.in_stock) search.set('in_stock', '1');
    if (params.discount_min !== null) search.set('discount_min', String(params.discount_min));
    if (params.sort) search.set('sort', params.sort);
    if (params.page > 1) search.set('page', String(params.page));
    return search.toString();
}

/** The active filters only (no sort or page), for the filter counts. */
export function toFacetQuery(params: StoreParams): string {
    return toSearchString({ ...params, sort: null, page: 1 });
}

export function toApiQuery(params: StoreParams): string {
    const search = new URLSearchParams(toSearchString(params));
    search.set('per_page', String(PER_PAGE));
    return search.toString();
}

/** Number of active filters (search text and sorting don't count). */
export function countFilters(params: StoreParams): number {
    return params.platform.length + params.region.length + params.genre.length + (params.price_min !== null || params.price_max !== null ? 1 : 0) + (params.in_stock ? 1 : 0) + (params.discount_min !== null ? 1 : 0);
}

/**
 * [params, update]. update() merges a patch into the URL; any change other than the page
 * resets to page 1, so the user never lands on an empty page past the new results.
 */
export function useStoreParams(): [StoreParams, (patch: Partial<StoreParams>) => void] {
    const [search, setSearch] = useSearchParams();
    const params = useMemo(() => parseStoreParams(search), [search]);

    const update = useCallback(
        (patch: Partial<StoreParams>) => {
            const next = { ...params, ...patch, page: patch.page ?? 1 };
            setSearch(new URLSearchParams(toSearchString(next)));
        },
        [params, setSearch],
    );

    return [params, update];
}
