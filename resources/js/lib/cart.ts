import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { ApiError, apiGet, apiSend } from '@/lib/api';

/**
 * The cart (docs/CHECKOUT.md § "Where the cart lives"): only { offer_id, quantity }, never prices.
 * Prices and stock always come from the server (POST /api/cart/quote) and are re-checked at checkout.
 *
 * - Guests: a temporary cart in localStorage, kept in sync across tabs.
 * - Signed in: the account's cart on the server (GET/PUT/DELETE /api/cart). The browser keeps it in
 *   memory only, so nothing of an account is left in storage for the next person. Changes show at
 *   once and sync per offer, one request at a time with only the latest quantity (rapid clicks
 *   end in the same state as the server).
 * - Logging in hands the guest cart to that account (POST /api/cart/merge). Until the merge
 *   succeeds it is kept under a tag of that account only: it is retried for that account and
 *   dropped on logout or when someone else signs in, so it can never reach another account.
 * - Logging out first waits for pending changes (flushCart), then the cart and its counter clear.
 *
 * AccountCartSync (components/cart) switches between guest and account as the signed-in user changes.
 */
export type CartItem = { offer_id: number; quantity: number };

/**
 * A random UUID v4 for the checkout's Idempotency-Key. crypto.randomUUID() only exists on HTTPS
 * (secure contexts); getRandomValues() works everywhere, so it's the fallback.
 */
export function newIdempotencyKey(): string {
    if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6]! & 0x0f) | 0x40; // version 4
    bytes[8] = (bytes[8]! & 0x3f) | 0x80; // RFC 4122 variant
    const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const MAX_QUANTITY = 10; // same limits as the API
export const MAX_LINES = 20;

const GUEST_KEY = 'marketplace-cart-v1';
const HANDOVER_KEY = 'marketplace-cart-handover-v1'; // { owner: tag, items }: a guest cart waiting for one account
const FULL_MESSAGE = `Your cart is full (${MAX_LINES} items). Remove one to add another.`;

export type CartNotice =
    | { kind: 'merge'; notAdded: number; reduced: number; unavailable: number }
    | { kind: 'error'; message: string };

type Mode = 'checking' | 'guest' | 'account';
type Handover = { owner?: string; items?: unknown } | null;

let mode: Mode = 'checking';
let owner: string | null = null; // tag of the signed-in account
let loaded = false; // the current cart is known
let items: CartItem[] = [];
let notice: CartNotice | null = null;
let generation = 0; // bumped on every switch: older requests stop touching the screen
const pending = new Map<number, number>(); // offer → wanted quantity (0 = remove), not yet confirmed
const syncs = new Map<number, Promise<void>>();
let handover: Promise<void> | null = null;

let snapshot: { mode: Mode; loaded: boolean; items: CartItem[]; notice: CartNotice | null } = { mode, loaded, items, notice };
const listeners = new Set<() => void>();
function emit() {
    snapshot = { mode, loaded, items, notice };
    listeners.forEach((notify) => notify());
}
function subscribe(notify: () => void) {
    listeners.add(notify);
    return () => listeners.delete(notify);
}

// ---- storage ------------------------------------------------------------------------------------

function clean(value: unknown): CartItem[] {
    if (!Array.isArray(value)) return [];
    return value
        .filter((i): i is CartItem => Number.isInteger(i?.offer_id) && Number.isInteger(i?.quantity) && i.quantity > 0)
        .map((i) => ({ offer_id: i.offer_id, quantity: Math.min(i.quantity, MAX_QUANTITY) }))
        .slice(0, MAX_LINES);
}

function readJson(key: string): unknown {
    try {
        return JSON.parse(localStorage.getItem(key) ?? 'null');
    } catch {
        return null; // storage blocked or corrupted
    }
}

function writeJson(key: string, value: unknown) {
    try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // storage unavailable (private mode…): the cart still works for this page view
    }
}

const readGuest = () => clean(readJson(GUEST_KEY));
const readHandover = () => readJson(HANDOVER_KEY) as Handover;

