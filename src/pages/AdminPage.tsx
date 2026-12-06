import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Check,
  Clock,
  Copy,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  FileText,
  Landmark,
  Layers,
  LogOut,
  Mail,
  MessageCircle,
  MessageSquare,
  Package,
  Palette,
  Percent,
  Plus,
  Printer,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Store,
  Trash2,
  Truck,
  Upload,
  Users,
  Warehouse,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch, setAdminMemoryToken } from '../utils/api';
import { formatMoney } from '../utils/format';
import { getPaymentStatusMeta } from '../utils/paymentHelpers';
import { RETURN_DAYS } from '../utils/returnPolicy';
import { compressFileToWebP } from '../utils/themeDefaults';
import { Badge, Button, Input, Modal, ProductImage, Skeleton, Tabs } from '../components/ui/DesignSystem';
import type { Collection, Order, Product, Review, ShippingZone, StaffUser } from '../types/store';

const ProductImageManager = lazy(() =>
  import('../components/admin/ProductImageManager').then((m) => ({ default: m.ProductImageManager }))
);
const ThemeCustomizer = lazy(() =>
  import('../components/admin/ThemeCustomizer').then((m) => ({ default: m.ThemeCustomizer }))
);
const AiWebsiteEditor = lazy(() =>
  import('../components/admin/AiWebsiteEditor').then((m) => ({ default: m.AiWebsiteEditor }))
);

