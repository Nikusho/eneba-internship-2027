import { Route, Routes } from 'react-router';
import { CheckoutShell } from '@/components/checkout/CheckoutShell';
import { AppShell } from '@/components/layout/AppShell';
import { AccountPage } from '@/pages/auth/AccountPage';
import { LoginPage, RegisterPage } from '@/pages/auth/AuthPages';
import { CartPage } from '@/pages/cart/CartPage';
import { CheckoutCompletePage } from '@/pages/cart/CheckoutCompletePage';
import { CheckoutPage } from '@/pages/cart/CheckoutPage';
import { HomePage } from '@/pages/home/HomePage';
import { OrderPage, OrdersPage } from '@/pages/orders/OrderPages';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { ProductPage } from '@/pages/product/ProductPage';
import { SellerPage } from '@/pages/sellers/SellerPage';
import { StorePage } from '@/pages/store/StorePage';
import { WishlistPage } from '@/pages/wishlist/WishlistPage';

export function App() {
    return (
        <Routes>
            <Route element={<AppShell />}>
                <Route index element={<HomePage />} />
                <Route path="store" element={<StorePage />} />
                <Route path="product/:slug" element={<ProductPage />} />
                <Route path="sellers/:slug" element={<SellerPage />} />
                <Route path="login" element={<LoginPage />} />
                <Route path="register" element={<RegisterPage />} />
                <Route path="account" element={<AccountPage />} />
                <Route path="wishlist" element={<WishlistPage />} />
                <Route path="orders" element={<OrdersPage />} />
                <Route path="orders/:reference" element={<OrderPage />} />
                <Route path="*" element={<NotFoundPage />} />
            </Route>
            {/* Cart → Payment → Get your product, in the simplified checkout layout (docs/CHECKOUT.md § Layout). */}
            <Route element={<CheckoutShell />}>
                <Route path="cart" element={<CartPage />} />
                <Route path="checkout" element={<CheckoutPage />} />
                <Route path="checkout/complete/:reference" element={<CheckoutCompletePage />} />
            </Route>
        </Routes>
    );
}
