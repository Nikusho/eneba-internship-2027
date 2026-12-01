import { Route, Routes } from 'react-router';
import { AppShell } from '@/components/layout/AppShell';
import { AccountPage } from '@/pages/auth/AccountPage';
import { LoginPage, RegisterPage } from '@/pages/auth/AuthPages';
import { HomePage } from '@/pages/HomePage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { ProductPage } from '@/pages/product/ProductPage';
import { StorePage } from '@/pages/store/StorePage';

export function App() {
    return (
        <Routes>
            <Route element={<AppShell />}>
                <Route index element={<HomePage />} />
                <Route path="store" element={<StorePage />} />
                <Route path="product/:slug" element={<ProductPage />} />
                <Route path="login" element={<LoginPage />} />
                <Route path="register" element={<RegisterPage />} />
                <Route path="account" element={<AccountPage />} />
                <Route path="*" element={<NotFoundPage />} />
            </Route>
        </Routes>
    );
}
