import { useParams, useSearchParams } from 'react-router';
import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { useDocumentTitle } from '@/lib/hooks';

/*
 * Temporary pages so search and navigation already lead somewhere real.
 * The store and product pages are the next milestone (docs/PROGRESS.md).
 */

export function StorePlaceholderPage() {
    const [params] = useSearchParams();
    const q = params.get('q');
    useDocumentTitle(q ? `Results for “${q}”` : 'Store');

    return (
        <Placeholder title={q ? `Results for “${q}”` : 'Store'}>
            The store page with filters, sorting and full search results is the next milestone. The catalog API behind it is
            already working.
        </Placeholder>
    );
}

export function ProductPlaceholderPage() {
    const { slug = '' } = useParams();
    useDocumentTitle('Product');

    return (
        <Placeholder title="Product page">
            The product page for <span className="font-extrabold text-fg">{slug}</span> is the next milestone.
        </Placeholder>
    );
}

export function NotFoundPage() {
    useDocumentTitle('Page not found');

    return <Placeholder title="Page not found">This page doesn’t exist. Try the search above.</Placeholder>;
}

function Placeholder({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <Container className="py-12">
            <h1 className="text-display font-bold">{title}</h1>
            <p className="mt-3 max-w-xl text-base text-fg-secondary">{children}</p>
            <ButtonLink to="/" variant="outline" className="mt-6">
                Back to the homepage
            </ButtonLink>
        </Container>
    );
}