/** A short tag of the account (FNV-1a hash), so the handover never stores an email address. */
function tag(email: string): string {
    let h = 0x811c9dc5;
    for (const c of email.trim().toLowerCase()) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
    return h.toString(16);
}

// Another tab changed the guest cart.
window.addEventListener('storage', (event) => {
    if (event.key === GUEST_KEY && mode === 'guest') {
        items = readGuest();
        emit();
    }
});
// Back to this tab: pick up changes made in another tab or device (and retry a waiting handover).
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && mode === 'account' && loaded && pending.size === 0) void refresh(generation);
});

// ---- switching between guest and account --------------------------------------------------------

let onUnauthorized: () => void = () => {};
/** Called when the server says the session is gone (e.g. logged out in another tab). */
export function setCartUnauthorizedHandler(handler: () => void) {
    onUnauthorized = handler;
}

/** Signed out: the temporary guest cart. */
export function showGuestCart() {
    if (mode === 'guest') return;
    generation++;
    mode = 'guest';
    owner = null;
    loaded = true;
    pending.clear();
    syncs.clear();
    handover = null;
    items = readGuest();
    emit();
}

/** Signed in as `email`: load the account's cart, handing over the guest cart first. */
export function showAccountCart(email: string) {
    const who = tag(email);
    if (mode === 'account' && owner === who) return;
    generation++;
    mode = 'account';
    owner = who;
    loaded = false;
    pending.clear();
    syncs.clear();
    handover = null;
    items = [];
    notice = null;
    emit();

    // The guest cart now belongs to this account only, and leaves guest storage.
    const guest = readGuest();
    const waiting = readHandover();
    const previous = waiting?.owner === who ? clean(waiting.items) : [];
    if (waiting && waiting.owner !== who) writeJson(HANDOVER_KEY, null); // someone else's: never merge it here
    if (guest.length) {
        writeJson(HANDOVER_KEY, { owner: who, items: combine(previous, guest) });
        writeJson(GUEST_KEY, null);
    }
    void load(generation);
}

/** Logged out: forget the account's cart on screen, including a guest cart still waiting to be merged. */
export function resetCart() {
    writeJson(HANDOVER_KEY, null);
    writeJson(GUEST_KEY, null);
    notice = null;
    mode = 'checking';
    showGuestCart();
}

/** Wait (up to `ms`) until pending changes and a handover have reached the server. */
export async function flushCart(ms = 8000) {
    const work = Promise.allSettled([...syncs.values(), ...(handover ? [handover] : [])]);
    await Promise.race([work, new Promise((resolve) => setTimeout(resolve, ms))]);
}

function combine(a: CartItem[], b: CartItem[]): CartItem[] {
    const byOffer = new Map(a.map((i) => [i.offer_id, i.quantity]));
    for (const i of b) byOffer.set(i.offer_id, Math.max(byOffer.get(i.offer_id) ?? 0, i.quantity));
    return [...byOffer].map(([offer_id, quantity]) => ({ offer_id, quantity })).slice(0, MAX_LINES);
}

async function load(gen: number) {
    if (!(await mergeWaiting(gen)) && gen === generation) await refresh(gen);
}

/** Merge a guest cart waiting for this account, if any. True when the merge answered (cart loaded). */
async function mergeWaiting(gen: number): Promise<boolean> {
    const waiting = readHandover();
    const guestItems = waiting?.owner === owner ? clean(waiting?.items) : [];
    if (!guestItems.length || handover) return false;
    let merged = false;
    handover = (async () => {
        try {
            const { data } = await apiSend<{ data: { items: CartItem[]; not_added: number[]; reduced: number[]; unavailable: number[] } }>(
                'POST',
                '/cart/merge',
                { items: guestItems },
            );
            if (gen !== generation) return; // signed out meanwhile: it's on the server, not on this screen
            writeJson(HANDOVER_KEY, null);
            items = withPending(data.items);
            loaded = true;
            merged = true;
            if (data.not_added.length || data.reduced.length || data.unavailable.length) {
                notice = { kind: 'merge', notAdded: data.not_added.length, reduced: data.reduced.length, unavailable: data.unavailable.length };
            }
            emit();
        } catch (e) {
            // Stays under this account's tag and is retried for this account only (tab focus, next visit).
            if (e instanceof ApiError && e.status === 401) onUnauthorized();
            else if (e instanceof ApiError && e.status === 422) writeJson(HANDOVER_KEY, null); // malformed: nothing worth keeping
        } finally {
            if (gen === generation) handover = null;
        }
    })();
    await handover;
    return merged;
}

