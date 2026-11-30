import { Link } from 'react-router';

export function NotFoundPage() {
    return (
        <main className="mx-auto max-w-2xl px-4 py-12 font-sans">
            <h1 className="text-2xl font-semibold">Page not found</h1>
            <Link to="/" className="mt-4 inline-block underline">
                Back to the homepage
            </Link>
        </main>
    );
}
