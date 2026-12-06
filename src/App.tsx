import React, { Suspense, lazy, useState } from 'react';
import { StoreProvider, useStore } from './context/StoreContext';
import { StoreHeader } from './components/layout/StoreHeader';
import { StoreFooter } from './components/layout/StoreFooter';
import { GlobalExtras } from './components/storefront/GlobalExtras';
import { ProductCardSkeleton, Skeleton } from './components/ui/DesignSystem';
import { HomePage } from './pages/HomePage';

const CartSideDrawer = lazy(() =>
  import('./components/storefront/Overlays').then((m) => ({ default: m.CartSideDrawer }))
);
const PredictiveSearchOverlay = lazy(() =>
  import('./components/storefront/Overlays').then((m) => ({ default: m.PredictiveSearchOverlay }))
);
const QuickViewModal = lazy(() =>
  import('./components/storefront/Overlays').then((m) => ({ default: m.QuickViewModal }))
);

const CollectionPage = lazy(() => import('./pages/CollectionPage').then((m) => ({ default: m.CollectionPage })));
const ProductPage = lazy(() => import('./pages/ProductPage').then((m) => ({ default: m.ProductPage })));
const CartPage = lazy(() => import('./pages/CartAndCheckoutPages').then((m) => ({ default: m.CartPage })));
const CheckoutPage = lazy(() => import('./pages/CartAndCheckoutPages').then((m) => ({ default: m.CheckoutPage })));
const ThankYouPage = lazy(() => import('./pages/CartAndCheckoutPages').then((m) => ({ default: m.ThankYouPage })));
const AccountPage = lazy(() => import('./pages/AccountAndTrackPages').then((m) => ({ default: m.AccountPage })));
const BlogListPage = lazy(() => import('./pages/AccountAndTrackPages').then((m) => ({ default: m.BlogListPage })));
const NotFoundPage = lazy(() => import('./pages/AccountAndTrackPages').then((m) => ({ default: m.NotFoundPage })));
const StaticContentPage = lazy(() => import('./pages/AccountAndTrackPages').then((m) => ({ default: m.StaticContentPage })));
const TrackOrderPage = lazy(() => import('./pages/AccountAndTrackPages').then((m) => ({ default: m.TrackOrderPage })));
const WishlistPage = lazy(() => import('./pages/AccountAndTrackPages').then((m) => ({ default: m.WishlistPage })));
const PaymentPage = lazy(() => import('./pages/PaymentPage').then((m) => ({ default: m.PaymentPage })));
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));

