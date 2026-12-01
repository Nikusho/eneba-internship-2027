import { UserRound } from 'lucide-react';
import { Link } from 'react-router';
import { useUser } from '@/lib/auth';

/**
 * Header account entry, like the reference's "👤 Log in | Register".
 * Signed in: icon + first name, linking to /account. While checking: a placeholder of the same
 * width, so the header doesn't shift.
 */
export function DesktopAccountLinks() {
    const user = useUser();

    if (user.isPending) return <span aria-hidden="true" className="h-6 w-[150px] animate-pulse bg-surface-row" />;

    if (user.data) {
        return (
            <Link to="/account" className="flex items-center gap-2 text-base font-semibold hover:text-accent">
                <UserRound className="size-6" strokeWidth={1.75} />
                <span className="max-w-[140px] truncate">{user.data.name.split(' ')[0]}</span>
                <span className="sr-only">, my account</span>
            </Link>
        );
    }

    return (
        <div className="flex items-center gap-2 text-base font-semibold">
            <UserRound className="size-6" strokeWidth={1.75} aria-hidden="true" />
            <Link to="/login" className="hover:text-accent">
                Log in
            </Link>
            <span aria-hidden="true">|</span>
            <Link to="/register" className="hover:text-accent">
                Register
            </Link>
        </div>
    );
}

/** Mobile header icon (44px): account page when signed in, login otherwise. */
export function MobileAccountButton() {
    const user = useUser();
    const signedIn = Boolean(user.data);

    return (
        <Link to={signedIn ? '/account' : '/login'} aria-label={signedIn ? 'My account' : 'Log in'} className="relative flex size-11 shrink-0 items-center justify-center">
            <UserRound className="size-7" strokeWidth={1.75} />
            {signedIn && <span aria-hidden="true" className="absolute top-2 right-2 size-2.5 rounded-full bg-highlight" />}
        </Link>
    );
}
