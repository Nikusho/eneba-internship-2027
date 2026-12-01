import { Component, type ReactNode } from 'react';
import { Container } from '@/components/ui/Container';

/**
 * Shows a friendly message instead of a blank page if a page crashes while rendering.
 * Resets when the user navigates (the `resetKey` changes with the URL).
 */
export class ErrorBoundary extends Component<{ resetKey: string; children: ReactNode }, { failed: boolean }> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    componentDidUpdate(previous: { resetKey: string }) {
        if (previous.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false });
    }

    render() {
        if (!this.state.failed) return this.props.children;

        return (
            <Container className="py-12">
                <div role="alert" className="bg-surface-card p-6">
                    <h1 className="text-title font-bold">Something went wrong</h1>
                    <p className="mt-2 text-sm text-fg-secondary">This page couldn’t be shown. Nothing was charged. Reload the page to try again.</p>
                    <button type="button" onClick={() => window.location.reload()} className="mt-5 h-11 bg-accent px-4 text-button font-extrabold text-on-accent">
                        Reload page
                    </button>
                </div>
            </Container>
        );
    }
}