async function refresh(gen: number) {
    try {
        const { data } = await apiGet<{ data: { items: CartItem[] } }>('/cart');
        if (gen !== generation) return;
        items = withPending(data.items);
        loaded = true;
        emit();
        await mergeWaiting(gen); // a handover that failed earlier: try again now the server answers
    } catch (e) {
        if (gen !== generation) return;
        if (e instanceof ApiError && e.status === 401) return onUnauthorized();
        loaded = true;
        notice = { kind: 'error', message: 'Your cart couldn’t be loaded. Check your connection and reload the page.' };
        emit();
    }
}

/** Server items with not-yet-confirmed changes applied on top. */
function withPending(server: CartItem[]): CartItem[] {
    const result = server
        .filter((i) => (pending.get(i.offer_id) ?? i.quantity) > 0)
        .map((i) => ({ ...i, quantity: pending.get(i.offer_id) ?? i.quantity }));
    for (const [offer_id, quantity] of pending) {
        if (quantity > 0 && !result.some((i) => i.offer_id === offer_id)) result.push({ offer_id, quantity });
    }
    return result;
}

// ---- changes ------------------------------------------------------------------------------------

function set(offerId: number, quantity: number) {
    items =
        quantity > 0
            ? items.some((i) => i.offer_id === offerId)
                ? items.map((i) => (i.offer_id === offerId ? { ...i, quantity } : i))
                : [...items, { offer_id: offerId, quantity }]
            : items.filter((i) => i.offer_id !== offerId);

    if (mode === 'account') {
        pending.set(offerId, quantity);
        if (!syncs.has(offerId)) {
            const gen = generation;
            syncs.set(
                offerId,
                sync(offerId, gen).finally(() => {
                    if (gen === generation) syncs.delete(offerId);
                }),
            );
        }
    } else {
        writeJson(GUEST_KEY, items);
    }
    emit();
}

async function sync(offerId: number, gen: number) {
    let sent: number | undefined;
    try {
        while (gen === generation && pending.has(offerId) && pending.get(offerId) !== sent) {
            const quantity = pending.get(offerId)!;
            if (quantity > 0) await apiSend<void>('PUT', `/cart/items/${offerId}`, { quantity });
            else await apiSend<void>('DELETE', `/cart/items/${offerId}`);
            sent = quantity;
        }
        if (gen === generation && pending.get(offerId) === sent) pending.delete(offerId);
    } catch (e) {
        if (gen !== generation) return;
        pending.delete(offerId);
        if (e instanceof ApiError && e.status === 401) return onUnauthorized();
        notice = {
            kind: 'error',
            message:
                e instanceof ApiError && e.status === 422
                    ? FULL_MESSAGE
                    : e instanceof ApiError && e.status === 404
                      ? 'That offer is no longer available.'
                      : 'Your cart couldn’t be updated. Check your connection and try again.',
        };
        await refresh(gen); // back to the server's state
    }
}

