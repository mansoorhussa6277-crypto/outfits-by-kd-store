import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, Check, MessageCircle, Minus, Plus, Search, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { apiFetch } from '../../utils/api';
import { formatMoney } from '../../utils/format';
import { Button, Drawer, Modal, ProductImage, RatingStars } from '../ui/DesignSystem';
import type { Product } from '../../types/store';

export function PredictiveSearchOverlay() {
  const { searchOpen, setSearchOpen, navigate, currency, t } = useStore();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ products: Product[]; collections: any[]; articles: any[] }>({
    products: [],
    collections: [],
    articles: [],
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!searchOpen) return;
    const handle = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await apiFetch<any>(`/api/search?q=${encodeURIComponent(query.trim())}`);
        setResults(res);
      } catch {
        // ignore
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(handle);
  }, [query, searchOpen]);

  if (!searchOpen) return null;

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchOpen(false);
    navigate(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-start justify-center pt-16 px-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-2xl rounded-lg bg-[#FAF9F6] border border-[#E4E1DA] shadow-2xl overflow-hidden">
        <form onSubmit={submitSearch} className="flex items-center gap-3 border-b border-[#E4E1DA] px-5 py-3.5">
          <Search className="h-5 w-5 text-[#71717A] shrink-0" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="flex-1 bg-transparent text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} className="text-xs text-[#71717A] hover:text-[#18181B] cursor-pointer">
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            aria-label="Close search"
            className="p-1.5 rounded hover:bg-[#F2F0EB] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </form>

        <div className="max-h-[65vh] overflow-y-auto p-5 space-y-6">
          {loading ? (
            <p className="text-xs text-[#71717A]">Searching studio catalog...</p>
          ) : results.products.length === 0 && results.collections.length === 0 ? (
            <div className="py-6 text-center space-y-3">
              <p className="text-sm text-[#52525B]">No matching items found for "{query}".</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {['Kurta', 'Linen', 'Chappal', 'Shawl'].map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setQuery(term)}
                    className="px-3 py-1.5 rounded border border-[#D6D2C9] text-xs font-medium hover:bg-[#F2F0EB] cursor-pointer"
                  >
                    Try "{term}"
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {results.collections.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#71717A] mb-2">Collections</p>
                  <div className="flex flex-wrap gap-2">
                    {results.collections.slice(0, 4).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          navigate(`/collections/${c.slug}`);
                        }}
                        className="px-3 py-1.5 rounded border border-[#E4E1DA] bg-[#F2F0EB] text-xs font-medium text-[#18181B] hover:border-[#18181B] cursor-pointer"
                      >
                        {c.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.products.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#71717A] mb-3">Products</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {results.products.slice(0, 6).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          navigate(`/products/${p.slug}`);
                        }}
                        className="flex items-center gap-3 p-2 rounded-md border border-[#E4E1DA] bg-white hover:border-[#14452F] text-left cursor-pointer"
                      >
                        <ProductImage src={p.images[0]?.url} alt={p.title} className="h-14 w-14 rounded shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#18181B] truncate">{p.title}</p>
                          <p className="text-xs text-[#52525B] tabular-nums">{formatMoney(p.variants[0]?.price || 0, currency)}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.articles.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#71717A] mb-2">Journal</p>
                  <div className="space-y-1.5">
                    {results.articles.slice(0, 2).map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          navigate(`/blog/${a.slug}`);
                        }}
                        className="block text-sm text-[#14452F] hover:underline cursor-pointer"
                      >
                        {a.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="border-t border-[#E4E1DA] bg-[#F2F0EB] px-5 py-3 flex justify-between items-center text-xs">
          <span className="text-[#71717A]">Press Enter for full filtered results</span>
          <button type="button" onClick={submitSearch} className="font-medium text-[#14452F] hover:underline cursor-pointer">
            View all results →
          </button>
        </div>
      </div>
    </div>
  );
}

export function CartSideDrawer() {
  const {
    cart,
    cartSubtotal,
    cartDrawerOpen,
    setCartDrawerOpen,
    updateCartQuantity,
    removeFromCart,
    cartNote,
    setCartNote,
    appliedDiscountCode,
    setAppliedDiscountCode,
    settings,
    currency,
    navigate,
    addToCart,
    showToast,
    t,
  } = useStore();

  const [codeInput, setCodeInput] = useState(appliedDiscountCode);
  const [discountInfo, setDiscountInfo] = useState<{ discountAmount: number; message: string } | null>(null);
  const [upsellProducts, setUpsellProducts] = useState<Product[]>([]);

  useEffect(() => {
    if (!cartDrawerOpen) return;
    apiFetch<{ products: Product[] }>('/api/collections/all?limit=6')
      .then((res) => {
        const inCartIds = new Set(cart.map((c) => c.product_id));
        setUpsellProducts((res.products || []).filter((p) => !inCartIds.has(p.id)).slice(0, 2));
      })
      .catch(() => {});
  }, [cartDrawerOpen, cart]);

  const freeThreshold = settings?.free_shipping_threshold ?? 5000;
  const remainingForFree = Math.max(0, freeThreshold - cartSubtotal);
  const progressPct = Math.min(100, Math.round((cartSubtotal / Math.max(1, freeThreshold)) * 100));

  const applyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<any>('/api/discounts/validate', {
        method: 'POST',
        body: JSON.stringify({
          code: codeInput,
          items: cart.map((i) => ({ variant_id: i.variant_id, quantity: i.quantity })),
        }),
      });
      setAppliedDiscountCode(res.code);
      setDiscountInfo({ discountAmount: res.discountAmount, message: res.message });
      showToast(res.message, 'success');
    } catch (err: any) {
      setDiscountInfo(null);
      showToast(err.message, 'error');
    }
  };

  return (
    <Drawer open={cartDrawerOpen} onClose={() => setCartDrawerOpen(false)} title={`${t('bagTitle')} (${cart.reduce((s, i) => s + i.quantity, 0)})`}>
      <div className="flex flex-col h-full">
        {/* Free Shipping Progress Bar */}
        <div className="border-b border-[#E4E1DA] bg-[#F2F0EB] px-6 py-3.5">
          <p className="text-xs font-medium text-[#18181B]">
            {remainingForFree === 0
              ? 'You unlocked complimentary express delivery across Pakistan.'
              : `Add ${formatMoney(remainingForFree, currency)} more for complimentary delivery`}
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E4E1DA]">
            <div className="h-full bg-[#14452F] transition-all duration-300" style={{ width: `${progressPct}%` }} />
          </div>
        </div>

        {cart.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
            <ShoppingBag className="h-10 w-10 text-[#A1A1AA]" />
            <div className="space-y-1">
              <p className="font-display text-lg font-semibold text-[#18181B]">Your bag is empty</p>
              <p className="text-xs text-[#71717A]">Explore tailored cotton kurtas, linen overshirts, and leather footwear.</p>
            </div>
            <Button
              onClick={() => {
                setCartDrawerOpen(false);
                navigate('/collections/all');
              }}
            >
              {t('continueShopping')}
            </Button>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
              {cart.map((item) => (
                <div key={item.variant_id} className="flex gap-4 pb-4 border-b border-[#E4E1DA]">
                  <ProductImage src={item.image} alt={item.title} className="h-20 w-20 rounded border border-[#E4E1DA] shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCartDrawerOpen(false);
                          navigate(`/products/${item.slug}`);
                        }}
                        className="text-sm font-medium text-[#18181B] text-left hover:underline truncate cursor-pointer"
                      >
                        {item.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.variant_id)}
                        aria-label="Remove item"
                        className="text-[#71717A] hover:text-[#B91C1C] p-1 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    {item.variant_title && <p className="text-xs text-[#71717A] mt-0.5">{item.variant_title}</p>}
                    <div className="mt-2 flex items-center justify-between">
                      <div className="inline-flex items-center rounded border border-[#D6D2C9] bg-white">
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.variant_id, item.quantity - 1)}
                          aria-label="Decrease quantity"
                          className="p-1.5 text-[#52525B] hover:text-[#18181B] cursor-pointer"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="px-2.5 text-xs font-medium tabular-nums">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.variant_id, item.quantity + 1)}
                          aria-label="Increase quantity"
                          className="p-1.5 text-[#52525B] hover:text-[#18181B] cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <span className="text-sm font-semibold tabular-nums">
                        {formatMoney(item.price * item.quantity, currency)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}

              {/* Discount Code Input */}
              <form onSubmit={applyCode} className="flex gap-2">
                <div className="relative flex-1">
                  <Tag className="h-3.5 w-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                    placeholder="Promo code (e.g. WELCOME10)"
                    className="w-full rounded border border-[#D6D2C9] bg-white pl-8 pr-3 py-2 text-xs focus:border-[#14452F] focus:outline-none"
                  />
                </div>
                <Button type="submit" variant="outline" size="sm">
                  Apply
                </Button>
              </form>
              {discountInfo && <p className="text-xs text-[#14452F] font-medium">{discountInfo.message}</p>}

              {/* Order Note */}
              <div>
                <label className="block text-xs font-medium text-[#52525B] mb-1">Delivery / Gift Note</label>
                <textarea
                  rows={2}
                  value={cartNote}
                  onChange={(e) => setCartNote(e.target.value)}
                  placeholder="Optional tailoring or courier instructions..."
                  className="w-full rounded border border-[#D6D2C9] bg-white px-3 py-2 text-xs focus:border-[#14452F] focus:outline-none"
                />
              </div>

              {/* Upsell Suggestions */}
              {upsellProducts.length > 0 && (
                <div className="pt-2 border-t border-[#E4E1DA]">
                  <p className="text-xs font-semibold uppercase tracking-[0.1em] text-[#71717A] mb-3">Complete the Look</p>
                  <div className="space-y-2.5">
                    {upsellProducts.map((up) => {
                      const v = up.variants.find((vr) => vr.stock_quantity > 0) || up.variants[0];
                      if (!v) return null;
                      return (
                        <div key={up.id} className="flex items-center justify-between gap-3 rounded border border-[#E4E1DA] bg-white p-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <ProductImage src={up.images[0]?.url} alt={up.title} className="h-12 w-12 rounded shrink-0" />
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-[#18181B] truncate">{up.title}</p>
                              <p className="text-xs text-[#52525B] tabular-nums">{formatMoney(v.price, currency)}</p>
                            </div>
                          </div>
                          <Button size="sm" variant="outline" onClick={() => addToCart(up, v, 1, false)}>
                            Add
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Footer Totals */}
            <div className="border-t border-[#E4E1DA] bg-[#F2F0EB] p-6 space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#52525B]">{t('subtotal')}</span>
                <span className="font-semibold tabular-nums">{formatMoney(cartSubtotal, currency)}</span>
              </div>
              {discountInfo && discountInfo.discountAmount > 0 && (
                <div className="flex items-center justify-between text-xs text-[#14452F]">
                  <span>Discount ({appliedDiscountCode})</span>
                  <span className="tabular-nums">-{formatMoney(discountInfo.discountAmount, currency)}</span>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Button
                  variant="outline"
                  onClick={() => {
                    setCartDrawerOpen(false);
                    navigate('/cart');
                  }}
                >
                  View Bag
                </Button>
                <Button
                  onClick={() => {
                    setCartDrawerOpen(false);
                    navigate('/checkout');
                  }}
                >
                  {t('checkout')}
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </Drawer>
  );
}

export function QuickViewModal() {
  const { quickViewProduct, setQuickViewProduct, addToCart, currency, navigate, t } = useStore();
  const [selectedOpt1, setSelectedOpt1] = useState<string>('');
  const [selectedOpt2, setSelectedOpt2] = useState<string>('');

  useEffect(() => {
    if (!quickViewProduct) return;
    const firstAvail = quickViewProduct.variants.find((v) => v.stock_quantity > 0) || quickViewProduct.variants[0];
    setSelectedOpt1(firstAvail?.option1 || quickViewProduct.options[0]?.values[0] || '');
    setSelectedOpt2(firstAvail?.option2 || quickViewProduct.options[1]?.values[0] || '');
  }, [quickViewProduct]);

  const activeVariant = useMemo(() => {
    if (!quickViewProduct) return null;
    return (
      quickViewProduct.variants.find(
        (v) =>
          (!quickViewProduct.options[0] || v.option1 === selectedOpt1) &&
          (!quickViewProduct.options[1] || v.option2 === selectedOpt2)
      ) || quickViewProduct.variants[0]
    );
  }, [quickViewProduct, selectedOpt1, selectedOpt2]);

  if (!quickViewProduct) return null;

  const opt1 = quickViewProduct.options[0];
  const opt2 = quickViewProduct.options[1];
  const inStock = activeVariant ? activeVariant.stock_quantity > 0 || activeVariant.allow_backorder : false;

  return (
    <Modal open={Boolean(quickViewProduct)} onClose={() => setQuickViewProduct(null)} title="Quick View" maxWidth="max-w-3xl">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="aspect-[3/4] overflow-hidden rounded-md border border-[#E4E1DA] bg-[#F2F0EB]">
          <ProductImage
            src={quickViewProduct.images[0]?.url}
            alt={quickViewProduct.title}
            fit={quickViewProduct.image_fit === 'contain' ? 'contain' : 'cover'}
            objectPosition={`${quickViewProduct.images[0]?.focal_x ?? 50}% ${quickViewProduct.images[0]?.focal_y ?? 0}%`}
            className="h-full w-full"
          />
        </div>
        <div className="flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <p className="text-xs uppercase tracking-[0.1em] text-[#71717A]">{quickViewProduct.vendor}</p>
            <h3 className="font-display text-2xl font-semibold text-[#18181B]">{quickViewProduct.title}</h3>
            <RatingStars rating={quickViewProduct.avg_rating || 0} count={quickViewProduct.review_count} />
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="text-lg font-semibold text-[#18181B]">
                {formatMoney(activeVariant?.price ?? 0, currency)}
              </span>
              {Boolean(activeVariant?.compare_at_price && activeVariant.compare_at_price > activeVariant.price) && (
                <span className="text-sm text-[#71717A] line-through">
                  {formatMoney(activeVariant!.compare_at_price!, currency)}
                </span>
              )}
            </div>
            <p className="text-sm text-[#52525B] line-clamp-3">{quickViewProduct.description}</p>

            {opt1 && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#3F3F46]">{opt1.name}: {selectedOpt1}</p>
                <div className="flex flex-wrap gap-2">
                  {opt1.values.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setSelectedOpt1(val)}
                      className={`px-3 py-1.5 text-xs font-medium rounded border cursor-pointer ${
                        selectedOpt1 === val ? 'border-[#18181B] bg-[#18181B] text-white' : 'border-[#D6D2C9] bg-white text-[#18181B]'
                      }`}
                    >
                      {val}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {opt2 && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#3F3F46]">{opt2.name}: {selectedOpt2}</p>
                <div className="flex flex-wrap gap-2">
                  {opt2.values.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setSelectedOpt2(val)}
                      className={`px-3 py-1.5 text-xs font-medium rounded border cursor-pointer ${
                        selectedOpt2 === val ? 'border-[#18181B] bg-[#18181B] text-white' : 'border-[#D6D2C9] bg-white text-[#18181B]'
                      }`}
                    >
                      {val}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2 pt-2">
            <Button
              className="w-full"
              disabled={!activeVariant || !inStock}
              onClick={() => {
                if (!activeVariant) return;
                addToCart(quickViewProduct, activeVariant, 1, true);
                setQuickViewProduct(null);
              }}
            >
              {inStock ? t('addToBag') : t('soldOut')}
            </Button>
            <button
              type="button"
              onClick={() => {
                const slug = quickViewProduct.slug;
                setQuickViewProduct(null);
                navigate(`/products/${slug}`);
              }}
              className="w-full py-2 text-xs font-medium text-[#52525B] hover:text-[#18181B] underline underline-offset-4 cursor-pointer"
            >
              View full garment specifications →
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

export function GlobalExtras() {
  const { settings, toasts, dismissToast, showToast, routePath } = useStore();
  const isMobileProductSticky = routePath.split('?')[0].startsWith('/products/');
  const [showTop, setShowTop] = useState(false);
  const [cookieAccepted, setCookieAccepted] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem('zayr_cookie_ok'));
    } catch {
      return false;
    }
  });
  const [popupOpen, setPopupOpen] = useState(false);
  const [popupEmail, setPopupEmail] = useState('');
  const popupHandledRef = useRef(false);

  const POPUP_STORAGE_KEY = 'outfitsbykd_popup_done';

  const markPopupDone = () => {
    popupHandledRef.current = true;
    try {
      localStorage.setItem(POPUP_STORAGE_KEY, '1');
      sessionStorage.setItem('zayr_popup_seen', '1');
    } catch {
      // ignore storage errors
    }
  };

  const isPopupDone = () => {
    if (popupHandledRef.current) return true;
    try {
      return Boolean(localStorage.getItem(POPUP_STORAGE_KEY) || sessionStorage.getItem('zayr_popup_seen'));
    } catch {
      return false;
    }
  };

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 520);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Dwell >= 12s + exit intent before showing newsletter popup (strictly once; never again after close/claim)
  useEffect(() => {
    if (!settings?.popup_enabled || isPopupDone()) return;

    let eligible = false;
    const dwellTimer = setTimeout(() => {
      if (!isPopupDone()) {
        eligible = true;
      }
    }, 12000);

    const onMouseLeave = (e: MouseEvent) => {
      if (!eligible || isPopupDone() || e.clientY > 10) return;
      eligible = false;
      markPopupDone();
      document.removeEventListener('mouseleave', onMouseLeave);
      setPopupOpen(true);
    };
    document.addEventListener('mouseleave', onMouseLeave);
    return () => {
      clearTimeout(dwellTimer);
      document.removeEventListener('mouseleave', onMouseLeave);
    };
  }, [settings?.popup_enabled]);

  const handleClosePopup = () => {
    markPopupDone();
    setPopupOpen(false);
  };

  const handlePopupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ message: string }>('/api/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email: popupEmail }),
      });
      markPopupDone();
      showToast(res.message, 'success');
      setPopupOpen(false);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <>
      {/* Toast Notifications */}
      <div className={`fixed ${isMobileProductSticky ? 'bottom-36 lg:bottom-20' : 'bottom-20'} right-4 z-50 flex flex-col gap-2 max-w-sm no-print`}>
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`flex items-center justify-between gap-3 rounded-md px-4 py-3 text-xs font-medium shadow-lg border ${
              toast.tone === 'error'
                ? 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]'
                : toast.tone === 'success'
                ? 'bg-[#14452F] text-white border-[#14452F]'
                : 'bg-[#18181B] text-white border-[#27272A]'
            }`}
          >
            <span className="flex items-center gap-2">
              {toast.tone === 'success' && <Check className="h-3.5 w-3.5 shrink-0" />}
              {toast.message}
            </span>
            <button type="button" onClick={() => dismissToast(toast.id)} className="opacity-75 hover:opacity-100 cursor-pointer">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Floating WhatsApp Concierge & Back-to-Top */}
      <div className={`fixed ${isMobileProductSticky ? 'bottom-20 lg:bottom-5' : 'bottom-5'} right-4 z-40 flex items-center gap-2 no-print`}>
        {showTop && (
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label="Back to top"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[#D6D2C9] bg-[#FAF9F6] text-[#18181B] shadow-md hover:bg-white cursor-pointer"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
        )}
        <a
          href={`https://wa.me/${settings?.whatsapp_number || '923709317114'}?text=${encodeURIComponent('Assalam-o-Alaikum, I would like assistance with an order at Outfits By KD.')}`}
          target="_blank"
          rel="noreferrer"
          aria-label="WhatsApp"
          title="WhatsApp"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-[#14452F] text-white shadow-lg hover:bg-[#0F3624]"
        >
          <MessageCircle className="h-5 w-5" />
        </a>
      </div>

      {/* Cookie Consent Notice */}
      {!cookieAccepted && (
        <div
          className={`fixed ${isMobileProductSticky ? 'bottom-20 lg:bottom-5' : 'bottom-5'} left-4 right-20 sm:right-auto sm:max-w-sm z-40 rounded-lg border border-[#E4E1DA] bg-[#FAF9F6] p-4 shadow-xl no-print`}
        >
          <p className="text-xs text-[#52525B] leading-relaxed">
            We use essential session storage and cookies to preserve your shopping bag, wishlist, and checkout preferences.
          </p>
          <div className="mt-3 flex items-center gap-2">
            <Button
              size="sm"
              onClick={() => {
                setCookieAccepted(true);
                try {
                  localStorage.setItem('zayr_cookie_ok', '1');
                } catch {
                  // ignore
                }
              }}
            >
              Accept
            </Button>
          </div>
        </div>
      )}

      {/* Newsletter / Discount Exit-Intent Popup */}
      <Modal open={popupOpen} onClose={handleClosePopup} title={settings?.popup_title || 'Unlock 10% Off'} maxWidth="max-w-md">
        <div className="space-y-4">
          <p className="text-sm text-[#52525B]">{settings?.popup_subtitle}</p>
          <div className="rounded border border-[#E4E1DA] bg-[#F2F0EB] px-4 py-3 text-center">
            <span className="text-xs text-[#71717A] block">Use code at checkout</span>
            <span className="font-mono text-base font-semibold tracking-wider text-[#14452F]">
              {settings?.popup_discount_code || 'WELCOME10'}
            </span>
          </div>
          <form onSubmit={handlePopupSubmit} className="space-y-3">
            <input
              type="email"
              required
              value={popupEmail}
              onChange={(e) => setPopupEmail(e.target.value)}
              placeholder="Enter your email address"
              className="w-full rounded-md border border-[#D6D2C9] bg-white px-3.5 py-2.5 text-sm focus:border-[#14452F] focus:outline-none"
            />
            <Button type="submit" className="w-full">
              Claim 10% Dispatch Offer
            </Button>
          </form>
        </div>
      </Modal>
    </>
  );
}
