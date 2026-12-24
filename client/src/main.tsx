import React, { lazy, Suspense, useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import { Analytics } from '@vercel/analytics/react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import Home from './pages/Home';
import Shop from './pages/Shop';
import ProductPage from './pages/Product';
import { AuthProvider } from './lib/auth';
import { CartProvider } from './lib/cart';
import { ToastProvider } from './components/Toast';
import { WishlistProvider } from './lib/wishlist';
import ScrollManager from './components/ScrollManager';
import CartDrawer from './components/CartDrawer';
import AuthModal from './components/AuthModal';
import { CATEGORIES } from './lib/catalog';
import { initTracking, trackPageView } from './lib/track';
import { wakeApi } from './lib/productFeed';
import './styles.css';
import './styles/shop.css';

// Pages most visitors never open load only when needed, so the shop itself starts faster.
const Checkout = lazy(() => import('./pages/Checkout'));
const Account = lazy(() => import('./pages/Account'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const Admin = lazy(() => import('./pages/Admin'));
const OrderPage = lazy(() => import('./pages/OrderPage'));
const Policies = lazy(() => import('./pages/Policies'));
const Wishlist = lazy(() => import('./pages/Wishlist'));
const Track = lazy(() => import('./pages/Track'));
const Faq = lazy(() => import('./pages/Faq'));
const About = lazy(() => import('./pages/About'));
const SizeGuidePage = lazy(() => import('./pages/SizeGuidePage'));
const NotFound = lazy(() => import('./pages/NotFound'));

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
            <WishlistProvider>
            <ScrollManager />
            <Suspense fallback={<div className="page-loading" />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/shop" element={<Shop />} />
              {CATEGORIES.map((c) => (
                <Route key={c.slug} path={`/${c.slug}`} element={<Shop />} />
              ))}
              <Route path="/wishlist" element={<Wishlist />} />
              <Route path="/track" element={<Track />} />
              <Route path="/faq" element={<Faq />} />
              <Route path="/about" element={<About />} />
              <Route path="/size-guide" element={<SizeGuidePage />} />
              <Route path="*" element={<NotFound />} />
              <Route path="/p/:id" element={<ProductPage />} />
              <Route path="/checkout" element={<Checkout />} />
              <Route path="/order/:id" element={<OrderPage />} />
              <Route path="/policies" element={<Policies />} />
              <Route path="/account" element={<Account />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/admin" element={<Admin />} />
            </Routes>
            </Suspense>
            <PageViews />
            {/* Vercel Web Analytics: visitors and page views (owner's admin pages are not counted). */}
            <Analytics
              beforeSend={(event) => (new URL(event.url).pathname.startsWith('/admin') ? null : event)}
            />
            <CartDrawer />
            <AuthModal />
            </WishlistProvider>
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
