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
