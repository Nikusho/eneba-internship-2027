/**
 * Copy text to the clipboard, reliably (docs/CHECKOUT.md § Key reveal).
 *
 * Browsers only provide `navigator.clipboard` in a secure context (HTTPS or localhost). Local development
 * runs on plain HTTP (http://eneba-internship-2027.test), where it is undefined, which is why the old
 * Copy button silently did nothing. Order of attempts:
 *  1. the async Clipboard API, when available;
 *  2. a hidden, read-only textarea + document.execCommand('copy'), which works without a secure context
 *     as long as it runs during the click (user activation).
 * Returns whether the text was copied, so the caller can always show success or failure.
 * The text is never stored anywhere (no storage, no logging).
 */
export async function copyText(text: string): Promise<boolean> {
    if (window.isSecureContext && navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {
            // Permission denied or document not focused: try the fallback below.
        }
    }
    return legacyCopy(text);
}

function legacyCopy(text: string): boolean {
    const active = document.activeElement as HTMLElement | null;
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.setAttribute('aria-hidden', 'true');
    // Off-screen but selectable; font-size 16px stops iOS from zooming in.
    Object.assign(area.style, { position: 'fixed', top: '0', left: '-9999px', opacity: '0', fontSize: '16px' });
    document.body.appendChild(area);
    area.select();
    area.setSelectionRange(0, text.length);
    let copied = false;
    try {
        copied = document.execCommand('copy');
    } catch {
        copied = false;
    }
    area.remove();
    active?.focus({ preventScroll: true }); // keep keyboard focus on the button that was pressed
    return copied;
}
