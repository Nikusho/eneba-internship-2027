import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { useDocumentTitle } from '@/lib/hooks';

export function NotFoundPage() {
    useDocumentTitle('Page not found');

    return (
        <Container className="py-12">
            <h1 className="text-display font-bold">Page not found</h1>
            <p className="mt-3 max-w-xl text-base text-fg-secondary">This page doesn’t exist. Try the search above, or browse the store.</p>
            <ButtonLink to="/store" className="mt-6">
                Browse all games
            </ButtonLink>
        </Container>
    );
}
