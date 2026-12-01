import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { BROWSE_LINKS } from '@/components/layout/navigation';
import { useDocumentTitle } from '@/lib/hooks';

/** Temporary landing page. The homepage blocks (banners, best sellers, deals) are a later milestone. */
export function HomePage() {
    useDocumentTitle('');

    return (
        <Container className="py-12 lg:py-16">
            <h1 className="max-w-2xl text-display font-bold lg:text-[40px] lg:leading-[48px]">Game keys from verified sellers, for less</h1>
            <p className="mt-4 max-w-xl text-base text-fg-secondary">
                Compare offers from several sellers and get your key instantly. Use the search above, or start browsing.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
                <ButtonLink to={BROWSE_LINKS[0]!.to} size="lg">
                    Browse all games
                </ButtonLink>
                <ButtonLink to={BROWSE_LINKS[1]!.to} size="lg" variant="outline">
                    Best sellers
                </ButtonLink>
            </div>
        </Container>
    );
}
