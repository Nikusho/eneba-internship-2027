import { storeUrl } from '@/lib/catalog';

/** Fixed store shortcuts. Platforms and genres come from the API (useCatalogFilters). */
export const BROWSE_LINKS = [
    { label: 'All games', to: storeUrl() },
    { label: 'Best sellers', to: storeUrl({ sort: 'bestselling' }) },
    { label: 'New releases', to: storeUrl({ sort: 'newest' }) },
    { label: 'Lowest prices', to: storeUrl({ sort: 'price_asc' }) },
];