function AdminSectionHeading({
  eyebrow,
  title,
  right,
}: {
  eyebrow: string;
  title: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#8a8a8a]">{eyebrow}</p>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#f2efe9] mt-1">{title}</h1>
        <span className="block mt-2.5 h-[1px] w-[40px] bg-[#c9a45c]" aria-hidden="true" />
      </div>
      {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

type AdminTab =
  | 'dashboard'
  | 'payments'
  | 'orders'
  | 'products'
  | 'inventory'
  | 'collections'
  | 'customers'
  | 'discounts'
  | 'reviews'
  | 'marketing'
  | 'theme'
  | 'ai-editor'
  | 'settings';

export function AdminPage() {
  const { settings, navigate, refreshBootstrap, showToast } = useStore();
  const [authLoading, setAuthLoading] = useState(true);
  const [needsClaim, setNeedsClaim] = useState(false);
  const [envPasscodeSet, setEnvPasscodeSet] = useState(false);
  const [forceLoginMode, setForceLoginMode] = useState(false);
  const [staff, setStaff] = useState<StaffUser | null>(null);

  // Auth inputs
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [adminProfile, setAdminProfile] = useState({ name: '', email: '', new_password: '' });
  const [savingProfile, setSavingProfile] = useState(false);

  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [dateRange, setDateRange] = useState<'today' | '7d' | '30d' | 'all'>('30d');
  const [topbarSearch, setTopbarSearch] = useState('');

  // Module data states
  const [dashData, setDashData] = useState<any>(null);
  const [pendingPayments, setPendingPayments] = useState<Order[]>([]);
  const [pendingCounts, setPendingCounts] = useState<{ awaitingVerification: number; pending: number; failed: number }>({
    awaitingVerification: 0,
    pending: 0,
    failed: 0,
  });
  const [approvingOrder, setApprovingOrder] = useState<Order | null>(null);
  const [rejectingOrder, setRejectingOrder] = useState<Order | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [verifyingPaymentAction, setVerifyingPaymentAction] = useState(false);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('');
  const [selectedOrderIds, setSelectedOrderIds] = useState<number[]>([]);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [printMode, setPrintMode] = useState<'invoice' | 'packing' | 'label' | null>(null);
  const [returnsList, setReturnsList] = useState<any[]>([]);

  const [products, setProducts] = useState<Product[]>([]);
  const [productSearch, setProductSearch] = useState('');
  const [productPage, setProductPage] = useState(1);
  const [selectedProductIds, setSelectedProductIds] = useState<number[]>([]);
  const [editingProduct, setEditingProduct] = useState<any | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);
  const [isDeletingProduct, setIsDeletingProduct] = useState(false);
  const [confirmClearDemoOpen, setConfirmClearDemoOpen] = useState(false);
  const [clearingDemoOrders, setClearingDemoOrders] = useState(false);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [csvText, setCsvText] = useState('Title,Slug,Vendor,Type,Price,Stock\nSialkot Cotton Kurta,sialkot-cotton-kurta,Outfits By KD,Kurtas,6400,15');

  const [inventoryItems, setInventoryItems] = useState<any[]>([]);
  const [stockHistory, setStockHistory] = useState<any[]>([]);
  const [collectionsList, setCollectionsList] = useState<any[]>([]);
  const [editingCollection, setEditingCollection] = useState<any | null>(null);

  const [customersList, setCustomersList] = useState<any[]>([]);
  const [customerSegment, setCustomerSegment] = useState<'all' | 'vip' | 'repeat' | 'new'>('all');

  const [discounts, setDiscounts] = useState<any[]>([]);
  const [giftCards, setGiftCards] = useState<any[]>([]);
  const [newDiscount, setNewDiscount] = useState({ code: '', type: 'percentage', value: 15, min_order: 3000, usage_limit: 100 });
  const [newGiftBalance, setNewGiftBalance] = useState(5000);

  const [reviewsList, setReviewsList] = useState<Review[]>([]);
  const [marketingData, setMarketingData] = useState<any>(null);
  const [contentData, setContentData] = useState<any>(null);
  const [settingsData, setSettingsData] = useState<any>(null);

  const [newZone, setNewZone] = useState({ city: '', province: 'Punjab', base_rate: 250, rate_per_kg: 60, free_shipping_above: 5000, estimated_days: '2-3 business days' });
  const [newStaff, setNewStaff] = useState({ name: '', email: '', password: '', role: 'manager' as 'owner' | 'manager' | 'staff' });
  const [uploadingThemeTarget, setUploadingThemeTarget] = useState<'bg' | 'hero' | 'product' | 'collection' | null>(null);

  const uploadDataUrl = async (
    dataUrl: string,
    category: 'product' | 'hero' | 'general' = 'product'
  ): Promise<string> => {
    const uploaded = await apiFetch<{ url: string }>('/api/admin/upload', {
      method: 'POST',
      authScope: 'admin',
      body: JSON.stringify({ dataUrl, category }),
    });
    return uploaded.url;
  };

  const uploadGalleryPhoto = async (
    file: File,
    opts?: { maxWidth?: number; maxHeight?: number; maxBytes?: number; category?: 'product' | 'hero' | 'general' }
  ): Promise<string> => {
    if (!file.type.startsWith('image/')) {
      throw new Error('Please select a valid image file from your gallery.');
    }
    const category = opts?.category ?? 'general';
    const maxBytes = opts?.maxBytes ?? (category === 'hero' ? 200 * 1024 : 100 * 1024);
    const compressed = await compressFileToWebP(file, {
      maxWidth: opts?.maxWidth ?? (category === 'hero' ? 1920 : 1200),
      maxHeight: opts?.maxHeight ?? (category === 'hero' ? 1080 : 1600),
      maxBytes,
    });
    return uploadDataUrl(compressed.dataUrl, category);
  };

  const checkAuth = useCallback(async () => {
    try {
      const res = await apiFetch<any>('/api/admin/auth/status', { authScope: 'admin' });
      setNeedsClaim(Boolean(res.needsClaim));
      setEnvPasscodeSet(Boolean(res.envPasscodeSet));
      if (res.authenticated && res.staff) {
        setStaff(res.staff);
        setAdminProfile({ name: res.staff.name || '', email: res.staff.email || '', new_password: '' });
      } else {
        setStaff(null);
      }
    } catch {
      setStaff(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  const loadTab = useCallback(async () => {
    if (!staff) return;
    try {
      if (tab === 'dashboard') {
        setDashData(await apiFetch(`/api/admin/dashboard?range=${dateRange}`, { authScope: 'admin' }));
      } else if (tab === 'payments') {
        const res = await apiFetch<{ orders: Order[]; counts: { awaitingVerification: number; pending: number; failed: number } }>(
          '/api/admin/payments/pending',
          { authScope: 'admin' }
        );
        setPendingPayments(res.orders || []);
        setPendingCounts(res.counts || { awaitingVerification: 0, pending: 0, failed: 0 });
      } else if (tab === 'orders') {
        const [oRes, rRes] = await Promise.all([
          apiFetch<any>(`/api/admin/orders?q=${encodeURIComponent(orderSearch)}&status=${orderStatusFilter}`, { authScope: 'admin' }),
          apiFetch<any>('/api/admin/returns', { authScope: 'admin' }),
        ]);
        setOrders(oRes.orders || []);
        setReturnsList(rRes.returns || []);
      } else if (tab === 'products') {
        const res = await apiFetch<any>('/api/admin/products', { authScope: 'admin' });
        setProducts(res.products || []);
      } else if (tab === 'inventory') {
        const res = await apiFetch<any>('/api/admin/inventory', { authScope: 'admin' });
        setInventoryItems(res.items || []);
        setStockHistory(res.history || []);
      } else if (tab === 'collections') {
        const [cRes, pRes] = await Promise.all([
          apiFetch<any>('/api/admin/collections', { authScope: 'admin' }),
          apiFetch<any>('/api/admin/products', { authScope: 'admin' }),
        ]);
        setCollectionsList(cRes.collections || []);
        setProducts(pRes.products || []);
      } else if (tab === 'customers') {
        const res = await apiFetch<any>('/api/admin/customers', { authScope: 'admin' });
        setCustomersList(res.customers || []);
      } else if (tab === 'discounts') {
        const [dRes, gRes] = await Promise.all([
          apiFetch<any>('/api/admin/discounts', { authScope: 'admin' }),
          apiFetch<any>('/api/admin/gift-cards', { authScope: 'admin' }),
        ]);
        setDiscounts(dRes.discounts || []);
        setGiftCards(gRes.giftCards || []);
      } else if (tab === 'reviews') {
        const res = await apiFetch<any>('/api/admin/reviews', { authScope: 'admin' });
        setReviewsList(res.reviews || []);
      } else if (tab === 'marketing') {
        setMarketingData(await apiFetch('/api/admin/marketing', { authScope: 'admin' }));
      } else if (tab === 'theme') {
        setContentData(await apiFetch('/api/admin/content', { authScope: 'admin' }));
      } else if (tab === 'settings') {
        setSettingsData(await apiFetch('/api/admin/settings', { authScope: 'admin' }));
      }
    } catch (err: any) {
      if (String(err.message || '').toLowerCase().includes('authentication')) {
        setAdminMemoryToken(null);
        setStaff(null);
      }
      showToast(err.message, 'error');
    }
  }, [staff, tab, dateRange, orderSearch, orderStatusFilter, showToast]);

  useEffect(() => {
    loadTab();
  }, [loadTab]);

  const isClaimMode = needsClaim && !forceLoginMode;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const endpoint = isClaimMode ? '/api/admin/auth/claim' : '/api/admin/auth/login';
      const body = isClaimMode
        ? { name: authName.trim(), email: authEmail.trim(), password: authPassword }
        : { email: authEmail.trim(), password: authPassword };
      const res = await apiFetch<{ token: string; staff: StaffUser }>(endpoint, {
        method: 'POST',
        authScope: 'admin',
        body: JSON.stringify(body),
      });
      setAdminMemoryToken(res.token);
      setStaff(res.staff);
      setAdminProfile({ name: res.staff.name || '', email: res.staff.email || '', new_password: '' });
      setNeedsClaim(false);
      setForceLoginMode(false);
      setAuthPassword('');
      showToast(isClaimMode ? 'Admin account configured — welcome!' : 'Signed in to Admin Console', 'success');
    } catch (err: any) {
      const msg = err.message || 'Unable to sign in.';
      setAuthError(msg);
      showToast(msg, 'error');
    } finally {
      setAuthSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex bg-[#0a0a0a] text-[#f2efe9]">
        <aside className="w-60 shrink-0 border-r border-[#262626] bg-[#121212] hidden md:flex flex-col p-4 space-y-6">
          <div className="flex items-center gap-2.5 px-2 pt-1">
            <Skeleton className="keep-round h-8 w-8 bg-[#1a1a1a]" />
            <div className="space-y-1.5 flex-1">
              <Skeleton className="h-4 w-28 bg-[#1a1a1a]" />
              <Skeleton className="h-2.5 w-16 bg-[#1a1a1a]" />
            </div>
          </div>
          <div className="space-y-2">
            {[1, 2, 3, 4, 5, 6, 7].map((i) => (
              <Skeleton key={i} className="h-9 w-full bg-[#1a1a1a]" />
            ))}
          </div>
        </aside>
        <div className="flex-1 flex flex-col">
          <div className="h-[64px] md:h-14 border-b border-[#262626] bg-[#0a0a0a] px-6 flex items-center justify-between">
            <Skeleton className="h-4 w-32 bg-[#1a1a1a]" />
            <Skeleton className="h-8 w-44 bg-[#1a1a1a]" />
          </div>
          <div className="p-6 space-y-6 max-w-[1280px] w-full">
            <div className="space-y-2">
              <Skeleton className="h-3 w-28 bg-[#1a1a1a]" />
              <Skeleton className="h-8 w-64 bg-[#1a1a1a]" />
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-24 w-full bg-[#121212] border border-[#262626]" />
              ))}
            </div>
            <Skeleton className="h-64 w-full bg-[#121212] border border-[#262626]" />
          </div>
        </div>
      </div>
    );
  }

  if (!staff) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 py-12 bg-[#0a0a0a] text-[#f2efe9]">
        <div className="w-full max-w-md border border-[#262626] bg-[#121212] p-8 space-y-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <span className="keep-round flex h-8 w-8 shrink-0 items-center justify-center border border-[#c9a45c] bg-[#1a1a1a] font-display text-xs font-semibold tracking-wider text-[#c9a45c]">
                KD
              </span>
              <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#c9a45c]">
                {settings?.store_name || 'Outfits By KD'} · Admin
              </p>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#f2efe9] pt-1">
              {isClaimMode ? 'Set Up Store Owner Access' : 'Merchant Admin Sign In'}
            </h1>
            <span className="block h-[1px] w-[40px] bg-[#c9a45c]" aria-hidden="true" />
            <p className="text-xs text-[#8a8a8a] leading-relaxed pt-1">
              {isClaimMode
                ? 'Choose your admin name, email, and password (8+ characters) to unlock the Merchant Admin Panel. You can edit these anytime in Settings.'
                : 'Sign in with your admin email and password.'}
            </p>
          </div>
          {authError && (
            <div className="border border-[#e5534b]/35 bg-[#e5534b]/12 px-3.5 py-2.5 text-xs text-[#e5534b]">
              {authError}
            </div>
          )}
          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {isClaimMode && (
              <Input
                label="Admin / Owner Name"
                required
                value={authName}
                onChange={(e) => setAuthName(e.target.value)}
                placeholder="e.g. KD Studio Owner"
                className="!bg-[#1a1a1a]"
              />
            )}
            <Input
              label="Admin Email"
              type="email"
              required={isClaimMode}
              value={authEmail}
              onChange={(e) => setAuthEmail(e.target.value)}
              placeholder="mansoorbalti112@gmail.com"
              className="!bg-[#1a1a1a]"
            />
            <div className="space-y-1.5">
              <label className="block text-xs font-medium tracking-wide text-[#8a8a8a]">
                {isClaimMode ? 'New Password (min 8 characters)' : 'Password / Passcode'}
              </label>
              <div className="relative">
                <input
                  type={showAuthPassword ? 'text' : 'password'}
                  required
                  minLength={isClaimMode ? 8 : 1}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder={isClaimMode ? 'Create a strong password' : 'Enter password'}
                  className="w-full border border-[#262626] bg-[#1a1a1a] px-3.5 py-2.5 pr-10 text-sm text-[#f2efe9] placeholder:text-[#8a8a8a] focus:border-[#c9a45c] focus:outline-none min-h-[42px]"
                />
                <button
                  type="button"
                  onClick={() => setShowAuthPassword((v) => !v)}
                  aria-label={showAuthPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8a8a8a] hover:text-[#f2efe9] cursor-pointer"
                >
                  {showAuthPassword ? <EyeOff className="h-4 w-4"/> : <Eye className="h-4 w-4"/>}
                </button>
              </div>
            </div>
            <Button type="submit" className="w-full uppercase tracking-[0.12em]" disabled={authSubmitting}>
              {authSubmitting ? 'Authenticating...' : isClaimMode ? 'Save & Open Admin Panel' : 'Enter Admin Console'}
            </Button>
          </form>
          {needsClaim && envPasscodeSet && (
            <button
              type="button"
              onClick={() => {
                setAuthError('');
                setForceLoginMode((v) => !v);
              }}
              className="w-full text-xs text-[#c9a45c] underline underline-offset-4 hover:opacity-80 cursor-pointer"
            >
              {forceLoginMode ? '← Set up new Owner Name & Password instead' : 'Sign in with environment passcode instead'}
            </button>
          )}
          <button type="button" onClick={() => navigate('/')} className="w-full text-xs text-[#8a8a8a] hover:text-[#f2efe9] cursor-pointer">
            ← Return to Storefront
          </button>
        </div>
      </div>
    );
  }

  const pendingPaymentsTotal =
    tab === 'payments'
      ? pendingPayments.length
      : Number(dashData?.metrics?.pendingPayments ?? pendingPayments.length ?? 0);

  const navItems: Array<{ id: AdminTab; label: string; icon: any; badge?: number }> = [
    { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
    { id: 'payments', label: 'Pending Payments', icon: CreditCard, badge: pendingPaymentsTotal || undefined },
    { id: 'orders', label: 'Orders & Returns', icon: ShoppingCart },
    { id: 'products', label: 'Products', icon: Package },
    { id: 'inventory', label: 'Inventory', icon: Warehouse },
    { id: 'collections', label: 'Collections', icon: Layers },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'discounts', label: 'Discounts', icon: Percent },
    { id: 'reviews', label: 'Reviews', icon: MessageSquare },
    { id: 'marketing', label: 'Marketing', icon: Mail },
    { id: 'theme', label: 'Theme Customizer', icon: Palette },
    ...(staff.role === 'owner' || staff.role === 'manager'
      ? [{ id: 'ai-editor' as AdminTab, label: 'AI Website Editor', icon: Sparkles }]
      : []),
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  // Product Form Helpers
  const openNewProduct = () => {
    const suffix = Date.now().toString().slice(-4);
    setEditingProduct({
      title: '',
      slug: '',
      description: '',
      vendor: 'Outfits By KD',
      product_type: 'Kurtas',
      tags: ['summer'],
      status: 'active',
      seo_title: '',
      seo_description: '',
      fit_note: '',
      care_instructions: '',
      image_fit: 'cover',
      is_featured: true,
      is_new: true,
      selling_price: '',
      original_price: '',
      images: [{ url: '/src/assets/images/product_kurta_ivory_1796040730669.jpg', alt_text: '', focal_x: 50, focal_y: 0 }],
      options: [
        { name: 'Size', values: ['S', 'M', 'L'] },
        { name: 'Color', values: ['Ivory'] },
      ],
      variants: [
        { sku: `KD-${suffix}-S`, price: '', compare_at_price: '', cost: '', stock_quantity: 10, weight: 0.5, option1: 'S', option2: 'Ivory' },
        { sku: `KD-${suffix}-M`, price: '', compare_at_price: '', cost: '', stock_quantity: 10, weight: 0.5, option1: 'M', option2: 'Ivory' },
        { sku: `KD-${suffix}-L`, price: '', compare_at_price: '', cost: '', stock_quantity: 10, weight: 0.5, option1: 'L', option2: 'Ivory' },
      ],
    });
  };

  const regenerateVariantMatrix = () => {
    if (!editingProduct) return;
    const o1Vals = editingProduct.options[0]?.values || ['Default'];
    const o2Vals = editingProduct.options[1]?.values || [null];
    const parsedSelling = Number(editingProduct.selling_price);
    const firstVarPrice = Number(editingProduct.variants[0]?.price);
    const basePrice = parsedSelling > 0 ? parsedSelling : firstVarPrice > 0 ? firstVarPrice : '';
    const parsedOriginal = Number(editingProduct.original_price);
    const baseCompare =
      basePrice && parsedOriginal > Number(basePrice) ? parsedOriginal : '';
    const baseSlug = (editingProduct.slug || 'ITEM').slice(0, 6).toUpperCase();
    const matrix: any[] = [];
    o1Vals.forEach((v1: string) => {
      o2Vals.forEach((v2: string | null) => {
        const existing = editingProduct.variants.find((vr: any) => vr.option1 === v1 && vr.option2 === v2);
        matrix.push(
          existing || {
            sku: `${baseSlug}-${v1}${v2 ? '-' + v2.slice(0, 3).toUpperCase() : ''}`,
            price: basePrice,
            compare_at_price: baseCompare,
            cost: basePrice ? Math.round(Number(basePrice) * 0.5) : '',
            stock_quantity: 10,
            weight: 0.5,
            option1: v1,
            option2: v2,
          }
        );
      });
    });
    setEditingProduct({ ...editingProduct, variants: matrix });
  };

  const currentNavLabel = navItems.find((n) => n.id === tab)?.label || tab;

  const isAiEditorTab = tab === 'ai-editor';

  return (
    <div className={isAiEditorTab ? 'h-[100dvh] overflow-hidden flex bg-[#0a0a0a] text-[#f2efe9]' : 'min-h-screen flex bg-[#0a0a0a] text-[#f2efe9]'}>
      {/* Left Sidebar */}
      <aside className="w-60 shrink-0 border-r border-[#262626] bg-[#121212] hidden md:flex flex-col justify-between no-print overflow-y-auto">
        <div className="py-5 space-y-6">
          <div className="px-4 space-y-2 border-b border-[#262626] pb-4">
            <div className="flex items-center gap-2.5">
              <span className="keep-round flex h-8 w-8 shrink-0 items-center justify-center border border-[#c9a45c] bg-[#131313] font-display text-xs font-semibold tracking-wider text-[#c9a45c]">
                KD
              </span>
              <div className="min-w-0">
                <p className="font-display text-sm font-semibold tracking-[0.1em] text-[#f2efe9] truncate">
                  {settings?.logo_text || 'OUTFITS BY KD'}
                </p>
                <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-[#c9a45c]">ADMIN</p>
              </div>
            </div>
            <p className="text-[11px] text-[#8a8a8a] capitalize truncate pl-0.5">{staff.role} · {staff.name}</p>
          </div>
          <nav className="space-y-0.5 px-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-[11px] font-medium uppercase tracking-[0.12em] border-l-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-[#c9a45c] bg-[#1a1a1a] text-[#c9a45c]'
                      : 'border-transparent text-[#8a8a8a] hover:bg-[#1a1a1a] hover:text-[#f2efe9]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="h-3.5 w-3.5 shrink-0"/>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge ? (
                    <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-[#c9a45c]/15 text-[#c9a45c] border border-[#c9a45c]/30">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#262626] space-y-2">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex w-full items-center justify-center gap-2 border border-[#262626] bg-transparent px-3 py-2 text-[11px] font-medium uppercase tracking-[0.1em] text-[#f2efe9] hover:border-[#c9a45c] hover:text-[#c9a45c] transition-colors cursor-pointer"
          >
            <Store className="h-3.5 w-3.5"/>
            <span>View Live Store</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              await apiFetch('/api/admin/auth/logout', { method: 'POST', authScope: 'admin' });
              try {
                window.sessionStorage.removeItem('obkd_ai_session_messages');
                window.sessionStorage.removeItem('obkd_ai_session_history');
              } catch {
                // ignore storage access errors
              }
              setAdminMemoryToken(null);
              setStaff(null);
            }}
            className="flex w-full items-center justify-center gap-2 px-3 py-2 text-[11px] font-medium uppercase tracking-[0.1em] text-[#8a8a8a] hover:text-[#e5534b] hover:bg-[#e5534b]/12 transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5"/>
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className={isAiEditorTab ? 'flex-1 min-w-0 min-h-0 flex flex-col bg-[#0a0a0a]' : 'flex-1 min-w-0 flex flex-col bg-[#0a0a0a]'}>
        {/* Topbar matching Storefront Header Height */}
        <header className="h-[64px] md:h-14 shrink-0 flex items-center justify-between gap-3 border-b border-[#262626] bg-[#0a0a0a] px-4 md:px-6 no-print sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <select
              value={tab}
              onChange={(e) => setTab(e.target.value as AdminTab)}
              aria-label="Admin section"
              className="md:hidden border border-[#262626] bg-[#1a1a1a] px-2.5 py-1.5 text-xs font-medium text-[#f2efe9] focus:border-[#c9a45c] focus:outline-none"
            >
              {navItems.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.label}
                </option>
              ))}
            </select>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-[#8a8a8a] truncate">
              <span>Admin</span>
              <span className="text-[#262626]">/</span>
              <strong className="font-medium text-[#f2efe9]">{currentNavLabel}</strong>
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (tab === 'orders') {
                  setOrderSearch(topbarSearch);
                } else {
                  setProductSearch(topbarSearch);
                  if (tab !== 'products') setTab('products');
                }
              }}
              className="relative hidden sm:block"
            >
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#8a8a8a]" />
              <input
                type="search"
                value={tab === 'orders' ? orderSearch : tab === 'products' ? productSearch : topbarSearch}
                onChange={(e) => {
                  const val = e.target.value;
                  setTopbarSearch(val);
                  if (tab === 'orders') setOrderSearch(val);
                  if (tab === 'products') setProductSearch(val);
                }}
                placeholder={tab === 'orders' ? 'Search orders...' : 'Search products...'}
                className="w-44 lg:w-56 border border-[#262626] bg-[#1a1a1a] pl-8 pr-3 py-1.5 text-xs text-[#f2efe9] placeholder:text-[#8a8a8a] focus:border-[#c9a45c] focus:outline-none"
              />
            </form>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#8a8a8a] hover:text-[#c9a45c] transition-colors cursor-pointer"
            >
              Storefront ↗
            </button>
            <button
              type="button"
              onClick={() => setTab('settings')}
              title={`${staff.name} (${staff.role})`}
              aria-label="Admin profile settings"
              className="keep-round flex h-8 w-8 shrink-0 items-center justify-center border border-[#c9a45c]/60 bg-[#1a1a1a] font-display text-xs font-semibold text-[#c9a45c] hover:bg-[#c9a45c] hover:text-[#0a0a0a] transition-colors cursor-pointer"
            >
              {(staff.name || 'A').trim().slice(0, 1).toUpperCase()}
            </button>
          </div>
        </header>

        <div className={isAiEditorTab ? 'flex-1 min-h-0 flex flex-col w-full max-w-[1440px] px-2 sm:px-6 pt-2 sm:pt-4 pb-0' : 'p-4 sm:p-6 space-y-6 max-w-[1280px] w-full'}>
          {/* 1. DASHBOARD & ANALYTICS */}
          {tab === 'dashboard' && !dashData && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} className="h-24 w-full bg-[#121212] border border-[#262626]" />
                ))}
              </div>
              <Skeleton className="h-64 w-full bg-[#121212] border border-[#262626]" />
            </div>
          )}
          {tab === 'dashboard' && dashData && (
            <div className="space-y-6">
              <AdminSectionHeading
                eyebrow="Merchant Overview"
                title="Store Overview & Analytics"
                right={
                  <Tabs
                    tabs={[
                      { id: 'today', label: 'Today' },
                      { id: '7d', label: '7 Days' },
                      { id: '30d', label: '30 Days' },
                      { id: 'all', label: 'All Time' },
                    ]}
                    active={dateRange}
                    onChange={(v) => setDateRange(v as any)}
                  />
                }
              />

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Total Revenue', val: formatMoney(dashData.metrics.revenue, 'PKR') },
                  { label: 'Orders', val: String(dashData.metrics.ordersCount) },
                  { label: 'Average Order Value', val: formatMoney(dashData.metrics.aov, 'PKR') },
                  { label: 'Abandoned Carts', val: String(dashData.metrics.abandonedCount) },
                ].map((kpi) => (
                  <div key={kpi.label} className="border border-[#262626] bg-[#121212] p-5 space-y-1.5">
                    <p className="text-[11px] uppercase tracking-[0.12em] text-[#8a8a8a]">{kpi.label}</p>
                    <p className="text-2xl font-semibold text-[#f2efe9] tabular-nums">{kpi.val}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Sales Over Time Chart */}
                <div className="lg:col-span-7 border border-[#262626] bg-[#121212] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-[#f2efe9]">Revenue Over Time</h2>
                    <span className="text-xs text-[#8a8a8a] tabular-nums">
                      New vs Returning: {dashData.metrics.newCustomers} / {dashData.metrics.returningCustomers}
                    </span>
                  </div>
                  {dashData.salesByDay.length === 0 ? (
                    <p className="text-xs text-[#8a8a8a] py-8 text-center">No sales recorded in this range.</p>
                  ) : (
                    <div className="flex items-end gap-2 h-44 pt-4">
                      {(() => {
                        const maxRev = Math.max(...dashData.salesByDay.map((d: any) => d.revenue), 1);
                        return dashData.salesByDay.map((d: any) => (
                          <div key={d.day} className="flex-1 flex flex-col items-center gap-1.5 min-w-[28px]">
                            <div
                              className="w-full bg-[#c9a45c] hover:bg-[#f2efe9] transition-colors"
                              style={{ height: `${Math.max(10, Math.round((d.revenue / maxRev) * 130))}px` }}
                              title={`${d.day}: Rs. ${d.revenue.toLocaleString()}`}
                            />
                            <span className="text-[10px] font-mono text-[#8a8a8a]">{d.day.slice(5)}</span>
                          </div>
                        ));
                      })()}
                    </div>
                  )}
                </div>

                {/* City-wise Pakistan Sales */}
                <div className="lg:col-span-5 border border-[#262626] bg-[#121212] p-5 space-y-4">
                  <h2 className="text-sm font-semibold text-[#f2efe9]">Sales by Pakistani City</h2>
                  <div className="space-y-2.5 text-xs">
                    {dashData.citySales.map((c: any) => (
                      <div key={c.city} className="flex items-center justify-between border-b border-[#262626] pb-2">
                        <span className="font-medium text-[#f2efe9]">{c.city} ({c.orders})</span>
                        <span className="font-mono tabular-nums text-[#c9a45c]">{formatMoney(c.revenue, 'PKR')}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Low Stock Alerts */}
                <div className="border border-[#262626] bg-[#121212] p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-[#f2efe9]">Low Stock Alerts</h2>
                  {dashData.lowStockVariants.length === 0 ? (
                    <p className="text-xs text-[#8a8a8a]">All variants are well stocked.</p>
                  ) : (
                    <div className="divide-y divide-[#262626] text-xs">
                      {dashData.lowStockVariants.map((v: any) => (
                        <div key={v.id} className="py-2 flex items-center justify-between">
                          <div>
                            <p className="font-medium text-[#f2efe9]">{v.product_title}</p>
                            <p className="text-[#8a8a8a] font-mono">{v.sku} · {v.option1} {v.option2}</p>
                          </div>
                          <Badge tone={v.stock_quantity === 0 ? 'danger' : 'warning'}>
                            {v.stock_quantity} left
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Top Products */}
                <div className="border border-[#262626] bg-[#121212] p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-[#f2efe9]">Top Selling Pieces</h2>
                  <div className="divide-y divide-[#262626] text-xs">
                    {dashData.topProducts.map((tp: any) => (
                      <div key={tp.product_id} className="py-2 flex items-center justify-between">
                        <span className="text-[#f2efe9]">{tp.title} ({tp.units_sold} sold)</span>
                        <span className="font-mono font-semibold tabular-nums text-[#c9a45c]">{formatMoney(tp.revenue, 'PKR')}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 1b. PENDING PAYMENTS VERIFICATION QUEUE */}
          {tab === 'payments' && (
            <div className="space-y-6">
              <AdminSectionHeading
                eyebrow="Payment Operations"
                title={`Pending Payments (${pendingPayments.length})`}
                right={
                  <Button size="sm" variant="outline" onClick={loadTab}>
                    Refresh Queue
                  </Button>
                }
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="border border-[#262626] bg-[#121212] p-4 space-y-1">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-[#8a8a8a]">Awaiting Verification</p>
                  <p className="font-display text-2xl font-semibold text-[#c9a45c] tabular-nums">{pendingCounts.awaitingVerification}</p>
                </div>
                <div className="border border-[#262626] bg-[#121212] p-4 space-y-1">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-[#8a8a8a]">Pending Customer Transfer</p>
                  <p className="font-display text-2xl font-semibold text-[#f2efe9] tabular-nums">{pendingCounts.pending}</p>
                </div>
                <div className="border border-[#262626] bg-[#121212] p-4 space-y-1">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-[#8a8a8a]">Failed / Rejected</p>
                  <p className="font-display text-2xl font-semibold text-[#e5534b] tabular-nums">{pendingCounts.failed}</p>
                </div>
              </div>

              {pendingPayments.length === 0 ? (
                <div className="border border-[#262626] bg-[#121212] p-10 text-center space-y-2">
                  <ShieldCheck className="h-8 w-8 text-[#3fb97a] mx-auto" />
                  <p className="text-sm font-medium text-[#f2efe9]">All Payments Verified</p>
                  <p className="text-xs text-[#8a8a8a]">No pending bank transfer proofs or unpaid gateway orders in the queue.</p>
                </div>
              ) : (
                <div className="overflow-x-auto border border-[#262626] bg-[#121212]">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="border-b border-[#262626] bg-[#1a1a1a] text-[11px] uppercase tracking-[0.1em] text-[#8a8a8a]">
                      <tr>
                        <th className="p-3">Order</th>
                        <th className="p-3">Customer</th>
                        <th className="p-3">Amount</th>
                        <th className="p-3">Transaction ID & Status</th>
                        <th className="p-3">Screenshot</th>
                        <th className="p-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#262626] bg-[#121212]">
                      {pendingPayments.map((o) => {
                        const meta = getPaymentStatusMeta(o.payment_status, o.payment_method);
                        return (
                          <tr key={o.id} className="hover:bg-[#1a1a1a] transition-colors align-top">
                            <td className="p-3 space-y-1">
                              <p className="font-mono font-semibold text-[#f2efe9]">{o.order_number}</p>
                              <p className="text-[11px] uppercase text-[#8a8a8a]">{o.payment_method}</p>
                              {o.payment_deadline && (
                                <p className="text-[10px] text-[#8a8a8a] flex items-center gap-1">
                                  <Clock className="h-3 w-3 text-[#c9a45c]" />
                                  Due {new Date(o.payment_deadline).toLocaleString()}
                                </p>
                              )}
                            </td>
                            <td className="p-3 space-y-0.5">
                              <p className="font-medium text-[#f2efe9]">{o.shipping_address?.name || o.email}</p>
                              <p className="text-[#8a8a8a]">{o.phone}</p>
                              <p className="text-[#8a8a8a]">{o.shipping_address?.city}</p>
                            </td>
                            <td className="p-3 font-semibold text-[#f2efe9]">{formatMoney(o.total, 'PKR')}</td>
                            <td className="p-3 space-y-1.5">
                              <Badge tone={meta.tone}>{meta.label}</Badge>
                              <p className="font-mono text-[#f2efe9]">
                                {o.payment_reference || o.gateway_transaction_id || 'Not submitted yet'}
                              </p>
                              {o.payment_rejected_reason && (
                                <p className="text-[11px] text-[#e5534b]">Rejected: {o.payment_rejected_reason}</p>
                              )}
                            </td>
                            <td className="p-3">
                              {o.payment_proof_signed_url ? (
                                <button
                                  type="button"
                                  onClick={() => setProofPreviewUrl(o.payment_proof_signed_url || null)}
                                  className="group border border-[#262626] bg-[#0a0a0a] p-1 hover:border-[#c9a45c] cursor-pointer text-left"
                                >
                                  <img
                                    src={o.payment_proof_signed_url}
                                    alt={`Receipt ${o.order_number}`}
                                    loading="lazy"
                                    decoding="async"
                                    className="h-14 w-14 object-cover"
                                  />
                                  <span className="block text-[10px] text-[#c9a45c] text-center mt-0.5">View</span>
                                </button>
                              ) : (
                                <span className="text-[#8a8a8a]">No screenshot</span>
                              )}
                            </td>
                            <td className="p-3 text-right">
                              <div className="inline-flex flex-wrap justify-end gap-2">
                                <Button
                                  size="sm"
                                  onClick={() => setApprovingOrder(o)}
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Mark as Paid</span>
                                </Button>
                                <Button
                                  size="sm"
                                  variant="danger"
                                  onClick={() => {
                                    setRejectReason('');
                                    setRejectingOrder(o);
                                  }}
                                >
                                  Reject
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={async () => {
                                    try {
                                      await apiFetch(`/api/admin/payments/${o.id}/remind`, {
                                        method: 'POST',
                                        authScope: 'admin',
                                      });
                                      showToast(`Payment reminder logged for ${o.order_number}`, 'success');
                                      loadTab();
                                    } catch (err: any) {
                                      showToast(err.message, 'error');
                                    }
                                  }}
                                >
                                  Remind
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* 2. ORDERS & RETURNS */}
          {tab === 'orders' && (
            <div className="space-y-6">
              <AdminSectionHeading
                eyebrow="Fulfillment Desk"
                title="Orders & Returns"
                right={
                  <>
                    <input
                      type="text"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Search #, email, city..."
                      className="border border-[#262626] bg-[#1a1a1a] px-3 py-1.5 text-xs text-[#f2efe9] placeholder:text-[#8a8a8a] focus:border-[#c9a45c] focus:outline-none min-h-[36px]"
                    />
                    <select
                      value={orderStatusFilter}
                      onChange={(e) => setOrderStatusFilter(e.target.value)}
                      className="border border-[#262626] bg-[#1a1a1a] px-2.5 py-1.5 text-xs text-[#f2efe9] focus:border-[#c9a45c] focus:outline-none min-h-[36px]"
                    >
                      <option value="">All Statuses</option>
                      {['placed', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'].map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <a
                      href="/api/admin/orders/export/csv"
                      className="inline-flex items-center gap-1.5 border border-[#262626] bg-transparent px-3 py-1.5 min-h-[36px] text-xs font-medium text-[#f2efe9] hover:border-[#c9a45c] hover:text-[#c9a45c] transition-colors"
                    >
                      <Download className="h-3.5 w-3.5"/>
                      Export CSV
                    </a>
                  </>
                }
              />

              {selectedOrderIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-3 border border-[#262626] bg-[#1a1a1a] px-4 py-2.5 text-xs text-[#f2efe9]">
                  <span className="font-medium text-[#c9a45c]">{selectedOrderIds.length} selected</span>
                  {['confirmed', 'packed', 'shipped', 'delivered'].map((st) => (
                    <Button
                      key={st}
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        await apiFetch('/api/admin/orders/bulk', {
                          method: 'POST',
                          authScope: 'admin',
                          body: JSON.stringify({ ids: selectedOrderIds, order_status: st }),
                        });
                        setSelectedOrderIds([]);
                        loadTab();
                        showToast(`Updated orders to ${st}`, 'success');
                      }}
                    >
                      Mark {st}
                    </Button>
                  ))}
                </div>
              )}

              <div className="overflow-x-auto border border-[#262626] bg-[#121212]">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-[#262626] bg-[#1a1a1a] text-[11px] uppercase tracking-[0.1em] text-[#8a8a8a]">
                    <tr>
                      <th className="p-3 w-8">
                        <input
                          type="checkbox"
                          checked={selectedOrderIds.length === orders.length && orders.length > 0}
                          onChange={(e) => setSelectedOrderIds(e.target.checked ? orders.map((o) => o.id) : [])}
                          className="accent-[#c9a45c]"
                        />
                      </th>
                      <th className="p-3">Order</th>
                      <th className="p-3">Customer</th>
                      <th className="p-3">City</th>
                      <th className="p-3">Payment</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Total</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#262626] bg-[#121212]">
                    {orders.map((o) => (
                      <tr key={o.id} className="hover:bg-[#1a1a1a] transition-colors">
                        <td className="p-3">
                          <input
                            type="checkbox"
                            checked={selectedOrderIds.includes(o.id)}
                            onChange={(e) =>
                              setSelectedOrderIds((prev) =>
                                e.target.checked ? [...prev, o.id] : prev.filter((id) => id !== o.id)
                              )
                            }
                            className="accent-[#c9a45c]"
                          />
                        </td>
                        <td className="p-3 font-mono font-semibold text-[#f2efe9]">{o.order_number}</td>
                        <td className="p-3">
                          <p className="font-medium text-[#f2efe9]">{o.shipping_address?.name || o.email}</p>
                          <p className="text-[#8a8a8a]">{o.phone}</p>
                        </td>
                        <td className="p-3 text-[#f2efe9]">{o.shipping_address?.city}</td>
                        <td className="p-3">
                          <p className="uppercase text-[#8a8a8a] text-[10px]">{o.payment_method}</p>
                          <Badge tone={getPaymentStatusMeta(o.payment_status, o.payment_method).tone}>
                            {getPaymentStatusMeta(o.payment_status, o.payment_method).label}
                          </Badge>
                        </td>
                        <td className="p-3">
                          <Badge tone={o.order_status === 'delivered' ? 'success' : o.order_status === 'cancelled' ? 'danger' : 'accent'}>
                            {o.order_status}
                          </Badge>
                        </td>
                        <td className="p-3 text-right font-semibold text-[#f2efe9]">{formatMoney(o.total, 'PKR')}</td>
                        <td className="p-3 text-right">
                          <Button size="sm" variant="outline" onClick={() => setActiveOrder(o)}>
                            Manage
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Returns Queue */}
              {returnsList.length > 0 && (
                <div className="border border-[#262626] bg-[#121212] p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-[#f2efe9]">Return & Refund Requests</h2>
                  <div className="divide-y divide-[#262626] text-xs">
                    {returnsList.map((r) => (
                      <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <p className="font-mono font-semibold text-[#f2efe9]">{r.order_number} · {r.customer_email}</p>
                          <p className="text-[#8a8a8a]">{r.reason} · Refund Est: {formatMoney(r.refund_amount, 'PKR')}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge>{r.status}</Badge>
                          {r.status === 'requested' && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={async () => {
                                  await apiFetch(`/api/admin/returns/${r.id}`, {
                                    method: 'PATCH',
                                    authScope: 'admin',
                                    body: JSON.stringify({ status: 'approved' }),
                                  });
                                  loadTab();
                                }}
                              >
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={async () => {
                                  try {
                                    await apiFetch(`/api/admin/returns/${r.id}`, {
                                      method: 'PATCH',
                                      authScope: 'admin',
                                      body: JSON.stringify({ status: 'refunded', refund_to_credit: true }),
                                    });
                                    showToast('Credited customer Store Credit wallet', 'success');
                                    loadTab();
                                  } catch (err: any) {
                                    showToast(err.message, 'error');
                                  }
                                }}
                              >
                                Refund to Credit
                              </Button>
                              <Button
                                size="sm"
                                className="uppercase tracking-[0.08em]"
                                onClick={async () => {
                                  await apiFetch(`/api/admin/returns/${r.id}`, {
                                    method: 'PATCH',
                                    authScope: 'admin',
                                    body: JSON.stringify({ status: 'refunded' }),
                                  });
                                  loadTab();
                                }}
                              >
                                Mark Refunded
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 3. PRODUCTS */}
          {tab === 'products' && (
            <div className="space-y-5">
              <AdminSectionHeading
                eyebrow="Catalog & Editions"
                title={`Products (${products.length})`}
                right={
                  <>
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => {
                        setProductSearch(e.target.value);
                        setProductPage(1);
                      }}
                      placeholder="Filter products..."
                      className="border border-[#262626] bg-[#1a1a1a] px-3 py-1.5 text-xs text-[#f2efe9] placeholder:text-[#8a8a8a] focus:border-[#c9a45c] focus:outline-none min-h-[36px]"
                    />
                    <Button size="sm" variant="outline" onClick={() => setCsvImportOpen(true)}>
                      <Upload className="h-3.5 w-3.5"/>
                      Import CSV
                    </Button>
                    <a
                      href="/api/admin/products/export/csv"
                      className="inline-flex items-center gap-1.5 border border-[#262626] bg-transparent px-3 py-1.5 min-h-[36px] text-xs font-medium text-[#f2efe9] hover:border-[#c9a45c] hover:text-[#c9a45c] transition-colors"
                    >
                      <Download className="h-3.5 w-3.5"/>
                      Export
                    </a>
                    <Button size="sm" className="uppercase tracking-[0.08em]" onClick={openNewProduct}>
                      <Plus className="h-3.5 w-3.5"/>
                      Add Product
                    </Button>
                  </>
                }
              />

              {selectedProductIds.length > 0 && (
                <div className="flex items-center gap-2 border border-[#262626] bg-[#1a1a1a] px-4 py-2 text-xs text-[#f2efe9]">
                  <span className="text-[#c9a45c] font-medium">{selectedProductIds.length} selected</span>
                  {(['active', 'draft', 'archived'] as const).map((act) => (
                    <Button
                      key={act}
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        await apiFetch('/api/admin/products/bulk', {
                          method: 'POST',
                          authScope: 'admin',
                          body: JSON.stringify({ ids: selectedProductIds, action: act }),
                        });
                        setSelectedProductIds([]);
                        loadTab();
                      }}
                    >
                      Set {act}
                    </Button>
                  ))}
                </div>
              )}

              <div className="overflow-x-auto border border-[#262626] bg-[#121212]">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-[#262626] bg-[#1a1a1a] text-[11px] uppercase tracking-[0.1em] text-[#8a8a8a]">
                    <tr>
                      <th className="p-3 w-8">
                        <input
                          type="checkbox"
                          checked={selectedProductIds.length === products.length && products.length > 0}
                          onChange={(e) => setSelectedProductIds(e.target.checked ? products.map((p) => p.id) : [])}
                          className="accent-[#c9a45c]"
                        />
                      </th>
                      <th className="p-3">Product</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Inventory</th>
                      <th className="p-3">Price</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#262626] bg-[#121212]">
                    {(() => {
                      const filtered = products.filter((p) =>
                        p.title.toLowerCase().includes(productSearch.toLowerCase())
                      );
                      const pageSize = 12;
                      const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
                      const safePage = Math.min(productPage, totalPages);
                      return filtered.slice((safePage - 1) * pageSize, safePage * pageSize).map((p) => {
                        const totalStock = p.variants.reduce((s, v) => s + v.stock_quantity, 0);
                        return (
                          <tr key={p.id} className="hover:bg-[#1a1a1a] transition-colors">
                            <td className="p-3">
                              <input
                                type="checkbox"
                                checked={selectedProductIds.includes(p.id)}
                                onChange={(e) =>
                                  setSelectedProductIds((prev) =>
                                    e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id)
                                  )
                                }
                                className="accent-[#c9a45c]"
                              />
                            </td>
                            <td className="p-3 flex items-center gap-3">
                              <ProductImage src={p.images[0]?.url} alt={p.title} className="h-10 w-10 border border-[#262626] shrink-0"/>
                              <div>
                                <p className="font-semibold text-[#f2efe9]">{p.title}</p>
                                <p className="text-[#8a8a8a]">{p.vendor} · {p.variants.length} variant(s)</p>
                              </div>
                            </td>
                            <td className="p-3">
                              <Badge tone={p.status === 'active' ? 'success' : p.status === 'draft' ? 'warning' : 'neutral'}>{p.status}</Badge>
                            </td>
                            <td className="p-3 text-[#f2efe9]">{totalStock} in stock</td>
                            <td className="p-3 font-medium text-[#c9a45c]">{formatMoney(p.variants[0]?.price || 0, 'PKR')}</td>
                            <td className="p-3 text-right space-x-2.5">
                              <button
                                type="button"
                                onClick={() => {
                                  const cloned = JSON.parse(JSON.stringify(p));
                                  const firstPrice = Number(cloned.variants?.[0]?.price || 0);
                                  const firstCompare = Number(cloned.variants?.[0]?.compare_at_price || 0);
                                  cloned.image_fit = cloned.image_fit === 'contain' ? 'contain' : 'cover';
                                  cloned.images = (cloned.images || []).map((im: any) => ({
                                    ...im,
                                    focal_x: im.focal_x ?? 50,
                                    focal_y: im.focal_y ?? 0,
                                  }));
                                  cloned.selling_price = firstPrice > 0 ? String(firstPrice) : '';
                                  cloned.original_price = firstCompare > firstPrice ? String(firstCompare) : '';
                                  cloned.variants = (cloned.variants || []).map((vr: any) => {
                                    const vp = Number(vr.price || 0);
                                    const vc = Number(vr.compare_at_price || 0);
                                    return {
                                      ...vr,
                                      price: vp > 0 ? vp : '',
                                      compare_at_price: vc > vp ? vc : '',
                                    };
                                  });
                                  setEditingProduct(cloned);
                                }}
                                className="text-[#c9a45c] font-medium uppercase tracking-[0.08em] hover:underline cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiFetch(`/api/admin/products/${p.id}/duplicate`, { method: 'POST', authScope: 'admin' });
                                  loadTab();
                                  showToast('Product duplicated', 'success');
                                }}
                                className="text-[#8a8a8a] hover:text-[#f2efe9] cursor-pointer"
                                title="Duplicate"
                              >
                                <Copy className="h-3.5 w-3.5 inline"/>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingProduct(p)}
                                className="text-[#e5534b] hover:opacity-80 cursor-pointer"
                                title="Delete"
                                aria-label={`Delete ${p.title}`}
                              >
                                <Trash2 className="h-3.5 w-3.5 inline"/>
                              </button>
                            </td>
                          </tr>
                        );
                      });
                    })()}
                  </tbody>
                </table>
              </div>

              {(() => {
                const filteredCount = products.filter((p) =>
                  p.title.toLowerCase().includes(productSearch.toLowerCase())
                ).length;
                const totalPages = Math.max(1, Math.ceil(filteredCount / 12));
                const safePage = Math.min(productPage, totalPages);
                if (totalPages <= 1) return null;
                return (
                  <div className="flex items-center justify-between text-xs text-[#8a8a8a] pt-1">
                    <span className="tabular-nums">
                      Showing {(safePage - 1) * 12 + 1}–{Math.min(safePage * 12, filteredCount)} of {filteredCount} products
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={safePage <= 1}
                        onClick={() => setProductPage((prev) => Math.max(1, prev - 1))}
                      >
                        Prev
                      </Button>
                      <span className="px-2 tabular-nums text-[#f2efe9]">
                        {safePage} / {totalPages}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={safePage >= totalPages}
                        onClick={() => setProductPage((prev) => Math.min(totalPages, prev + 1))}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* 4. INVENTORY */}
          {tab === 'inventory' && (
            <div className="space-y-6">
              <AdminSectionHeading eyebrow="Stock Control" title="Inventory Matrix" />
              <div className="overflow-x-auto border border-[#262626] bg-[#121212]">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-[#262626] bg-[#1a1a1a] text-[11px] uppercase tracking-[0.1em] text-[#8a8a8a]">
                    <tr>
                      <th className="p-3">SKU</th>
                      <th className="p-3">Product & Variant</th>
                      <th className="p-3">Available</th>
                      <th className="p-3">Adjust Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#262626] bg-[#121212]">
                    {inventoryItems.map((it) => (
                      <tr key={it.id} className="hover:bg-[#1a1a1a] transition-colors">
                        <td className="p-3 font-mono text-[#c9a45c]">{it.sku}</td>
                        <td className="p-3 text-[#f2efe9]">
                          <span className="font-medium">{it.product_title}</span> · <span className="text-[#8a8a8a]">{it.option1} {it.option2}</span>
                        </td>
                        <td className="p-3">
                          <Badge tone={it.stock_quantity === 0 ? 'danger' : it.stock_quantity <= 5 ? 'warning' : 'success'}>{it.stock_quantity}</Badge>
                        </td>
                        <td className="p-3">
                          <input
                            type="number"
                            defaultValue={it.stock_quantity}
                            min={0}
                            onBlur={async (e) => {
                              const next = Number(e.target.value);
                              if (next === it.stock_quantity) return;
                              await apiFetch(`/api/admin/inventory/${it.id}`, {
                                method: 'PATCH',
                                authScope: 'admin',
                                body: JSON.stringify({ stock_quantity: next, reason: 'inline_inventory_edit' }),
                              });
                              showToast(`Updated ${it.sku} stock to ${next}`, 'success');
                              loadTab();
                            }}
                            className="w-20 border border-[#262626] bg-[#1a1a1a] px-2 py-1 text-xs text-[#f2efe9] focus:border-[#c9a45c] focus:outline-none"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="border border-[#262626] bg-[#121212] p-5 space-y-3">
                <h2 className="text-sm font-semibold text-[#f2efe9]">Recent Stock History</h2>
                <div className="divide-y divide-[#262626] text-xs tabular-nums">
                  {stockHistory.map((h) => (
                    <div key={h.id} className="py-2 flex justify-between">
                      <span className="text-[#f2efe9]">{h.product_title} ({h.sku}) · <span className="text-[#8a8a8a]">{h.reason}</span></span>
                      <span className="font-mono text-[#c9a45c]">
                        {h.previous_qty} → {h.new_qty} ({h.delta > 0 ? `+${h.delta}` : h.delta})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 5. COLLECTIONS */}
          {tab === 'collections' && (
            <div className="space-y-5">
              <AdminSectionHeading
                eyebrow="Curated Editions"
                title="Collections (Manual & Automatic)"
                right={
                  <Button
                    size="sm"
                    className="uppercase tracking-[0.08em]"
                    onClick={() =>
                      setEditingCollection({
                        title: '',
                        slug: '',
                        description: '',
                        image: '/src/assets/images/collection_summer_edit_1796040732728.jpg',
                        type: 'automatic',
                        rules: [{ field: 'price', operator: 'lt', value: 10000 }],
                        product_ids: [],
                      })
                    }
                  >
                    <Plus className="h-3.5 w-3.5"/>
                    New Collection
                  </Button>
                }
              />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {collectionsList.map((c) => (
                  <div key={c.id} className="border border-[#262626] bg-[#121212] p-5 flex items-start justify-between gap-4 hover:border-[#3A3A3A] transition-colors">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-sm text-[#f2efe9]">{c.title}</h3>
                        <Badge tone="accent">{c.type}</Badge>
                      </div>
                      <p className="text-xs text-[#8a8a8a]">{c.description}</p>
                      <p className="text-[11px] font-mono text-[#c9a45c]">/collections/{c.slug}</p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => setEditingCollection(c)}>
                      Edit
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 6. CUSTOMERS */}
          {tab === 'customers' && (
            <div className="space-y-5">
              <AdminSectionHeading
                eyebrow="Client Directory"
                title="Customers & Segments"
                right={
                  <Tabs
                    tabs={[
                      { id: 'all', label: 'All' },
                      { id: 'vip', label: 'VIP (Rs. 15k+)' },
                      { id: 'repeat', label: 'Repeat (2+ Orders)' },
                      { id: 'new', label: 'New' },
                    ]}
                    active={customerSegment}
                    onChange={(v) => setCustomerSegment(v as any)}
                  />
                }
              />
              <div className="overflow-x-auto border border-[#262626] bg-[#121212]">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-[#262626] bg-[#1a1a1a] text-[11px] uppercase tracking-[0.1em] text-[#8a8a8a]">
                    <tr>
                      <th className="p-3">Customer</th>
                      <th className="p-3">Phone</th>
                      <th className="p-3">Orders</th>
                      <th className="p-3">Total Spent</th>
                      <th className="p-3">Store Credit</th>
                      <th className="p-3">Tags</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#262626] bg-[#121212]">
                    {customersList
                      .filter((c) => {
                        if (customerSegment === 'vip') return c.total_spent >= 15000;
                        if (customerSegment === 'repeat') return c.orders_count >= 2;
                        if (customerSegment === 'new') return c.orders_count <= 1;
                        return true;
                      })
                      .map((c) => (
                        <tr key={c.id} className="hover:bg-[#1a1a1a] transition-colors">
                          <td className="p-3">
                            <p className="font-semibold text-[#f2efe9]">{c.name}</p>
                            <p className="text-[#8a8a8a]">{c.email}</p>
                          </td>
                          <td className="p-3 text-[#f2efe9]">{c.phone}</td>
                          <td className="p-3 text-[#f2efe9]">{c.orders_count}</td>
                          <td className="p-3 font-semibold text-[#f2efe9]">{formatMoney(c.total_spent, 'PKR')}</td>
                          <td className="p-3 font-mono text-[#3fb97a]">{formatMoney(c.store_credit || 0, 'PKR')}</td>
                          <td className="p-3 text-[#8a8a8a]">{(c.tags || []).join(', ') || '—'}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 7. DISCOUNTS & GIFT CARDS */}
          {tab === 'discounts' && (
            <div className="space-y-6">
              <AdminSectionHeading eyebrow="Promotions & Vouchers" title="Discounts & Gift Cards" />
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await apiFetch('/api/admin/discounts', {
                      method: 'POST',
                      authScope: 'admin',
                      body: JSON.stringify(newDiscount),
                    });
                    setNewDiscount({ code: '', type: 'percentage', value: 15, min_order: 3000, usage_limit: 100 });
                    loadTab();
                    showToast('Discount code created', 'success');
                  }}
                  className="lg:col-span-4 border border-[#262626] bg-[#121212] p-5 space-y-3"
                >
                  <h2 className="text-sm font-semibold text-[#f2efe9]">Create Discount Code</h2>
                  <Input
                    label="Code"
                    required
                    value={newDiscount.code}
                    onChange={(e) => setNewDiscount({ ...newDiscount, code: e.target.value.toUpperCase() })}
                    placeholder="SUMMER20"
                    className="!bg-[#1a1a1a]"
                  />
                  <div className="grid grid-cols-2 gap-3 items-end">
                    <div className="w-full space-y-1.5">
                      <label className="block text-xs font-medium text-[#8a8a8a] leading-5">Type</label>
                      <select
                        value={newDiscount.type}
                        onChange={(e) => setNewDiscount({ ...newDiscount, type: e.target.value })}
                        className="w-full border border-[#262626] bg-[#1a1a1a] px-3.5 py-2.5 text-sm text-[#f2efe9] min-h-[42px] focus:border-[#c9a45c] focus:outline-none"
                      >
                        <option value="percentage">Percentage (%)</option>
                        <option value="fixed">Fixed (Rs.)</option>
                        <option value="free_shipping">Free Shipping</option>
                        <option value="bogo">BOGO</option>
                      </select>
                    </div>
                    <Input
                      label="Value"
                      labelClassName="leading-5"
                      type="number"
                      value={newDiscount.value}
                      onChange={(e) => setNewDiscount({ ...newDiscount, value: Number(e.target.value) })}
                      className="!bg-[#1a1a1a]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label="Min Order (Rs.)"
                      type="number"
                      value={newDiscount.min_order}
                      onChange={(e) => setNewDiscount({ ...newDiscount, min_order: Number(e.target.value) })}
                      className="!bg-[#1a1a1a]"
                    />
                    <Input
                      label="Usage Limit"
                      type="number"
                      value={newDiscount.usage_limit}
                      onChange={(e) => setNewDiscount({ ...newDiscount, usage_limit: Number(e.target.value) })}
                      className="!bg-[#1a1a1a]"
                    />
                  </div>
                  <Button type="submit" className="w-full uppercase tracking-[0.1em]" size="sm">
                    Create Code
                  </Button>
                </form>

                <div className="lg:col-span-8 space-y-4">
                  <div className="border border-[#262626] bg-[#121212] overflow-hidden">
                    <table className="w-full text-left text-xs tabular-nums">
                      <thead className="border-b border-[#262626] bg-[#1a1a1a] text-[11px] uppercase tracking-[0.1em] text-[#8a8a8a]">
                        <tr>
                          <th className="p-3">Code</th>
                          <th className="p-3">Type</th>
                          <th className="p-3">Value</th>
                          <th className="p-3">Used</th>
                          <th className="p-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#262626] bg-[#121212]">
                        {discounts.map((d) => (
                          <tr key={d.id} className="hover:bg-[#1a1a1a] transition-colors">
                            <td className="p-3 font-mono font-semibold text-[#c9a45c]">{d.code}</td>
                            <td className="p-3 capitalize text-[#f2efe9]">{d.type}</td>
                            <td className="p-3 text-[#f2efe9]">{d.type === 'percentage' ? `${d.value}%` : formatMoney(d.value, 'PKR')}</td>
                            <td className="p-3 text-[#8a8a8a]">{d.used_count} / {d.usage_limit || '∞'}</td>
                            <td className="p-3">
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiFetch(`/api/admin/discounts/${d.id}`, {
                                    method: 'PATCH',
                                    authScope: 'admin',
                                    body: JSON.stringify({ is_active: !d.is_active }),
                                  });
                                  loadTab();
                                }}
                                className="cursor-pointer"
                              >
                                <Badge tone={d.is_active ? 'success' : 'neutral'}>{d.is_active ? 'Active' : 'Paused'}</Badge>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Gift Cards */}
                  <div className="border border-[#262626] bg-[#121212] p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-[#f2efe9]">Gift Cards</h3>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          value={newGiftBalance}
                          onChange={(e) => setNewGiftBalance(Number(e.target.value))}
                          className="w-24 border border-[#262626] bg-[#1a1a1a] px-2 py-1 text-xs text-[#f2efe9] focus:border-[#c9a45c] focus:outline-none min-h-[36px]"
                        />
                        <Button
                          size="sm"
                          className="uppercase tracking-[0.08em]"
                          onClick={async () => {
                            await apiFetch('/api/admin/gift-cards', {
                              method: 'POST',
                              authScope: 'admin',
                              body: JSON.stringify({ balance: newGiftBalance }),
                            });
                            loadTab();
                          }}
                        >
                          Issue Gift Card
                        </Button>
                      </div>
                    </div>
                    <div className="divide-y divide-[#262626] text-xs tabular-nums">
                      {giftCards.map((g) => (
                        <div key={g.id} className="py-2 flex justify-between">
                          <span className="font-mono font-semibold text-[#c9a45c]">{g.code}</span>
                          <span className="text-[#f2efe9]">Balance: {formatMoney(g.balance, 'PKR')} / {formatMoney(g.initial_balance, 'PKR')}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 8. REVIEWS MODERATION */}
          {tab === 'reviews' && (
            <div className="space-y-5">
              <AdminSectionHeading eyebrow="Customer Feedback" title="Reviews Moderation" />
              <div className="space-y-3">
                {reviewsList.map((r) => (
                  <div key={r.id} className="border border-[#262626] bg-[#121212] p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-sm text-[#f2efe9]">
                          {r.product_title} · <span className="text-[#c9a45c]">{r.rating} ★</span>
                        </p>
                        <p className="text-xs text-[#8a8a8a]">By {r.author_name}</p>
                      </div>
                      <Badge tone={r.status === 'approved' ? 'success' : r.status === 'rejected' ? 'danger' : 'warning'}>
                        {r.status}
                      </Badge>
                    </div>
                    <p className="text-sm text-[#f2efe9]/90">{r.body}</p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button
                        size="sm"
                        className="uppercase tracking-[0.08em]"
                        onClick={async () => {
                          await apiFetch(`/api/admin/reviews/${r.id}`, {
                            method: 'PATCH',
                            authScope: 'admin',
                            body: JSON.stringify({ status: 'approved' }),
                          });
                          loadTab();
                        }}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          await apiFetch(`/api/admin/reviews/${r.id}`, {
                            method: 'PATCH',
                            authScope: 'admin',
                            body: JSON.stringify({ status: 'rejected' }),
                          });
                          loadTab();
                        }}
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 9. MARKETING & ABANDONED CARTS */}
          {tab === 'marketing' && !marketingData && (
            <div className="space-y-4">
              <Skeleton className="h-44 w-full bg-[#121212] border border-[#262626]" />
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Skeleton className="h-56 w-full bg-[#121212] border border-[#262626]" />
                <Skeleton className="h-56 w-full bg-[#121212] border border-[#262626]" />
              </div>
            </div>
          )}
          {tab === 'marketing' && marketingData && (
            <div className="space-y-6">
              <AdminSectionHeading eyebrow="Retention & Dispatch" title="Marketing, Abandoned Carts & Email Logs" />

              <div className="border border-[#262626] bg-[#121212] p-5 space-y-3">
                <h2 className="text-sm font-semibold text-[#f2efe9]">Abandoned Carts ({marketingData.abandonedCarts.length})</h2>
                {marketingData.abandonedCarts.length === 0 ? (
                  <p className="text-xs text-[#8a8a8a]">No abandoned checkouts recorded yet.</p>
                ) : (
                  <div className="divide-y divide-[#262626] text-xs">
                    {marketingData.abandonedCarts.map((c: any) => (
                      <div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="font-medium text-[#f2efe9]">{c.email || c.phone || 'Guest'}</p>
                          <p className="text-[#8a8a8a] tabular-nums">
                            Subtotal {formatMoney(c.subtotal, 'PKR')} · Reminders sent: {c.reminders_sent}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge tone={c.recovered ? 'success' : 'warning'}>{c.recovered ? 'Recovered' : 'Pending'}</Badge>
                          {!c.recovered && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={async () => {
                                await apiFetch(`/api/admin/marketing/recover/${c.id}`, { method: 'POST', authScope: 'admin' });
                                showToast('Recovery email dispatched', 'success');
                                loadTab();
                              }}
                            >
                              Send Recovery Email
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="border border-[#262626] bg-[#121212] p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-[#f2efe9]">Newsletter Subscribers ({marketingData.subscribers.length})</h2>
                  <div className="divide-y divide-[#262626] text-xs max-h-64 overflow-y-auto">
                    {marketingData.subscribers.map((s: any) => (
                      <div key={s.id} className="py-2 flex justify-between">
                        <span className="text-[#f2efe9]">{s.email}</span>
                        <span className="text-[#8a8a8a]">{new Date(s.subscribed_at).toLocaleDateString()}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border border-[#262626] bg-[#121212] p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-[#f2efe9]">Outbound Email Dispatch Log</h2>
                  <div className="divide-y divide-[#262626] text-xs max-h-64 overflow-y-auto">
                    {marketingData.emailLogs.map((l: any) => (
                      <div key={l.id} className="py-2 space-y-0.5">
                        <p className="font-medium text-[#f2efe9]">{l.subject}</p>
                        <p className="text-[#8a8a8a]">To: {l.recipient} · {l.body_preview}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 10. THEME CUSTOMIZER */}
          {tab === 'theme' && !contentData && (
            <div className="space-y-4">
              <Skeleton className="h-24 w-full bg-[#121212] border border-[#262626]" />
              <Skeleton className="h-80 w-full bg-[#121212] border border-[#262626]" />
            </div>
          )}
          {tab === 'theme' && contentData && (
            <Suspense
              fallback={
                <div className="space-y-4">
                  <Skeleton className="h-24 w-full bg-[#121212] border border-[#262626]" />
                  <Skeleton className="h-80 w-full bg-[#121212] border border-[#262626]" />
                </div>
              }
            >
              <ThemeCustomizer
                contentData={contentData}
                setContentData={setContentData}
                settings={settings}
                uploadGalleryPhoto={uploadGalleryPhoto}
                uploadDataUrl={uploadDataUrl}
                refreshBootstrap={refreshBootstrap}
                loadTab={loadTab}
                showToast={showToast}
              />
            </Suspense>
          )}

          {/* 10b. AI WEBSITE EDITOR (OWNER / MANAGER ONLY) */}
          {tab === 'ai-editor' && (staff.role === 'owner' || staff.role === 'manager') && (
            <Suspense
              fallback={
                <div className="space-y-4">
                  <Skeleton className="h-16 w-full bg-[#121212] border border-[#262626]" />
                  <Skeleton className="h-[60vh] w-full bg-[#121212] border border-[#262626]" />
                </div>
              }
            >
              <AiWebsiteEditor
                staffRole={staff.role}
                onOpenSettings={() => setTab('settings')}
                onStoreMutated={refreshBootstrap}
                showToast={showToast}
              />
            </Suspense>
          )}

          {/* 11. SETTINGS */}
          {tab === 'settings' && !settingsData && (
            <div className="space-y-4">
              <Skeleton className="h-44 w-full bg-[#121212] border border-[#262626]" />
              <Skeleton className="h-56 w-full bg-[#121212] border border-[#262626]" />
            </div>
          )}
          {tab === 'settings' && settingsData && (
            <div className="space-y-8">
              <AdminSectionHeading eyebrow="System Configuration" title="Store Settings, Shipping Zones & Staff" />

              {/* Admin Account Profile & Password */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSavingProfile(true);
                  try {
                    const res = await apiFetch<{ token: string; staff: StaffUser }>('/api/admin/auth/profile', {
                      method: 'PUT',
                      authScope: 'admin',
                      body: JSON.stringify(adminProfile),
                    });
                    setAdminMemoryToken(res.token);
                    setStaff(res.staff);
                    setAdminProfile({ name: res.staff.name, email: res.staff.email, new_password: '' });
                    loadTab();
                    showToast('Admin name, email & password updated', 'success');
                  } catch (err: any) {
                    showToast(err.message, 'error');
                  } finally {
                    setSavingProfile(false);
                  }
                }}
                className="border border-[#262626] bg-[#121212] p-6 space-y-4"
              >
                <div>
                  <h2 className="text-sm font-semibold text-[#f2efe9]">Admin Account & Login Credentials</h2>
                  <p className="text-xs text-[#8a8a8a]">Edit your admin display name, sign-in email, or update your password.</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-end">
                  <Input
                    label="Admin Name"
                    labelClassName="leading-5 whitespace-nowrap"
                    required
                    value={adminProfile.name}
                    onChange={(e) => setAdminProfile({ ...adminProfile, name: e.target.value })}
                    className="!bg-[#1a1a1a]"
                  />
                  <Input
                    label="Admin Email"
                    labelClassName="leading-5 whitespace-nowrap"
                    type="email"
                    required
                    value={adminProfile.email}
                    onChange={(e) => setAdminProfile({ ...adminProfile, email: e.target.value })}
                    className="!bg-[#1a1a1a]"
                  />
                  <Input
                    label="New Password (optional, 8+ characters)"
                    labelClassName="leading-5 whitespace-nowrap"
                    type="password"
                    minLength={8}
                    value={adminProfile.new_password}
                    onChange={(e) => setAdminProfile({ ...adminProfile, new_password: e.target.value })}
                    placeholder="Leave blank to keep current"
                    className="!bg-[#1a1a1a]"
                  />
                </div>
                <Button type="submit" size="sm" disabled={savingProfile} className="uppercase tracking-[0.08em]">
                  {savingProfile ? 'Saving...' : 'Update Admin Credentials'}
                </Button>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await apiFetch('/api/admin/settings', {
                    method: 'PUT',
                    authScope: 'admin',
                    body: JSON.stringify(settingsData.settings),
                  });
                  await refreshBootstrap();
                  showToast('Store settings saved', 'success');
                }}
                className="border border-[#262626] bg-[#121212] p-6 space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-end">
                  <Input
                    label="Store / Admin Panel Name"
                    labelClassName="leading-5 whitespace-nowrap"
                    value={settingsData.settings.store_name}
                    onChange={(e) => setSettingsData({ ...settingsData, settings: { ...settingsData.settings, store_name: e.target.value } })}
                    className="!bg-[#1a1a1a]"
                  />
                  <Input
                    label="Brand Logo Text"
                    labelClassName="leading-5 whitespace-nowrap"
                    value={settingsData.settings.logo_text}
                    onChange={(e) => setSettingsData({ ...settingsData, settings: { ...settingsData.settings, logo_text: e.target.value } })}
                    className="!bg-[#1a1a1a]"
                  />
                  <Input
                    label="WhatsApp Number"
                    labelClassName="leading-5 whitespace-nowrap"
                    value={settingsData.settings.whatsapp_number}
                    onChange={(e) => setSettingsData({ ...settingsData, settings: { ...settingsData.settings, whatsapp_number: e.target.value } })}
                    className="!bg-[#1a1a1a]"
                  />
                  <Input
                    label="Free Shipping Threshold (Rs.)"
                    labelClassName="leading-5 whitespace-nowrap"
                    type="number"
                    value={settingsData.settings.free_shipping_threshold}
                    onChange={(e) =>
                      setSettingsData({
                        ...settingsData,
                        settings: { ...settingsData.settings, free_shipping_threshold: Number(e.target.value) },
                      })
                    }
                    className="!bg-[#1a1a1a]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                  <Input
                    label="Return / Exchange Window (Days)"
                    labelClassName="leading-5 whitespace-nowrap"
                    type="number"
                    min={1}
                    max={90}
                    value={settingsData.settings.return_days ?? RETURN_DAYS}
                    onChange={(e) =>
                      setSettingsData({
                        ...settingsData,
                        settings: {
                          ...settingsData.settings,
                          return_days: Math.max(1, Math.min(90, Number(e.target.value) || RETURN_DAYS)),
                        },
                      })
                    }
                    className="!bg-[#1a1a1a]"
                  />
                  <Input
                    label="GA4 Measurement ID"
                    labelClassName="leading-5 whitespace-nowrap"
                    value={settingsData.settings.ga4_id}
                    onChange={(e) => setSettingsData({ ...settingsData, settings: { ...settingsData.settings, ga4_id: e.target.value } })}
                    placeholder="G-XXXXXXXXXX"
                    className="!bg-[#1a1a1a]"
                  />
                  <Input
                    label="Meta Pixel ID"
                    labelClassName="leading-5 whitespace-nowrap"
                    value={settingsData.settings.meta_pixel_id}
                    onChange={(e) => setSettingsData({ ...settingsData, settings: { ...settingsData.settings, meta_pixel_id: e.target.value } })}
                    className="!bg-[#1a1a1a]"
                  />
                </div>
                <div className="border-t border-[#262626] pt-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Landmark className="h-4 w-4 text-[#c9a45c]" />
                      <div>
                        <h3 className="text-sm font-semibold text-[#f2efe9]">Bank Transfer Account Details</h3>
                        <p className="text-xs text-[#8a8a8a]">
                          Shown only on a customer&apos;s authorized payment page after checkout — never exposed on homepage or footer.
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <Input
                      label="Bank Name (BANK_NAME)"
                      value={settingsData.settings.bank_details?.bank_name || ''}
                      onChange={(e) =>
                        setSettingsData({
                          ...settingsData,
                          settings: {
                            ...settingsData.settings,
                            bank_details: { ...settingsData.settings.bank_details, bank_name: e.target.value },
                          },
                        })
                      }
                      placeholder="Bank Alfalah"
                      className="!bg-[#1a1a1a]"
                    />
                    <Input
                      label="Account Title (ACCOUNT_TITLE)"
                      value={settingsData.settings.bank_details?.account_title || ''}
                      onChange={(e) =>
                        setSettingsData({
                          ...settingsData,
                          settings: {
                            ...settingsData.settings,
                            bank_details: { ...settingsData.settings.bank_details, account_title: e.target.value },
                          },
                        })
                      }
                      placeholder="Account Title"
                      className="!bg-[#1a1a1a]"
                    />
                    <Input
                      label="Account No (ACCOUNT_NO)"
                      value={settingsData.settings.bank_details?.account_no || ''}
                      onChange={(e) =>
                        setSettingsData({
                          ...settingsData,
                          settings: {
                            ...settingsData.settings,
                            bank_details: { ...settingsData.settings.bank_details, account_no: e.target.value },
                          },
                        })
                      }
                      placeholder="Account Number"
                      className="!bg-[#1a1a1a]"
                    />
                    <Input
                      label="IBAN (Optional)"
                      value={settingsData.settings.bank_details?.iban || ''}
                      onChange={(e) =>
                        setSettingsData({
                          ...settingsData,
                          settings: {
                            ...settingsData.settings,
                            bank_details: { ...settingsData.settings.bank_details, iban: e.target.value },
                          },
                        })
                      }
                      placeholder="PK00ALFH..."
                      className="!bg-[#1a1a1a]"
                    />
                  </div>
                  <Input
                    label="Bank Transfer Instructions for Customer"
                    value={settingsData.settings.bank_details?.instructions || ''}
                    onChange={(e) =>
                      setSettingsData({
                        ...settingsData,
                        settings: {
                          ...settingsData.settings,
                          bank_details: { ...settingsData.settings.bank_details, instructions: e.target.value },
                        },
                      })
                    }
                    className="!bg-[#1a1a1a]"
                  />
                </div>

                <div className="border-t border-[#262626] pt-5 space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-[#f2efe9]">Payment Methods & Online Gateway Mode</h3>
                    <p className="text-xs text-[#8a8a8a]">
                      Use Coming Soon until JazzCash / Easypaisa merchant credentials are added to <code>.env</code>, or switch to Sandbox Mode to test the full gateway flow.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-[#8a8a8a]">JazzCash / Easypaisa Gateway Mode</label>
                      <select
                        value={settingsData.settings.gateway_mode || 'coming_soon'}
                        onChange={(e) =>
                          setSettingsData({
                            ...settingsData,
                            settings: { ...settingsData.settings, gateway_mode: e.target.value },
                          })
                        }
                        className="w-full border border-[#262626] bg-[#1a1a1a] px-3.5 py-2.5 text-sm text-[#f2efe9] min-h-[42px] focus:border-[#c9a45c] focus:outline-none"
                      >
                        <option value="coming_soon">Coming Soon (Disabled on Checkout)</option>
                        <option value="sandbox">Sandbox / Test Mode (Simulated Signed Checkout)</option>
                        <option value="live">Live Production (Requires .env Merchant Keys)</option>
                      </select>
                    </div>
                    <div className="border border-[#262626] bg-[#0a0a0a] p-3 text-xs space-y-1">
                      <p className="text-[#8a8a8a]">
                        JazzCash (.env keys):{' '}
                        <strong className={settingsData.settings.gateway_status?.jazzcashConfigured ? 'text-[#3fb97a]' : 'text-[#e0a43a]'}>
                          {settingsData.settings.gateway_status?.jazzcashConfigured ? 'Configured' : 'Not Configured'}
                        </strong>
                      </p>
                      <p className="text-[#8a8a8a]">
                        Easypaisa (.env keys):{' '}
                        <strong className={settingsData.settings.gateway_status?.easypaisaConfigured ? 'text-[#3fb97a]' : 'text-[#e0a43a]'}>
                          {settingsData.settings.gateway_status?.easypaisaConfigured ? 'Configured' : 'Not Configured'}
                        </strong>
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-4 pt-1 text-xs text-[#f2efe9]">
                    {['bank_transfer', 'cod', 'jazzcash', 'easypaisa', 'card'].map((pm) => (
                      <label key={pm} className="inline-flex items-center gap-1.5 uppercase cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(settingsData.settings.payment_methods?.[pm])}
                          onChange={(e) =>
                            setSettingsData({
                              ...settingsData,
                              settings: {
                                ...settingsData.settings,
                                payment_methods: { ...settingsData.settings.payment_methods, [pm]: e.target.checked },
                              },
                            })
                          }
                          className="accent-[#c9a45c]"
                        />
                        <span>{pm.replace('_', ' ')}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <Button type="submit" size="sm" className="uppercase tracking-[0.08em]">
                  Save Store Settings
                </Button>
              </form>

              {/* Shipping Zones */}
              <div className="border border-[#262626] bg-[#121212] p-6 space-y-4">
                <h2 className="text-sm font-semibold text-[#f2efe9]">Pakistan City Shipping Zones</h2>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <input
                    placeholder="City"
                    value={newZone.city}
                    onChange={(e) => setNewZone({ ...newZone, city: e.target.value })}
                    className="border border-[#262626] bg-[#1a1a1a] px-2.5 py-1.5 text-xs text-[#f2efe9] placeholder:text-[#8a8a8a] focus:border-[#c9a45c] focus:outline-none"
                  />
                  <input
                    placeholder="Province"
                    value={newZone.province}
                    onChange={(e) => setNewZone({ ...newZone, province: e.target.value })}
                    className="border border-[#262626] bg-[#1a1a1a] px-2.5 py-1.5 text-xs text-[#f2efe9] placeholder:text-[#8a8a8a] focus:border-[#c9a45c] focus:outline-none"
                  />
                  <input
                    type="number"
                    placeholder="Rate (Rs.)"
                    value={newZone.base_rate}
                    onChange={(e) => setNewZone({ ...newZone, base_rate: Number(e.target.value) })}
                    className="border border-[#262626] bg-[#1a1a1a] px-2.5 py-1.5 text-xs text-[#f2efe9] placeholder:text-[#8a8a8a] focus:border-[#c9a45c] focus:outline-none"
                  />
                  <input
                    placeholder="Est Days"
                    value={newZone.estimated_days}
                    onChange={(e) => setNewZone({ ...newZone, estimated_days: e.target.value })}
                    className="border border-[#262626] bg-[#1a1a1a] px-2.5 py-1.5 text-xs text-[#f2efe9] placeholder:text-[#8a8a8a] focus:border-[#c9a45c] focus:outline-none"
                  />
                  <Button
                    size="sm"
                    className="uppercase tracking-[0.08em]"
                    onClick={async () => {
                      if (!newZone.city) return;
                      await apiFetch('/api/admin/shipping-zones', {
                        method: 'POST',
                        authScope: 'admin',
                        body: JSON.stringify(newZone),
                      });
                      setNewZone({ ...newZone, city: '' });
                      loadTab();
                    }}
                  >
                    Add City Rate
                  </Button>
                </div>
                <div className="divide-y divide-[#262626] text-xs tabular-nums">
                  {settingsData.shippingZones.map((z: ShippingZone) => (
                    <div key={z.id} className="py-2 flex justify-between">
                      <span className="text-[#f2efe9]">{z.city} ({z.province}) · <span className="text-[#8a8a8a]">{z.estimated_days}</span></span>
                      <span className="font-mono text-[#c9a45c]">Rs. {z.base_rate} (Free ≥ Rs. {z.free_shipping_above})</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Staff & Audit Log */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="border border-[#262626] bg-[#121212] p-5 space-y-4">
                  <h2 className="text-sm font-semibold text-[#f2efe9]">Staff Accounts & Roles</h2>
                  {staff.role === 'owner' && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        await apiFetch('/api/admin/staff', {
                          method: 'POST',
                          authScope: 'admin',
                          body: JSON.stringify(newStaff),
                        });
                        setNewStaff({ name: '', email: '', password: '', role: 'manager' });
                        loadTab();
                      }}
                      className="grid grid-cols-2 gap-2"
                    >
                      <input
                        placeholder="Name"
                        required
                        value={newStaff.name}
                        onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })}
                        className="border border-[#262626] bg-[#1a1a1a] px-2.5 py-1.5 text-xs text-[#f2efe9] placeholder:text-[#8a8a8a] focus:border-[#c9a45c] focus:outline-none"
                      />
                      <input
                        placeholder="Email"
                        type="email"
                        required
                        value={newStaff.email}
                        onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })}
                        className="border border-[#262626] bg-[#1a1a1a] px-2.5 py-1.5 text-xs text-[#f2efe9] placeholder:text-[#8a8a8a] focus:border-[#c9a45c] focus:outline-none"
                      />
                      <input
                        placeholder="Password (8+)"
                        type="password"
                        required
                        minLength={8}
                        value={newStaff.password}
                        onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })}
                        className="border border-[#262626] bg-[#1a1a1a] px-2.5 py-1.5 text-xs text-[#f2efe9] placeholder:text-[#8a8a8a] focus:border-[#c9a45c] focus:outline-none"
                      />
                      <select
                        value={newStaff.role}
                        onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value as any })}
                        className="border border-[#262626] bg-[#1a1a1a] px-2.5 py-1.5 text-xs text-[#f2efe9] focus:border-[#c9a45c] focus:outline-none"
                      >
                        <option value="manager">Manager</option>
                        <option value="staff">Staff</option>
                        <option value="owner">Owner</option>
                      </select>
                      <Button type="submit" size="sm" className="col-span-2 uppercase tracking-[0.08em]">
                        Add Staff Member
                      </Button>
                    </form>
                  )}
                  <div className="divide-y divide-[#262626] text-xs">
                    {settingsData.staff.map((st: StaffUser) => (
                      <div key={st.id} className="py-2 flex justify-between items-center">
                        <span className="text-[#f2efe9]">{st.name} <span className="text-[#8a8a8a]">({st.email})</span></span>
                        <Badge tone="accent">{st.role}</Badge>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border border-[#262626] bg-[#121212] p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-[#f2efe9]">Audit Log</h2>
                  <div className="divide-y divide-[#262626] text-xs max-h-64 overflow-y-auto">
                    {settingsData.auditLogs.map((log: any) => (
                      <div key={log.id} className="py-2">
                        <p className="font-medium text-[#f2efe9]">{log.action} · {log.entity_type} {log.entity_id || ''}</p>
                        <p className="text-[#8a8a8a]">{log.staff_email} · {new Date(log.created_at).toLocaleString()}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {staff.role === 'owner' && (
                <div className="border border-[#262626] bg-[#121212] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-semibold text-[#f2efe9]">Launch Readiness — Sample Demo Orders</h2>
                    <p className="text-xs text-[#8a8a8a]">
                      Remove seeded sample orders (#1001 & #1002) before going live with real customer dispatches.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setConfirmClearDemoOpen(true)}
                  >
                    Clear Demo Orders
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* ORDER DETAIL & PRINTABLE INVOICE / PACKING SLIP MODAL */}
      <Modal
        open={Boolean(activeOrder)}
        onClose={() => {
          setActiveOrder(null);
          setPrintMode(null);
        }}
        title={activeOrder ? `Order ${activeOrder.order_number}` : ''}
        maxWidth="max-w-3xl"
      >
        {activeOrder && (
          <div className="space-y-6">
            {printMode === 'label' ? (
              <div className="space-y-4 bg-[#1a1a1a] text-[#f2efe9] print:bg-white print:text-black p-6 border border-[#262626] print:border-black max-w-md mx-auto">
                <div className="flex items-start justify-between border-b border-[#262626] print:border-black pb-3">
                  <div>
                    <p className="font-display text-lg font-semibold tracking-wider text-[#f2efe9] print:text-black">OUTFITS BY KD</p>
                    <p className="text-[11px] text-[#8a8a8a] print:text-black">{settings?.address || 'Lahore, Pakistan'} · {settings?.contact_phone || '+923709317114'}</p>
                  </div>
                  <div className="text-right">
                    <span className="inline-block bg-[#c9a45c] text-[#0a0a0a] px-2.5 py-1 font-mono text-xs font-semibold">
                      {activeOrder.payment_method === 'cod' && activeOrder.payment_status !== 'paid' ? 'COD PARCEL' : 'PREPAID'}
                    </span>
                    <p className="font-mono text-xs mt-1 text-[#c9a45c] print:text-black">{activeOrder.order_number}</p>
                  </div>
                </div>

                <div className="space-y-1 text-xs border-b border-[#262626] print:border-black pb-3">
                  <p className="text-[10px] uppercase tracking-wider text-[#8a8a8a]">Deliver To</p>
                  <p className="text-sm font-semibold text-[#f2efe9] print:text-black">{activeOrder.shipping_address?.name}</p>
                  <p>{activeOrder.shipping_address?.address_line}</p>
                  <p className="font-semibold">
                    {activeOrder.shipping_address?.city}, {activeOrder.shipping_address?.province} {activeOrder.shipping_address?.postal_code}
                  </p>
                  <p className="font-mono font-medium">Tel: {activeOrder.phone}</p>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs border-b border-[#262626] print:border-black pb-3 tabular-nums">
                  <div>
                    <p className="text-[10px] uppercase text-[#8a8a8a]">Courier / Tracking</p>
                    <p className="font-semibold">{activeOrder.courier || 'Unassigned'}</p>
                    <p className="font-mono text-[11px] text-[#c9a45c] print:text-black">{activeOrder.tracking_number || 'Assign tracking #'}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] uppercase text-[#8a8a8a]">COD Collect Amount</p>
                    <p className="font-mono text-base font-bold text-[#c9a45c] print:text-black">
                      {activeOrder.payment_method === 'cod' && activeOrder.payment_status !== 'paid'
                        ? formatMoney(activeOrder.total, 'PKR')
                        : 'Rs. 0 (PAID)'}
                    </p>
                  </div>
                </div>

                <div className="text-[11px] text-[#8a8a8a] print:text-black">
                  <p className="font-semibold text-[#f2efe9] print:text-black mb-1">Contents ({(activeOrder.items || []).reduce((s, i) => s + i.quantity, 0)} piece(s)):</p>
                  {(activeOrder.items || []).map((it) => (
                    <p key={it.id}>
                      • {it.title} ({it.variant_title}) × {it.quantity}
                    </p>
                  ))}
                </div>

                <div className="flex gap-2 no-print pt-2">
                  <Button size="sm" className="uppercase tracking-[0.08em]" onClick={() => window.print()}>
                    <Printer className="h-3.5 w-3.5"/>
                    Print Shipping Label
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setPrintMode(null)}>
                    Back
                  </Button>
                </div>
              </div>
            ) : printMode ? (
              <div className="space-y-6 bg-[#1a1a1a] text-[#f2efe9] print:bg-white print:text-black p-6 border border-[#262626] print:border-black">
                <div className="flex justify-between items-start border-b border-[#262626] print:border-black pb-4">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-[#f2efe9] print:text-black">OUTFITS BY KD</h2>
                    <p className="text-xs text-[#8a8a8a] print:text-black">{settings?.address || 'Lahore, Pakistan'} · {settings?.contact_email || 'mansoorbalti112@gmail.com'}</p>
                  </div>
                  <div className="text-right text-xs">
                    <p className="font-mono font-semibold text-sm text-[#c9a45c] print:text-black">{printMode === 'invoice' ? 'TAX INVOICE' : 'PACKING SLIP'}</p>
                    <p className="font-mono">{activeOrder.order_number}</p>
                    <p className="text-[#8a8a8a]">{new Date(activeOrder.created_at).toLocaleDateString()}</p>
                  </div>
                </div>
                <div className="text-xs space-y-1">
                  <p className="font-semibold">Ship To: {activeOrder.shipping_address?.name}</p>
                  <p>{activeOrder.shipping_address?.address_line}</p>
                  <p>{activeOrder.shipping_address?.city}, {activeOrder.shipping_address?.province}</p>
                  <p className="text-[#8a8a8a] print:text-black">Phone: {activeOrder.phone}</p>
                </div>
                <table className="w-full text-left text-xs border-collapse tabular-nums">
                  <thead>
                    <tr className="border-b border-[#262626] print:border-black text-[#8a8a8a] uppercase tracking-[0.08em] text-[11px]">
                      <th className="py-2">Item</th>
                      <th className="py-2">SKU</th>
                      <th className="py-2">Qty</th>
                      {printMode === 'invoice' && <th className="py-2 text-right">Amount</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#262626] print:divide-black">
                    {(activeOrder.items || []).map((it) => (
                      <tr key={it.id}>
                        <td className="py-2">{it.title} ({it.variant_title})</td>
                        <td className="py-2 font-mono text-[#c9a45c] print:text-black">{it.sku}</td>
                        <td className="py-2">{it.quantity}</td>
                        {printMode === 'invoice' && <td className="py-2 text-right">{formatMoney(it.price * it.quantity, 'PKR')}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {printMode === 'invoice' && (
                  <div className="text-right text-xs space-y-1 border-t border-[#262626] print:border-black pt-3 tabular-nums">
                    <p>Subtotal: {formatMoney(activeOrder.subtotal, 'PKR')}</p>
                    <p>Shipping: {formatMoney(activeOrder.shipping_total, 'PKR')}</p>
                    {(activeOrder.credit_used || 0) > 0 && <p>Store Credit: -{formatMoney(activeOrder.credit_used || 0, 'PKR')}</p>}
                    <p className="font-semibold text-sm text-[#c9a45c] print:text-black">Total ({activeOrder.payment_method.toUpperCase()}): {formatMoney(activeOrder.total, 'PKR')}</p>
                  </div>
                )}
                <div className="flex gap-2 no-print">
                  <Button size="sm" className="uppercase tracking-[0.08em]" onClick={() => window.print()}>
                    <Printer className="h-3.5 w-3.5"/>
                    Print / Save PDF
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setPrintMode(null)}>
                    Back to Order Controls
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => setPrintMode('invoice')}>
                    <FileText className="h-3.5 w-3.5"/>
                    Invoice PDF
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setPrintMode('packing')}>
                    <Printer className="h-3.5 w-3.5"/>
                    Packing Slip
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setPrintMode('label')}>
                    <Truck className="h-3.5 w-3.5"/>
                    Courier Label
                  </Button>
                  {(() => {
                    const cleanPhone = String(activeOrder.phone || '').replace(/\D/g, '').replace(/^0/, '92');
                    const msg = encodeURIComponent(
                      `Assalam-o-Alaikum ${activeOrder.shipping_address?.name || ''}! Update on your Outfits By KD order ${activeOrder.order_number}: Status is ${activeOrder.order_status.toUpperCase()}${activeOrder.courier ? ` via ${activeOrder.courier}` : ''}${activeOrder.tracking_number ? ` (Tracking: ${activeOrder.tracking_number})` : ''}.`
                    );
                    return cleanPhone ? (
                      <a
                        href={`https://wa.me/${cleanPhone}?text=${msg}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 border border-[#3fb97a]/35 bg-[#3fb97a]/12 px-3 py-1.5 text-xs font-medium text-[#3fb97a] hover:bg-[#3fb97a]/20 transition-colors"
                      >
                        <MessageCircle className="h-3.5 w-3.5"/>
                        WhatsApp Customer
                      </a>
                    ) : null;
                  })()}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs border border-[#262626] bg-[#1a1a1a] p-4">
                  <div className="space-y-0.5">
                    <p className="font-semibold text-[#c9a45c] uppercase tracking-[0.08em] text-[10px]">Customer & Address</p>
                    <p className="text-[#f2efe9] font-medium">{activeOrder.shipping_address?.name}</p>
                    <p className="text-[#8a8a8a]">{activeOrder.shipping_address?.address_line}, {activeOrder.shipping_address?.city}</p>
                    <p className="text-[#8a8a8a]">{activeOrder.email} · {activeOrder.phone}</p>
                  </div>
                  <div className="space-y-0.5">
                    <p className="font-semibold text-[#c9a45c] uppercase tracking-[0.08em] text-[10px]">Fulfillment & Payment</p>
                    <p className="text-[#f2efe9]">Courier: {activeOrder.courier || 'Unassigned'}</p>
                    <p className="text-[#8a8a8a]">Tracking: {activeOrder.tracking_number || 'Pending'}</p>
                    <p className="text-[#f2efe9] font-medium">Total: {formatMoney(activeOrder.total, 'PKR')} ({activeOrder.payment_method.toUpperCase()})</p>
                    {activeOrder.payment_reference && (
                      <p className="font-mono text-[#c9a45c]">TID: {activeOrder.payment_reference}</p>
                    )}
                    {activeOrder.payment_proof_signed_url && (
                      <button
                        type="button"
                        onClick={() => setProofPreviewUrl(activeOrder.payment_proof_signed_url || null)}
                        className="mt-1 inline-block text-[11px] text-[#c9a45c] underline cursor-pointer"
                      >
                        View Payment Screenshot ↗
                      </button>
                    )}
                  </div>
                </div>

                {activeOrder.payment_method !== 'cod' &&
                  ['pending', 'awaiting_verification', 'failed'].includes(activeOrder.payment_status) &&
                  activeOrder.order_status !== 'cancelled' && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border border-[#c9a45c]/40 bg-[#1a1a1a] p-3 text-xs">
                      <span className="text-[#f2efe9]">
                        Payment Status: <strong className="text-[#c9a45c]">{getPaymentStatusMeta(activeOrder.payment_status, activeOrder.payment_method).label}</strong>
                      </span>
                      <div className="flex items-center gap-2">
                        <Button size="sm" onClick={() => setApprovingOrder(activeOrder)}>
                          Mark as Paid
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => {
                            setRejectReason('');
                            setRejectingOrder(activeOrder);
                          }}
                        >
                          Reject
                        </Button>
                      </div>
                    </div>
                  )}

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await apiFetch(`/api/admin/orders/${activeOrder.id}`, {
                      method: 'PATCH',
                      authScope: 'admin',
                      body: JSON.stringify({
                        order_status: activeOrder.order_status,
                        payment_status: activeOrder.payment_status,
                        courier: activeOrder.courier,
                        tracking_number: activeOrder.tracking_number,
                      }),
                    });
                    showToast('Order updated & customer notified', 'success');
                    setActiveOrder(null);
                    loadTab();
                  }}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end"
                >
                  <div className="w-full space-y-1.5">
                    <label className="block text-xs font-medium text-[#8a8a8a] leading-5">Order Status</label>
                    <select
                      value={activeOrder.order_status}
                      onChange={(e) => setActiveOrder({ ...activeOrder, order_status: e.target.value as any })}
                      className="w-full border border-[#262626] bg-[#1a1a1a] px-3.5 py-2.5 text-sm text-[#f2efe9] min-h-[42px] focus:border-[#c9a45c] focus:outline-none"
                    >
                      {['placed', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'].map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div className="w-full space-y-1.5">
                    <label className="block text-xs font-medium text-[#8a8a8a] leading-5">Payment Status</label>
                    <select
                      value={activeOrder.payment_status}
                      onChange={(e) => setActiveOrder({ ...activeOrder, payment_status: e.target.value as any })}
                      className="w-full border border-[#262626] bg-[#1a1a1a] px-3.5 py-2.5 text-sm text-[#f2efe9] min-h-[42px] focus:border-[#c9a45c] focus:outline-none"
                    >
                      {['pending', 'awaiting_verification', 'paid', 'cod', 'failed', 'refunded'].map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div className="w-full space-y-1.5">
                    <label className="block text-xs font-medium text-[#8a8a8a] leading-5">Courier</label>
                    <select
                      value={activeOrder.courier || ''}
                      onChange={(e) => setActiveOrder({ ...activeOrder, courier: e.target.value })}
                      className="w-full border border-[#262626] bg-[#1a1a1a] px-3.5 py-2.5 text-sm text-[#f2efe9] min-h-[42px] focus:border-[#c9a45c] focus:outline-none"
                    >
                      <option value="">Select Courier</option>
                      <option value="Leopards">Leopards Courier</option>
                      <option value="TCS">TCS Express</option>
                      <option value="Trax">Trax Logistics</option>
                      <option value="PostEx">PostEx COD</option>
                    </select>
                  </div>
                  <Input
                    label="Tracking Number"
                    labelClassName="leading-5"
                    value={activeOrder.tracking_number || ''}
                    onChange={(e) => setActiveOrder({ ...activeOrder, tracking_number: e.target.value })}
                    placeholder="LEP-88492011"
                    className="!bg-[#1a1a1a]"
                  />
                  <Button type="submit" className="sm:col-span-2 uppercase tracking-[0.1em]">
                    Save Order Update & Send Email
                  </Button>
                </form>
              </>
            )}
          </div>
        )}
      </Modal>

      {/* ADD / EDIT PRODUCT MODAL */}
      <Modal
        open={Boolean(editingProduct)}
        onClose={() => setEditingProduct(null)}
        title={editingProduct?.id ? `Edit ${editingProduct.title}` : 'New Atelier Product'}
        maxWidth="max-w-4xl"
      >
        {editingProduct && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const topSelling = Number(editingProduct.selling_price);
              const topOriginal = editingProduct.original_price ? Number(editingProduct.original_price) : null;
              const normalizedVariants = (editingProduct.variants || []).map((v: any) => {
                const vp = Number(v.price) > 0 ? Math.round(Number(v.price)) : Math.round(topSelling);
                const rawCmp = v.compare_at_price !== '' && v.compare_at_price !== null && v.compare_at_price !== undefined
                  ? Math.round(Number(v.compare_at_price))
                  : topOriginal && topOriginal > vp
                  ? Math.round(topOriginal)
                  : null;
                return {
                  ...v,
                  price: vp,
                  compare_at_price: rawCmp && rawCmp > vp ? rawCmp : null,
                };
              });

              if (normalizedVariants.length === 0 || normalizedVariants.some((v: any) => !Number.isFinite(v.price) || v.price <= 0)) {
                showToast('Please enter a valid Selling Price (Rs.) greater than 0.', 'error');
                return;
              }

              const payload = {
                ...editingProduct,
                variants: normalizedVariants,
                slug: editingProduct.slug || editingProduct.title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
              };
              try {
                if (editingProduct.id) {
                  await apiFetch(`/api/admin/products/${editingProduct.id}`, {
                    method: 'PUT',
                    authScope: 'admin',
                    body: JSON.stringify(payload),
                  });
                } else {
                  await apiFetch('/api/admin/products', {
                    method: 'POST',
                    authScope: 'admin',
                    body: JSON.stringify(payload),
                  });
                }
                setEditingProduct(null);
                loadTab();
                await refreshBootstrap();
                showToast('Product saved', 'success');
              } catch (err: any) {
                showToast(err.message || 'Failed to save product', 'error');
              }
            }}
            className="space-y-5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Title"
                required
                value={editingProduct.title}
                onChange={(e) => setEditingProduct({ ...editingProduct, title: e.target.value })}
                className="!bg-[#1a1a1a]"
              />
              <Input
                label="URL Slug"
                value={editingProduct.slug}
                onChange={(e) => setEditingProduct({ ...editingProduct, slug: e.target.value })}
                placeholder="auto-generated-from-title"
                className="!bg-[#1a1a1a]"
              />
              <Input
                label="Vendor / Brand"
                value={editingProduct.vendor}
                onChange={(e) => setEditingProduct({ ...editingProduct, vendor: e.target.value })}
                className="!bg-[#1a1a1a]"
              />
              <Input
                label="Product Type"
                value={editingProduct.product_type}
                onChange={(e) => setEditingProduct({ ...editingProduct, product_type: e.target.value })}
                className="!bg-[#1a1a1a]"
              />
            </div>

            {/* Pricing Section */}
            <div className="border border-[#262626] bg-[#1a1a1a] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#f2efe9]">Product Pricing (PKR)</span>
                {Number(editingProduct.selling_price) > 0 && (
                  <span className="text-xs text-[#8a8a8a] tabular-nums">
                    Storefront displays:{' '}
                    <strong className="text-[#f2efe9]">{formatMoney(Number(editingProduct.selling_price), 'PKR')}</strong>
                    {Number(editingProduct.original_price) > Number(editingProduct.selling_price) && (
                      <>
                        {' '}
                        <span className="line-through text-[#8a8a8a]">{formatMoney(Number(editingProduct.original_price), 'PKR')}</span>{' '}
                        <span className="text-[#3fb97a] font-semibold">
                          (Save {Math.round(((Number(editingProduct.original_price) - Number(editingProduct.selling_price)) / Number(editingProduct.original_price)) * 100)}%)
                        </span>
                      </>
                    )}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Selling Price (Rs.) *"
                  type="number"
                  min={1}
                  required
                  value={editingProduct.selling_price ?? ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    const num = Number(val);
                    setEditingProduct((prev: any) => ({
                      ...prev,
                      selling_price: val,
                      variants: (prev.variants || []).map((v: any) => ({
                        ...v,
                        price: val === '' ? '' : num,
                      })),
                    }));
                  }}
                  placeholder="e.g. 3000"
                  className="!bg-[#121212]"
                />
                <Input
                  label="Original Price (Rs.) (optional, only for discount)"
                  type="number"
                  min={0}
                  value={editingProduct.original_price ?? ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    const num = Number(val);
                    setEditingProduct((prev: any) => ({
                      ...prev,
                      original_price: val,
                      variants: (prev.variants || []).map((v: any) => ({
                        ...v,
                        compare_at_price: val === '' || num <= 0 ? '' : num,
                      })),
                    }));
                  }}
                  placeholder="Leave empty for no discount badge"
                  className="!bg-[#121212]"
                />
              </div>
              <p className="text-[11px] text-[#8a8a8a]">
                Customer pays the Selling Price. Strikethrough Original Price and Save % badge appear only if Original Price is filled and greater than Selling Price.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#8a8a8a] mb-1">Description</label>
              <textarea
                rows={3}
                value={editingProduct.description}
                onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                className="w-full border border-[#262626] bg-[#1a1a1a] px-3 py-2 text-xs text-[#f2efe9] focus:border-[#c9a45c] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Fit & Sizing Note"
                value={editingProduct.fit_note || ''}
                onChange={(e) => setEditingProduct({ ...editingProduct, fit_note: e.target.value })}
                placeholder="e.g. Tailored relaxed silhouette. True to size."
                className="!bg-[#1a1a1a]"
              />
              <Input
                label="Fabric Care Instructions"
                value={editingProduct.care_instructions || ''}
                onChange={(e) => setEditingProduct({ ...editingProduct, care_instructions: e.target.value })}
                placeholder="e.g. Cold gentle wash; line dry in shade."
                className="!bg-[#1a1a1a]"
              />
            </div>

            {/* Images (Cropper, Focal Point, Drag Reorder & Live Card/Detail Previews) */}
            <Suspense fallback={<Skeleton className="h-56 w-full bg-[#121212] border border-[#262626]" />}>
              <ProductImageManager
                productTitle={editingProduct.title || ''}
                images={editingProduct.images || []}
                imageFit={editingProduct.image_fit === 'contain' ? 'contain' : 'cover'}
                onChangeImages={(nextImages) =>
                  setEditingProduct((prev: any) => ({ ...prev, images: nextImages }))
                }
                onChangeImageFit={(nextFit) =>
                  setEditingProduct((prev: any) => ({ ...prev, image_fit: nextFit }))
                }
                uploadDataUrl={uploadDataUrl}
                showToast={showToast}
              />
            </Suspense>

            {/* Variants Matrix */}
            <div className="space-y-2 border-t border-[#262626] pt-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#f2efe9]">Variants Matrix ({editingProduct.variants?.length || 0})</span>
                <Button type="button" size="sm" variant="outline" onClick={regenerateVariantMatrix}>
                  Rebuild Matrix
                </Button>
              </div>
              <div className="max-h-56 overflow-y-auto border border-[#262626]">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="bg-[#1a1a1a] border-b border-[#262626] text-[11px] uppercase tracking-[0.08em] text-[#8a8a8a]">
                    <tr>
                      <th className="p-2">Option</th>
                      <th className="p-2">SKU</th>
                      <th className="p-2">Selling Price (Rs.)</th>
                      <th className="p-2">Original Price (Rs.)</th>
                      <th className="p-2">Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#262626] bg-[#121212]">
                    {(editingProduct.variants || []).map((v: any, idx: number) => (
                      <tr key={idx}>
                        <td className="p-2 text-[#f2efe9]">{[v.option1, v.option2].filter(Boolean).join(' / ') || 'Default'}</td>
                        <td className="p-2">
                          <input
                            value={v.sku}
                            onChange={(e) => {
                              const copy = [...editingProduct.variants];
                              copy[idx].sku = e.target.value;
                              setEditingProduct({ ...editingProduct, variants: copy });
                            }}
                            className="w-28 border border-[#262626] bg-[#1a1a1a] px-2 py-1 font-mono text-xs text-[#f2efe9] focus:border-[#c9a45c] focus:outline-none"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            min={1}
                            required
                            value={v.price ?? ''}
                            onChange={(e) => {
                              const copy = [...editingProduct.variants];
                              copy[idx].price = e.target.value === '' ? '' : Number(e.target.value);
                              setEditingProduct({ ...editingProduct, variants: copy });
                            }}
                            placeholder="3000"
                            className="w-24 border border-[#262626] bg-[#1a1a1a] px-2 py-1 text-xs text-[#f2efe9] focus:border-[#c9a45c] focus:outline-none"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            min={0}
                            value={v.compare_at_price ?? ''}
                            onChange={(e) => {
                              const copy = [...editingProduct.variants];
                              copy[idx].compare_at_price = e.target.value === '' ? '' : Number(e.target.value);
                              setEditingProduct({ ...editingProduct, variants: copy });
                            }}
                            placeholder="Optional"
                            className="w-24 border border-[#262626] bg-[#1a1a1a] px-2 py-1 text-xs text-[#f2efe9] focus:border-[#c9a45c] focus:outline-none"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            value={v.stock_quantity}
                            onChange={(e) => {
                              const copy = [...editingProduct.variants];
                              copy[idx].stock_quantity = Number(e.target.value);
                              setEditingProduct({ ...editingProduct, variants: copy });
                            }}
                            className="w-20 border border-[#262626] bg-[#1a1a1a] px-2 py-1 text-xs text-[#f2efe9] focus:border-[#c9a45c] focus:outline-none"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setEditingProduct(null)}>
                Cancel
              </Button>
              <Button type="submit" className="uppercase tracking-[0.1em]">Save Product</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* CSV IMPORT MODAL */}
      <Modal open={csvImportOpen} onClose={() => setCsvImportOpen(false)} title="Import Products from CSV">
        <div className="space-y-4">
          <p className="text-xs text-[#8a8a8a]">Paste CSV rows (Title, Slug, Vendor, Type, Price, Stock):</p>
          <textarea
            rows={6}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full border border-[#262626] bg-[#1a1a1a] p-3 font-mono text-xs text-[#f2efe9] focus:border-[#c9a45c] focus:outline-none"
          />
          <Button
            className="uppercase tracking-[0.1em]"
            onClick={async () => {
              const res = await apiFetch<{ imported: number }>('/api/admin/products/import/csv', {
                method: 'POST',
                authScope: 'admin',
                body: JSON.stringify({ csv: csvText }),
              });
              setCsvImportOpen(false);
              loadTab();
              showToast(`Imported ${res.imported} product(s)`, 'success');
            }}
          >
            Run CSV Import
          </Button>
        </div>
      </Modal>

      {/* COLLECTION EDITOR MODAL */}
      <Modal
        open={Boolean(editingCollection)}
        onClose={() => setEditingCollection(null)}
        title={editingCollection?.id ? `Edit ${editingCollection.title}` : 'Create Collection'}
      >
        {editingCollection && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const payload = {
                ...editingCollection,
                slug: editingCollection.slug || editingCollection.title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
              };
              if (editingCollection.id) {
                await apiFetch(`/api/admin/collections/${editingCollection.id}`, {
                  method: 'PUT',
                  authScope: 'admin',
                  body: JSON.stringify(payload),
                });
              } else {
                await apiFetch('/api/admin/collections', {
                  method: 'POST',
                  authScope: 'admin',
                  body: JSON.stringify(payload),
                });
              }
              setEditingCollection(null);
              loadTab();
              refreshBootstrap();
              showToast('Collection saved', 'success');
            }}
            className="space-y-4"
          >
            <Input
              label="Title"
              required
              value={editingCollection.title}
              onChange={(e) => setEditingCollection({ ...editingCollection, title: e.target.value })}
              className="!bg-[#1a1a1a]"
            />
            <Input
              label="Slug"
              value={editingCollection.slug}
              onChange={(e) => setEditingCollection({ ...editingCollection, slug: e.target.value })}
              className="!bg-[#1a1a1a]"
            />
            <Input
              label="Description"
              value={editingCollection.description}
              onChange={(e) => setEditingCollection({ ...editingCollection, description: e.target.value })}
              className="!bg-[#1a1a1a]"
            />
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#8a8a8a]">Collection Cover Photo</span>
                <label className="inline-flex items-center gap-1.5 border border-[#262626] bg-[#1a1a1a] px-2.5 py-1 text-xs font-medium text-[#f2efe9] hover:border-[#c9a45c] hover:text-[#c9a45c] transition-colors cursor-pointer">
                  <Upload className="h-3.5 w-3.5"/>
                  <span>{uploadingThemeTarget === 'collection' ? 'Uploading...' : 'Upload from Gallery'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingThemeTarget !== null}
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      setUploadingThemeTarget('collection');
                      try {
                        const url = await uploadGalleryPhoto(file);
                        setEditingCollection((prev: any) => ({ ...prev, image: url }));
                        showToast('Collection cover photo uploaded', 'success');
                      } catch (err: any) {
                        showToast(err.message || 'Failed to upload collection photo', 'error');
                      } finally {
                        setUploadingThemeTarget(null);
                      }
                    }}
                  />
                </label>
              </div>
              {editingCollection.image && (
                <div className="h-24 w-full overflow-hidden border border-[#262626] bg-[#1a1a1a]">
                  <ProductImage src={editingCollection.image} alt={editingCollection.title || 'Collection'} className="h-full w-full"/>
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-[#8a8a8a] mb-1">Collection Type</label>
              <select
                value={editingCollection.type}
                onChange={(e) => setEditingCollection({ ...editingCollection, type: e.target.value })}
                className="w-full border border-[#262626] bg-[#1a1a1a] px-3 py-2 text-xs text-[#f2efe9] focus:border-[#c9a45c] focus:outline-none"
              >
                <option value="manual">Manual (Pick Products)</option>
                <option value="automatic">Automatic (Rule Builder)</option>
              </select>
            </div>

            {editingCollection.type === 'automatic' ? (
              <div className="space-y-2 border border-[#262626] bg-[#1a1a1a] p-3 text-xs">
                <p className="font-semibold text-[#c9a45c]">Automatic Rule</p>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={editingCollection.rules?.[0]?.field || 'price'}
                    onChange={(e) =>
                      setEditingCollection({
                        ...editingCollection,
                        rules: [{ ...(editingCollection.rules?.[0] || { operator: 'lt', value: 10000 }), field: e.target.value }],
                      })
                    }
                    className="border border-[#262626] bg-[#121212] px-2 py-1 text-[#f2efe9]"
                  >
                    <option value="price">Price</option>
                    <option value="tag">Tag</option>
                    <option value="is_new">Is New (1)</option>
                  </select>
                  <select
                    value={editingCollection.rules?.[0]?.operator || 'lt'}
                    onChange={(e) =>
                      setEditingCollection({
                        ...editingCollection,
                        rules: [{ ...(editingCollection.rules?.[0] || { field: 'price', value: 10000 }), operator: e.target.value }],
                      })
                    }
                    className="border border-[#262626] bg-[#121212] px-2 py-1 text-[#f2efe9]"
                  >
                    <option value="lt">Less than</option>
                    <option value="gt">Greater than</option>
                    <option value="eq">Equals</option>
                    <option value="contains">Contains</option>
                  </select>
                  <input
                    value={editingCollection.rules?.[0]?.value ?? ''}
                    onChange={(e) =>
                      setEditingCollection({
                        ...editingCollection,
                        rules: [{ ...(editingCollection.rules?.[0] || { field: 'price', operator: 'lt' }), value: e.target.value }],
                      })
                    }
                    className="border border-[#262626] bg-[#121212] px-2 py-1 text-[#f2efe9]"
                  />
                </div>
              </div>
            ) : (
              <div className="max-h-40 overflow-y-auto border border-[#262626] bg-[#1a1a1a] p-2 space-y-1 text-xs">
                {products.map((p) => {
                  const checked = (editingCollection.product_ids || []).includes(p.id);
                  return (
                    <label key={p.id} className="flex items-center gap-2 cursor-pointer py-1 text-[#f2efe9]">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const curr = editingCollection.product_ids || [];
                          setEditingCollection({
                            ...editingCollection,
                            product_ids: e.target.checked ? [...curr, p.id] : curr.filter((id: number) => id !== p.id),
                          });
                        }}
                        className="accent-[#c9a45c]"
                      />
                      <span>{p.title}</span>
                    </label>
                  );
                })}
              </div>
            )}

            <Button type="submit" className="w-full uppercase tracking-[0.1em]">
              Save Collection
            </Button>
          </form>
        )}
      </Modal>

      {/* Delete Product Confirmation Modal */}
      <Modal
        open={Boolean(deletingProduct)}
        onClose={() => {
          if (!isDeletingProduct) setDeletingProduct(null);
        }}
        title="Delete Product"
        maxWidth="max-w-md"
      >
        {deletingProduct && (
          <div className="space-y-4">
            <p className="text-sm text-[#f2efe9]">Delete this product? This cannot be undone.</p>
            <div className="border border-[#262626] bg-[#1a1a1a] px-3.5 py-2.5 text-xs">
              <p className="font-semibold text-[#f2efe9]">{deletingProduct.title}</p>
              <p className="text-[#8a8a8a]">{deletingProduct.vendor} · {deletingProduct.variants.length} variant(s)</p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isDeletingProduct}
                onClick={() => setDeletingProduct(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={isDeletingProduct}
                onClick={async () => {
                  const target = deletingProduct;
                  setIsDeletingProduct(true);
                  try {
                    await apiFetch(`/api/admin/products/${target.id}`, {
                      method: 'DELETE',
                      authScope: 'admin',
                    });
                    setProducts((prev) => prev.filter((item) => item.id !== target.id));
                    setSelectedProductIds((prev) => prev.filter((id) => id !== target.id));
                    setDeletingProduct(null);
                    await refreshBootstrap();
                    showToast('Product deleted', 'success');
                  } catch (err: any) {
                    showToast(err?.message || 'Failed to delete product', 'error');
                  } finally {
                    setIsDeletingProduct(false);
                  }
                }}
              >
                {isDeletingProduct ? 'Deleting...' : 'Delete'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
      {/* Clear Demo Orders Confirmation Modal */}
      <Modal
        open={confirmClearDemoOpen}
        onClose={() => {
          if (!clearingDemoOrders) setConfirmClearDemoOpen(false);
        }}
        title="Clear Sample Demo Orders"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#f2efe9]">
            Clear seeded sample orders (#1001 & #1002)? Real customer orders will not be touched.
          </p>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={clearingDemoOrders}
              onClick={() => setConfirmClearDemoOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={clearingDemoOrders}
              onClick={async () => {
                setClearingDemoOrders(true);
                try {
                  const res = await apiFetch<{ deletedOrders: number }>('/api/admin/launch-cleanup', {
                    method: 'POST',
                    authScope: 'admin',
                  });
                  setConfirmClearDemoOpen(false);
                  showToast(
                    res.deletedOrders > 0 ? `Removed ${res.deletedOrders} sample demo order(s)` : 'No sample demo orders remaining',
                    'success'
                  );
                  loadTab();
                } catch (err: any) {
                  showToast(err?.message || 'Failed to clear demo orders', 'error');
                } finally {
                  setClearingDemoOrders(false);
                }
              }}
            >
              {clearingDemoOrders ? 'Clearing...' : 'Clear Demo Orders'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* MARK AS PAID VERIFICATION WARNING MODAL */}
      <Modal
        open={Boolean(approvingOrder)}
        onClose={() => {
          if (!verifyingPaymentAction) setApprovingOrder(null);
        }}
        title={approvingOrder ? `Verify & Mark Paid — ${approvingOrder.order_number}` : 'Verify Payment'}
        maxWidth="max-w-md"
      >
        {approvingOrder && (
          <div className="space-y-4">
            <div className="border border-[#e0a43a]/50 bg-[#e0a43a]/12 p-4 flex items-start gap-3 text-xs">
              <AlertTriangle className="h-5 w-5 text-[#e0a43a] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-[#e0a43a] uppercase tracking-wider">Verification Required</p>
                <p className="text-[#f2efe9] font-medium">
                  Bank app mein transaction ID aur amount verify kar lein.
                </p>
              </div>
            </div>

            <div className="border border-[#262626] bg-[#1a1a1a] p-4 text-xs space-y-1.5">
              <p className="text-[#8a8a8a]">
                Customer: <strong className="text-[#f2efe9]">{approvingOrder.shipping_address?.name || approvingOrder.email}</strong>
              </p>
              <p className="text-[#8a8a8a]">
                Expected Amount: <strong className="text-[#c9a45c]">{formatMoney(approvingOrder.total, 'PKR')}</strong>
              </p>
              <p className="text-[#8a8a8a]">
                Transaction ID: <strong className="font-mono text-[#f2efe9]">{approvingOrder.payment_reference || approvingOrder.gateway_transaction_id || 'None submitted'}</strong>
              </p>
            </div>

            {approvingOrder.payment_proof_signed_url && (
              <img
                src={approvingOrder.payment_proof_signed_url}
                alt="Payment receipt"
                loading="lazy"
                decoding="async"
                className="w-full max-h-60 object-contain border border-[#262626] bg-[#0a0a0a]"
              />
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={verifyingPaymentAction}
                onClick={() => setApprovingOrder(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={verifyingPaymentAction}
                onClick={async () => {
                  setVerifyingPaymentAction(true);
                  try {
                    await apiFetch(`/api/admin/payments/${approvingOrder.id}/verify`, {
                      method: 'POST',
                      authScope: 'admin',
                      body: JSON.stringify({ action: 'approve' }),
                    });
                    setApprovingOrder(null);
                    setActiveOrder(null);
                    showToast(`Order ${approvingOrder.order_number} marked as Paid`, 'success');
                    loadTab();
                  } catch (err: any) {
                    showToast(err.message || 'Failed to mark payment as paid', 'error');
                  } finally {
                    setVerifyingPaymentAction(false);
                  }
                }}
              >
                {verifyingPaymentAction ? 'Confirming...' : 'Confirm & Mark as Paid'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* REJECT PAYMENT REASON MODAL */}
      <Modal
        open={Boolean(rejectingOrder)}
        onClose={() => {
          if (!verifyingPaymentAction) setRejectingOrder(null);
        }}
        title={rejectingOrder ? `Reject Payment — ${rejectingOrder.order_number}` : 'Reject Payment'}
        maxWidth="max-w-md"
      >
        {rejectingOrder && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (rejectReason.trim().length < 3) {
                showToast('Please enter a clear rejection reason.', 'error');
                return;
              }
              setVerifyingPaymentAction(true);
              try {
                await apiFetch(`/api/admin/payments/${rejectingOrder.id}/verify`, {
                  method: 'POST',
                  authScope: 'admin',
                  body: JSON.stringify({ action: 'reject', reason: rejectReason.trim() }),
                });
                setRejectingOrder(null);
                setActiveOrder(null);
                showToast(`Payment rejected for ${rejectingOrder.order_number}`, 'success');
                loadTab();
              } catch (err: any) {
                showToast(err.message || 'Failed to reject payment', 'error');
              } finally {
                setVerifyingPaymentAction(false);
              }
            }}
            className="space-y-4"
          >
            <p className="text-xs text-[#8a8a8a]">
              The customer will be notified by email and can resubmit a valid Transaction ID and screenshot using their Pay Now link.
            </p>
            <Input
              label="Rejection Reason *"
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Amount mismatch or unreadable receipt screenshot"
              className="!bg-[#1a1a1a]"
            />
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={verifyingPaymentAction}
                onClick={() => setRejectingOrder(null)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="danger" size="sm" disabled={verifyingPaymentAction}>
                {verifyingPaymentAction ? 'Rejecting...' : 'Reject Payment'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* PAYMENT PROOF SCREENSHOT LIGHTBOX */}
      <Modal
        open={Boolean(proofPreviewUrl)}
        onClose={() => setProofPreviewUrl(null)}
        title="Payment Receipt Screenshot"
        maxWidth="max-w-2xl"
      >
        {proofPreviewUrl && (
          <div className="space-y-4">
            <img
              src={proofPreviewUrl}
              alt="Customer payment receipt"
              loading="lazy"
              decoding="async"
              className="w-full max-h-[75vh] object-contain border border-[#262626] bg-[#0a0a0a]"
            />
            <div className="flex justify-end">
              <Button type="button" variant="outline" size="sm" onClick={() => setProofPreviewUrl(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
