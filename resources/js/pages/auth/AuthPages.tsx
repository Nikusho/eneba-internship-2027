import { LoaderCircle } from 'lucide-react';
import { type FormEvent, type ReactNode, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { TextField } from '@/components/ui/TextField';
import { ApiError } from '@/lib/api';
import { safeRedirect, useLogin, useRegister, useUser } from '@/lib/auth';
import { useDocumentTitle } from '@/lib/hooks';

/** /login */
export function LoginPage() {
    useDocumentTitle('Log in');
    const [params] = useSearchParams();
    const redirect = safeRedirect(params.get('redirect'));
    const navigate = useNavigate();
    const user = useUser();
    const login = useLogin();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');

    if (user.data) return <Navigate to={redirect} replace />;

    function submit(event: FormEvent) {
        event.preventDefault();
        login.mutate({ email, password }, { onSuccess: () => navigate(redirect, { replace: true }) });
    }

    const errors = fieldErrors(login.error);

    return (
        <AuthCard
            title="Log in"
            footer={
                <>
                    New here?{' '}
                    <Link to={withRedirect('/register', params.get('redirect'), params.get('reason'))} className="font-extrabold text-accent hover:underline">
                        Create an account
                    </Link>
                </>
            }
        >
            <form onSubmit={submit} noValidate className="space-y-5">
                <ReasonNote reason={params.get('reason')} />
                <FormAlert error={login.error} />
                <TextField label="Email" type="email" name="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
                <TextField label="Password" type="password" name="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} />
                <SubmitButton pending={login.isPending}>Log in</SubmitButton>
            </form>
        </AuthCard>
    );
}

/** /register */
export function RegisterPage() {
    useDocumentTitle('Create an account');
    const [params] = useSearchParams();
    const redirect = safeRedirect(params.get('redirect'));
    const navigate = useNavigate();
    const user = useUser();
    const register = useRegister();
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');

    if (user.data) return <Navigate to={redirect} replace />;

    function submit(event: FormEvent) {
        event.preventDefault();
        register.mutate({ name, email, password }, { onSuccess: () => navigate(redirect, { replace: true }) });
    }

    const errors = fieldErrors(register.error);

    return (
        <AuthCard
            title="Create an account"
            footer={
                <>
                    Already have an account?{' '}
                    <Link to={withRedirect('/login', params.get('redirect'), params.get('reason'))} className="font-extrabold text-accent hover:underline">
                        Log in
                    </Link>
                </>
            }
        >
            <form onSubmit={submit} noValidate className="space-y-5">
                <ReasonNote reason={params.get('reason')} />
                <FormAlert error={register.error} />
                <TextField label="Name" name="name" autoComplete="name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} error={errors.name} />
                <TextField label="Email" type="email" name="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
                <TextField
                    label="Password"
                    type="password"
                    name="password"
                    autoComplete="new-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    hint="At least 8 characters, with letters and numbers."
                    error={errors.password}
                />
                <SubmitButton pending={register.isPending}>Create account</SubmitButton>
            </form>
        </AuthCard>
    );
}

function AuthCard({ title, footer, children }: { title: string; footer: ReactNode; children: ReactNode }) {
    return (
        <Container className="py-8 md:py-14">
            <div className="mx-auto max-w-[440px] bg-surface-card p-6 md:p-8">
                <h1 className="text-title font-bold">{title}</h1>
                <div className="mt-6">{children}</div>
                <p className="mt-6 border-t border-surface-row pt-5 text-sm text-fg-secondary">{footer}</p>
            </div>
        </Container>
    );
}

function SubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
    return (
        <Button type="submit" size="lg" className="w-full" disabled={pending} aria-busy={pending}>
            {pending && <LoaderCircle className="size-5 animate-spin" />}
            {children}
        </Button>
    );
}

/** Errors that don't belong to one field (rate limit, expired session, network). */
function FormAlert({ error }: { error: Error | null }) {
    if (!error) return null;
    if (error instanceof ApiError && error.status === 422) return null; // shown next to the fields

    const message =
        error instanceof ApiError && error.status === 429
            ? 'Too many attempts. Please wait a minute and try again.'
            : error instanceof ApiError && error.status === 419
              ? 'Your session expired. Please try again.'
              : 'Something went wrong. Check your connection and try again.';

    return (
        <p role="alert" className="border-l-4 border-accent bg-surface-row px-4 py-3 text-sm font-semibold">
            {message}
        </p>
    );
}

/** First message per field from a 422 response. */
function fieldErrors(error: Error | null): Record<string, string> {
    if (!(error instanceof ApiError) || error.status !== 422) return {};
    return Object.fromEntries(Object.entries(error.fieldErrors).map(([field, messages]) => [field, messages[0] ?? '']));
}

function withRedirect(path: string, redirect: string | null, reason: string | null = null): string {
    const query = new URLSearchParams();
    if (reason === 'wishlist') query.set('reason', reason);
    if (redirect) query.set('redirect', safeRedirect(redirect));
    return query.size ? `${path}?${query}` : path;
}

/** Why a guest was sent here (only known reasons are shown). */
function ReasonNote({ reason }: { reason: string | null }) {
    if (reason !== 'wishlist') return null;
    return (
        <p role="status" className="border-l-4 border-highlight bg-surface-row px-4 py-3 text-sm font-semibold">
            Log in or create an account to save games to your wishlist.
        </p>
    );
}
