import { Route, Routes } from 'react-router';
import { AppShell } from '@/components/layout/AppShell';
import { HomePage } from '@/pages/HomePage';
import { NotFoundPage, ProductPlaceholderPage, StorePlaceholderPage } from '@/pages/PlaceholderPages';

export function App() {
    return (
        <Routes>
            <Route element={<AppShell />}>
                <Route index element={<HomePage />} />
                <Route path="store" element={<StorePlaceholderPage />} />
                <Route path="product/:slug" element={<ProductPlaceholderPage />} />
                <Route path="*" element={<NotFoundPage />} />
            </Route>
        </Routes>
    );
}
