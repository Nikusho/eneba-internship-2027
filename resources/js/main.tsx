// Metropolis (public domain, docs/DESIGN.md §3): only the Latin subset and the weights we use.
import '@fontsource/metropolis/latin-400.css';
import '@fontsource/metropolis/latin-600.css';
import '@fontsource/metropolis/latin-700.css';
import '@fontsource/metropolis/latin-800.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router';
import { App } from '@/App';

const queryClient = new QueryClient({
    defaultOptions: {
        queries: { retry: 1, refetchOnWindowFocus: false },
    },
});

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

createRoot(root).render(
    <StrictMode>
        <QueryClientProvider client={queryClient}>
            <BrowserRouter>
                <App />
            </BrowserRouter>
        </QueryClientProvider>
    </StrictMode>,
);
