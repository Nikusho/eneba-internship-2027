import { useQuery } from '@tanstack/react-query';
import { ApiError, apiGet } from '@/lib/api';

type Health = {
    status: 'ok' | 'degraded';
    app: string;
    environment: string;
    database: { ok: boolean; driver?: string; error?: string; extensions?: Record<string, string> };
};

/**
 * Temporary page for the scaffolding checkpoint: proves that React renders and
 * can reach the Laravel API on the same origin. Replaced by the homepage later.
 */
export function ScaffoldStatusPage() {
    const health = useQuery({
        queryKey: ['health'],
        // A 503 still carries a useful health report, so return its body instead of failing.
        queryFn: () =>
            apiGet<Health>('/health').catch((error: unknown) => {
                if (error instanceof ApiError && error.status === 503) return error.body as Health;
                throw error;
            }),
    });

    return (
        <main className="mx-auto max-w-2xl px-4 py-12 font-sans">
            <h1 className="text-2xl font-semibold">Scaffolding checkpoint</h1>
            <p className="mt-2 text-sm text-gray-600">Demo project for an internship assignment. Not affiliated with Eneba.</p>

            <ul className="mt-8 space-y-3">
                <StatusRow label="React + TypeScript" ok detail="Rendered by Vite" />
                <StatusRow
                    label="Laravel API (/api/health)"
                    ok={health.isSuccess}
                    pending={health.isPending}
                    detail={health.isError ? String(health.error) : health.data ? `${health.data.app} · ${health.data.environment}` : undefined}
                />
                <StatusRow
                    label="Database"
                    ok={health.data?.database.ok ?? false}
                    pending={health.isPending}
                    detail={
                        health.data?.database.ok
                            ? `pgsql · ${Object.entries(health.data.database.extensions ?? {}).map(([name, state]) => `${name}: ${state}`).join(', ')}`
                            : health.data?.database.error
                    }
                />
            </ul>
        </main>
    );
}

function StatusRow({ label, ok, pending = false, detail }: { label: string; ok: boolean; pending?: boolean; detail?: string }) {
    const icon = pending ? '…' : ok ? '✓' : '✗';
    const color = pending ? 'text-gray-500' : ok ? 'text-green-600' : 'text-red-600';

    return (
        <li className="flex gap-3 rounded-lg border border-gray-200 p-4">
            <span className={`font-bold ${color}`} aria-hidden>
                {icon}
            </span>
            <div>
                <p className="font-medium">{label}</p>
                {detail && <p className="text-sm text-gray-600">{detail}</p>}
            </div>
        </li>
    );
}
