import { LogOut } from 'lucide-react';
import { Navigate, useNavigate } from 'react-router';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { useLogout, useUser } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';

/** /account: signed-in users only. */
export function AccountPage() {
    useDocumentTitle('My account');
    const user = useUser();
    const logout = useLogout();
    const navigate = useNavigate();

    if (user.isPending) {
        return (
            <Container className="py-8 md:py-12" >
                <div aria-busy="true" aria-label="Loading account" className="h-[220px] max-w-xl animate-pulse bg-surface-card" />
            </Container>
        );
    }
    // Signed out: go to login, unless this is our own logout (which navigates home instead).
    if (!user.data) return logout.isIdle ? <Navigate to="/login?redirect=%2Faccount" replace /> : null;

    return (
        <Container className="py-8 md:py-12">
            <h1 className="text-[24px] leading-[30px] font-bold lg:text-display">My account</h1>
            <section aria-labelledby="details-heading" className="mt-6 max-w-xl bg-surface-card p-6">
                <h2 id="details-heading" className="text-lg font-extrabold">
                    Account details
                </h2>
                <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
                    <dt className="text-fg-secondary">Name</dt>
                    <dd className="font-semibold break-words">{user.data.name}</dd>
                    <dt className="text-fg-secondary">Email</dt>
                    <dd className="font-semibold break-all">{user.data.email}</dd>
                    {user.data.member_since && (
                        <>
                            <dt className="text-fg-secondary">Member since</dt>
                            <dd className="font-semibold">{formatDate(user.data.member_since)}</dd>
                        </>
                    )}
                </dl>
                <div className="mt-6 flex flex-wrap gap-3">
                    <ButtonLink to="/orders" size="lg">
                        Your orders
                    </ButtonLink>
                    <Button
                        variant="outline"
                        size="lg"
                        disabled={logout.isPending}
                        onClick={() => logout.mutate(undefined, { onSuccess: () => navigate('/', { replace: true }) })}
                    >
                        <LogOut className="size-5" />
                        Log out
                    </Button>
                </div>
                {logout.isError && (
                    <p role="alert" className="mt-3 text-sm font-semibold text-accent">
                        You’re still signed in: logging out didn’t work. Check your connection and try again.
                    </p>
                )}
            </section>
        </Container>
    );
}
