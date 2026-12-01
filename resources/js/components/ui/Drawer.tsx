import { X } from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

/**
 * Side panel built on the native <dialog> opened with showModal(): the browser traps focus,
 * closes it on Esc and returns focus to the opening button. Navigating closes it too.
 */
export function Drawer({
    open,
    onClose,
    title,
    side = 'left',
    footer,
    children,
}: {
    open: boolean;
    onClose: () => void;
    title: string;
    side?: 'left' | 'right';
    footer?: ReactNode;
    children: ReactNode;
}) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const location = useLocation();

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (open && !dialog.open) dialog.showModal();
        if (!open && dialog.open) dialog.close();
    }, [open]);

    // onClose is deliberately not a dependency: only a route change should trigger this.
    useEffect(() => {
        onClose();
    }, [location.pathname]);

    return (
        <dialog
            ref={dialogRef}
            onClose={onClose}
            onClick={(event) => event.target === dialogRef.current && onClose()} // click on the backdrop
            aria-label={title}
            className={`fixed top-0 m-0 h-dvh max-h-none w-[min(360px,88vw)] max-w-none flex-col bg-surface-page text-fg backdrop:bg-surface-footer/70 open:flex ${side === 'right' ? 'right-0 left-auto' : 'left-0'}`}
        >
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-surface-nav px-5">
                <h2 className="text-base font-extrabold">{title}</h2>
                <button type="button" onClick={onClose} className="-mr-2 flex size-11 items-center justify-center" aria-label={`Close ${title.toLowerCase()}`}>
                    <X className="size-6" />
                </button>
            </div>
            <div className="flex-1 overflow-y-auto">{children}</div>
            {footer && <div className="shrink-0 border-t border-surface-nav p-4">{footer}</div>}
        </dialog>
    );
}
