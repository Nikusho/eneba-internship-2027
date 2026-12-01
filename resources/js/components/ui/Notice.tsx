import type { ReactNode } from 'react';

/** Empty and error states: what happened, why, and what to do next. */
export function Notice({ title, children, action, role }: { title: string; children?: ReactNode; action?: ReactNode; role?: 'alert' | 'status' }) {
    return (
        <div role={role} className="flex flex-col items-start gap-3 bg-surface-card px-6 py-10 md:items-center md:text-center">
            <h2 className="text-lg font-extrabold">{title}</h2>
            {children && <p className="max-w-md text-sm text-fg-secondary">{children}</p>}
            {action && <div className="mt-2">{action}</div>}
        </div>
    );
}
