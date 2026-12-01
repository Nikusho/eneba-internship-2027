/** Error shape returned by the API: { message, code, errors? } (see docs/API.md). */
export class ApiError extends Error {
    constructor(
        public readonly status: number,
        message: string,
        public readonly body: unknown,
    ) {
        super(message);
        this.name = 'ApiError';
    }

    /** Field errors from a 422 response, e.g. { email: ['…'] }. */
    get fieldErrors(): Record<string, string[]> {
        const body = this.body as { errors?: Record<string, string[]> } | null;
        return body?.errors ?? {};
    }
}

/**
 * Minimal JSON fetch wrapper for the same-origin Laravel API.
 * Cookies are sent automatically because the SPA and API share one origin.
 * Pass TanStack Query's `signal` so superseded requests are cancelled.
 */
export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
    const response = await fetch(`/api${path}`, {
        headers: { Accept: 'application/json' },
        credentials: 'same-origin',
        signal,
    });

    return parse<T>(response);
}

/**
 * POST/PUT/DELETE with CSRF protection (docs/AUTH.md): Laravel sets a readable XSRF-TOKEN
 * cookie via /sanctum/csrf-cookie, and we send its value back in the X-XSRF-TOKEN header.
 * A cross-site page can't read our cookie, so it can't forge this header.
 * If the token has expired (419), it is refreshed and the request retried once.
 */
export async function apiSend<T>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
    if (!readXsrfToken()) await refreshCsrfCookie();

    const send = () =>
        fetch(`/api${path}`, {
            method,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'X-XSRF-TOKEN': readXsrfToken(),
                ...headers,
            },
            credentials: 'same-origin',
            body: body === undefined ? undefined : JSON.stringify(body),
        });

    let response = await send();
    if (response.status === 419) {
        await refreshCsrfCookie();
        response = await send();
    }

    return parse<T>(response);
}

async function refreshCsrfCookie(): Promise<void> {
    await fetch('/sanctum/csrf-cookie', { credentials: 'same-origin' });
}

function readXsrfToken(): string {
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]*)/);
    return match ? decodeURIComponent(match[1]!) : '';
}

async function parse<T>(response: Response): Promise<T> {
    if (response.status === 204) return undefined as T;

    const body: unknown = await response.json().catch(() => null);

    if (!response.ok) {
        const message =
            body && typeof body === 'object' && 'message' in body && typeof body.message === 'string'
                ? body.message
                : `Request failed with status ${response.status}`;
        throw new ApiError(response.status, message, body);
    }

    return body as T;
}