function RouteFallback() {
  return (
    <div className="min-h-[75svh] bg-[#0a0a0a] mx-auto max-w-[1440px] px-4 md:px-[24px] py-10 space-y-8" aria-hidden="true">
      <div className="space-y-3 border-b border-[#262626] pb-6">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-9 w-64" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-[12px] md:gap-[20px]">
        {[1, 2, 3, 4].map((i) => (
          <ProductCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}

function AdminFallback() {
  return (
    <div className="min-h-screen bg-[#0a0a0a] p-6 sm:p-10 space-y-6" aria-hidden="true">
      <div className="flex items-center justify-between border-b border-[#262626] pb-4">
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-9 w-32" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-24 w-full border border-[#262626]" />
        ))}
      </div>
      <Skeleton className="h-96 w-full border border-[#262626]" />
    </div>
  );
}

function StoreRouter() {
  const { routePath, settings, cartDrawerOpen, searchOpen, quickViewProduct } = useStore();
  const [lastOrder, setLastOrder] = useState<any>(null);

  const pathname = routePath.split('?')[0];

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return (
      <Suspense fallback={<AdminFallback />}>
        <AdminPage />
        <GlobalExtras />
      </Suspense>
    );
  }

  let content: React.ReactNode;
  if (pathname === '/' || pathname === '' || pathname === '/index.html') {
    content = <HomePage />;
  } else if (pathname.startsWith('/collections/')) {
    const slug = pathname.replace('/collections/', '').split('/')[0] || 'all';
    content = <CollectionPage slug={slug} />;
  } else if (pathname === '/search') {
    content = <CollectionPage slug="all" isSearch />;
  } else if (pathname.startsWith('/products/')) {
    const slug = pathname.replace('/products/', '').split('/')[0];
    content = <ProductPage slug={slug} />;
  } else if (pathname === '/cart') {
    content = <CartPage />;
  } else if (pathname === '/checkout') {
    content = <CheckoutPage onOrderComplete={(order) => setLastOrder(order)} />;
  } else if (pathname === '/thank-you') {
    content = <ThankYouPage lastOrder={lastOrder} />;
  } else if (pathname.startsWith('/payment/')) {
    const orderNum = pathname.slice('/payment/'.length).split('/')[0];
    content = <PaymentPage orderNumberParam={orderNum} />;
  } else if (pathname === '/account') {
    content = <AccountPage />;
  } else if (pathname === '/track') {
    content = <TrackOrderPage />;
  } else if (pathname === '/wishlist') {
    content = <WishlistPage />;
  } else if (pathname === '/blog') {
    content = <BlogListPage />;
  } else if (pathname.startsWith('/blog/')) {
    const slug = pathname.replace('/blog/', '').split('/')[0];
    content = <BlogListPage slug={slug} />;
  } else if (pathname.startsWith('/pages/')) {
    const slug = pathname.replace('/pages/', '').split('/')[0];
    content = <StaticContentPage slug={slug} />;
  } else {
    content = <NotFoundPage />;
  }

  const themeBgImage = settings?.bg_image?.trim() || '';

  return (
    <div className={`relative min-h-[100svh] flex flex-col overflow-x-clip text-[#f2efe9] ${themeBgImage ? '' : 'bg-[#0a0a0a]'}`}>
      {themeBgImage && (
        <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
          <img src={themeBgImage} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover object-center" />
          <div className="absolute inset-0 bg-[#0a0a0a]/85" />
        </div>
      )}
      <StoreHeader />
      <main className="relative z-10 flex-1">
        <Suspense fallback={<RouteFallback />}>{content}</Suspense>
      </main>
      <div className="relative z-10">
        <StoreFooter />
      </div>
      {cartDrawerOpen && (
        <Suspense fallback={null}>
          <CartSideDrawer />
        </Suspense>
      )}
      {searchOpen && (
        <Suspense fallback={null}>
          <PredictiveSearchOverlay />
        </Suspense>
      )}
      {quickViewProduct && (
        <Suspense fallback={null}>
          <QuickViewModal />
        </Suspense>
      )}
      <GlobalExtras />
    </div>
  );
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected display error' };
  }

  componentDidCatch(error: Error) {
    console.error('Storefront render error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0a0a0a] text-[#f2efe9] flex items-center justify-center px-4">
          <div className="max-w-md w-full border border-[#262626] bg-[#131313] p-8 text-center space-y-4">
            <p className="text-[11px] uppercase tracking-[3px] text-[#c9a45c]">Outfits By KD</p>
            <h1 className="font-display text-2xl font-semibold text-[#f2efe9]">Something went wrong</h1>
            <p className="text-xs text-[#8a8a8a] leading-relaxed">
              We encountered an unexpected error loading this page. Clear cached session data and reload to continue.
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.removeItem('obkd_boot_cache_v1');
                    localStorage.removeItem('obkd_home_cache_v1');
                  } catch {
                    // ignore
                  }
                  window.location.reload();
                }}
                className="border border-[#c9a45c] bg-[#c9a45c] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-[#0a0a0a] hover:bg-transparent hover:text-[#c9a45c] cursor-pointer"
              >
                Reload Store
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <StoreProvider>
        <StoreRouter />
      </StoreProvider>
    </AppErrorBoundary>
  );
}