export const cart = {
    /** Adds keys of an offer. Returns false (and changes nothing) when the cart already has MAX_LINES lines. */
    add(offerId: number, quantity = 1): boolean {
        const existing = items.find((i) => i.offer_id === offerId);
        if (!existing && items.length >= MAX_LINES) {
            notice = { kind: 'error', message: FULL_MESSAGE };
            emit();
            return false;
        }
        set(offerId, Math.min((existing?.quantity ?? 0) + quantity, MAX_QUANTITY));
        return true;
    },
    setQuantity(offerId: number, quantity: number) {
        if (!items.some((i) => i.offer_id === offerId)) return;
        set(offerId, Math.max(1, Math.min(quantity, MAX_QUANTITY)));
    },
    remove(offerId: number) {
        set(offerId, 0);
    },
    /** After a successful checkout. Signed in: the server already removed the purchased lines. */
    clear() {
        if (mode === 'account') {
            void refresh(generation);
        } else {
            items = [];
            writeJson(GUEST_KEY, null);
            emit();
        }
    },
    dismissNotice() {
        notice = null;
        emit();
    },
};

export function useCart(): CartItem[] {
    return useSyncExternalStore(subscribe, () => snapshot).items;
}

/** Not ready until we know who is signed in and their cart has arrived (pages wait; counters stay hidden). */
export function useCartStatus(): { ready: boolean; account: boolean; notice: CartNotice | null } {
    const s = useSyncExternalStore(subscribe, () => snapshot);
    return { ready: s.mode !== 'checking' && s.loaded, account: s.mode === 'account', notice: s.notice };
}

/** Total number of keys in the cart (header badge); 0 while loading. */
export function useCartCount(): number {
    const s = useSyncExternalStore(subscribe, () => snapshot);
    return s.mode === 'checking' || !s.loaded ? 0 : s.items.reduce((sum, item) => sum + item.quantity, 0);
}

// ---- server-side quote, checkout and orders (docs/CHECKOUT.md) --------------------------------

export type QuoteLine = {
    offer_id: number;
    requested_quantity: number;
    quantity: number;
    stock: number;
    unit_price_cents: number | null;
    line_total_cents: number;
    problem: null | 'unavailable' | 'out_of_stock' | 'quantity_reduced';
    product: {
        slug: string;
        title: string;
        platform: { name: string; slug: string };
        region: { name: string; code: string };
        cover_image_url: string | null;
    } | null;
    seller: { name: string; rating: number; is_verified: boolean } | null;
};

export type Quote = { lines: QuoteLine[]; total_cents: number; currency: string; has_problems: boolean };

/** Current prices and stock for the cart. Re-fetched whenever the cart changes. */
export function useQuote(items: CartItem[]) {
    return useQuery({
        queryKey: ['cart-quote', items],
        queryFn: async () => (await apiSend<{ data: Quote }>('POST', '/cart/quote', { items })).data,
        enabled: items.length > 0,
        placeholderData: keepPreviousData,
        staleTime: 0,
    });
}

export type OrderItem = {
    line: number; // 1-based; used to display this line's keys
    product_title: string;
    product_slug: string | null;
    cover_image_url: string | null; // display only, from the current product
    platform: { name: string; slug: string } | null;
    region: string | null;
    seller_name: string;
    unit_price_cents: number;
    quantity: number;
    line_total_cents: number;
    key_count: number; // codes are never in order responses: see useRevealKeys
    first_revealed_at: string | null;
    activation: { where: string; steps: string[] } | null;
};

export type Order = {
    reference: string;
    status: string;
    currency: string;
    total_cents: number;
    paid_at: string | null;
    payment_reference: string;
    items: OrderItem[];
};

export type CheckoutSource = 'cart' | 'buy_now';

/** Buy now: an express checkout of one offer; the cart is left untouched (docs/CHECKOUT.md § Buy now). */
export function buyNowUrl(offerId: number, quantity = 1): string {
    return `/checkout?buy=${offerId}${quantity > 1 ? `&qty=${quantity}` : ''}`;
}

/**
 * The Idempotency-Key for one checkout attempt, kept in sessionStorage per purchase (what is being
 * bought), so a refresh, a double click or a retry re-sends the SAME key and the server returns
 * the order it already created instead of charging twice. A new key is made only for a new
 * attempt (`rotate`, after the server refused one) and dropped after success (`forget`).
 */
