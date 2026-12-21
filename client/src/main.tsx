import React, { useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import { Analytics } from '@vercel/analytics/react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import Storefront from './pages/Storefront';
import ProductPage from './pages/Product';
import Checkout from './pages/Checkout';
import Account from './pages/Account';
import ResetPassword from './pages/ResetPassword';
import Admin from './pages/Admin';
import OrderPage from './pages/OrderPage';
import Policies from './pages/Policies';
import { AuthProvider } from './lib/auth';
import { CartProvider } from './lib/cart';
import { ToastProvider } from './components/Toast';
import CartDrawer from './components/CartDrawer';
import AuthModal from './components/AuthModal';
import { CATEGORIES } from './lib/catalog';
import { initTracking, trackPageView } from './lib/track';
import { wakeApi } from './lib/productFeed';
import './styles.css';

initTracking();
// The API sleeps on Render's free plan; start waking it now so checkout is ready.
wakeApi();

function PageViews() {
  const { pathname } = useLocation();
  useEffect(() => {
    trackPageView(pathname);
  }, [pathname]);
  return null;
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <Routes>
              <Route path="/" element={<Storefront />} />
              {CATEGORIES.map((c) => (
                <Route key={c.slug} path={`/${c.slug}`} element={<Storefront />} />
              ))}
              <Route path="*" element={<Storefront />} />
              <Route path="/p/:id" element={<ProductPage />} />
              <Route path="/checkout" element={<Checkout />} />
              <Route path="/order/:id" element={<OrderPage />} />
              <Route path="/policies" element={<Policies />} />
              <Route path="/account" element={<Account />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/admin" element={<Admin />} />
            </Routes>
            <PageViews />
            {/* Vercel Web Analytics: visitors and page views (owner's admin pages are not counted). */}
            <Analytics
              beforeSend={(event) => (new URL(event.url).pathname.startsWith('/admin') ? null : event)}
            />
            <CartDrawer />
            <AuthModal />
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