const KEY_PREFIX = 'checkout-key:';
const memoryKeys = new Map<string, string>(); // when sessionStorage is unavailable

export function checkoutKey(purchase: string): { key: string; rotate: () => string; forget: () => void } {
    const name = KEY_PREFIX + purchase;
    const read = () => {
        try {
            return sessionStorage.getItem(name);
        } catch {
            return memoryKeys.get(name) ?? null;
        }
    };
    const write = (value: string | null) => {
        try {
            if (value === null) sessionStorage.removeItem(name);
            else sessionStorage.setItem(name, value);
        } catch {
            if (value === null) memoryKeys.delete(name);
            else memoryKeys.set(name, value);
        }
    };
    let key = read();
    if (!key) {
        key = newIdempotencyKey();
        write(key);
    }
    return {
        key,
        rotate: () => {
            const fresh = newIdempotencyKey();
            write(fresh);
            return fresh;
        },
        forget: () => write(null),
    };
}

/** Drop every stored checkout key (on logout): the next person on this browser starts clean. */
export function forgetCheckoutKeys() {
    memoryKeys.clear();
    try {
        for (const name of Object.keys(sessionStorage)) if (name.startsWith(KEY_PREFIX)) sessionStorage.removeItem(name);
    } catch {
        // sessionStorage unavailable: only the in-memory keys existed.
    }
}

/** What a checkout buys, as a stable string (items sorted), for checkoutKey(). */
export function purchaseSignature(source: CheckoutSource, items: CartItem[]): string {
    return `${source}:${[...items].sort((a, b) => a.offer_id - b.offer_id).map((i) => `${i.offer_id}x${i.quantity}`).join(',')}`;
}

/**
 * POST /api/checkout. `idempotencyKey` comes from checkoutKey(): the same purchase always sends
 * the same key, so repeated attempts return the same order instead of creating another.
 */
export function useCheckout() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ items, expectedTotalCents, idempotencyKey, source = 'cart' }: { items: CartItem[]; expectedTotalCents: number; idempotencyKey: string; source?: CheckoutSource }) =>
            apiSend<{ data: Order }>('POST', '/checkout', { items, expected_total_cents: expectedTotalCents, source }, { 'Idempotency-Key': idempotencyKey }),
        onSuccess: ({ data }) => {
            queryClient.setQueryData(['order', data.reference], { data });
            queryClient.invalidateQueries({ queryKey: ['orders'] });
        },
    });
}

export function useOrders(page: number) {
    return useQuery({
        queryKey: ['orders', page],
        queryFn: ({ signal }) => apiGet<{ data: Order[]; meta: { current_page: number; last_page: number; total: number } }>(`/orders?page=${page}`, signal),
        placeholderData: keepPreviousData,
    });
}

/**
 * Display key (docs/CHECKOUT.md § Key reveal): POST /api/orders/{reference}/items/{line}/keys returns the
 * codes of one order line to its signed-in owner. The result lives only in this component's state: no
 * query cache, no storage. The server sends Cache-Control: no-store.
 */
export function useRevealKeys(reference: string, line: number) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: () => apiSend<{ data: { line: number; keys: string[]; first_revealed_at: string | null } }>('POST', `/orders/${encodeURIComponent(reference)}/items/${line}/keys`),
        gcTime: 0, // don't keep the response in the mutation cache after the component unmounts
        onSuccess: ({ data }) => {
            // Only the first-reveal time goes into the cached order, never a code.
            queryClient.setQueryData<{ data: Order }>(['order', reference], (old) =>
                old ? { data: { ...old.data, items: old.data.items.map((i) => (i.line === line ? { ...i, first_revealed_at: data.first_revealed_at } : i)) } } : old,
            );
        },
    });
}

export function useOrder(reference: string) {
    return useQuery({
        queryKey: ['order', reference],
        queryFn: ({ signal }) => apiGet<{ data: Order }>(`/orders/${encodeURIComponent(reference)}`, signal),
        retry: false,
    });
}
