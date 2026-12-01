import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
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
  Settings,
  ShoppingCart,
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
import { Badge, Button, Input, Modal, ProductImage, Tabs } from '../components/ui/DesignSystem';
import type { Collection, Order, Product, Review, ShippingZone, StaffUser } from '../types/store';

type AdminTab =
  | 'dashboard'
  | 'orders'
  | 'products'
  | 'inventory'
  | 'collections'
  | 'customers'
  | 'discounts'
  | 'reviews'
  | 'marketing'
  | 'theme'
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

  // Module data states
  const [dashData, setDashData] = useState<any>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('');
  const [selectedOrderIds, setSelectedOrderIds] = useState<number[]>([]);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [printMode, setPrintMode] = useState<'invoice' | 'packing' | 'label' | null>(null);
  const [returnsList, setReturnsList] = useState<any[]>([]);

  const [products, setProducts] = useState<Product[]>([]);
  const [productSearch, setProductSearch] = useState('');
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
  const [newPost, setNewPost] = useState({ title: '', excerpt: '', content: '' });
  const [uploadingThemeTarget, setUploadingThemeTarget] = useState<'bg' | 'hero' | 'product' | 'collection' | null>(null);
  const heroFileInputRef = useRef<HTMLInputElement>(null);
  const [heroLocalPreview, setHeroLocalPreview] = useState<string | null>(null);
  const [heroUploadStatus, setHeroUploadStatus] = useState<{ tone: 'idle' | 'loading' | 'success' | 'error'; message: string }>({
    tone: 'idle',
    message: '',
  });
  const [savingHeroSection, setSavingHeroSection] = useState(false);

  const uploadGalleryPhoto = async (file: File): Promise<string> => {
    if (!file.type.startsWith('image/')) {
      throw new Error('Please select a valid image file from your gallery.');
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read the selected image.'));
      reader.onload = () => {
        const raw = String(reader.result || '');
        if (file.type === 'image/gif') {
          resolve(raw);
          return;
        }
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image file.'));
        img.onload = () => {
          const maxWidth = 2000;
          let { width, height } = img;
          if (width > maxWidth || height > maxWidth) {
            const ratio = Math.min(maxWidth / width, maxWidth / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(raw);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const webpUrl = canvas.toDataURL('image/webp', 0.8);
          if (webpUrl.startsWith('data:image/webp')) {
            resolve(webpUrl);
            return;
          }
          resolve(canvas.toDataURL('image/jpeg', 0.8));
        };
        img.src = raw;
      };
      reader.readAsDataURL(file);
    });

    const uploaded = await apiFetch<{ url: string }>('/api/admin/upload', {
      method: 'POST',
      authScope: 'admin',
      body: JSON.stringify({ dataUrl }),
    });
    return uploaded.url;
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
    return <div className="p-16 text-center text-sm text-[#52525B]">Checking merchant console access...</div>;
  }

  if (!staff) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center px-4 py-12 bg-[#F2F0EB]">
        <div className="w-full max-w-md rounded-lg border border-[#E4E1DA] bg-white p-8 space-y-6 shadow-sm">
          <div className="space-y-1">
            <p className="text-xs font-mono uppercase tracking-[0.16em] text-[#14452F]">{settings?.store_name || 'Outfits By KD'} Console</p>
            <h1 className="font-display text-2xl font-semibold text-[#18181B]">
              {isClaimMode ? 'Set Up Store Owner Access' : 'Merchant Admin Sign In'}
            </h1>
            <p className="text-xs text-[#52525B] leading-relaxed">
              {isClaimMode
                ? 'Choose your admin name, email, and password (8+ characters) to unlock the Merchant Admin Panel. You can edit these anytime in Settings.'
                : 'Sign in with your admin email and password.'}
            </p>
          </div>
          {authError && (
            <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B]">
              {authError}
            </div>
          )}
          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {isClaimMode && (
              <Input label="Admin / Owner Name" required value={authName} onChange={(e) => setAuthName(e.target.value)} placeholder="e.g. KD Studio Owner" />
            )}
            <Input
              label="Admin Email"
              type="email"
              required={isClaimMode}
              value={authEmail}
              onChange={(e) => setAuthEmail(e.target.value)}
              placeholder="mansoorbalti112@gmail.com"
            />
            <div className="space-y-1.5">
              <label className="block text-xs font-medium tracking-wide text-[#3F3F46]">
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
                  className="w-full rounded-md border border-[#D6D2C9] bg-[#FAF9F6] px-3.5 py-2.5 pr-10 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#14452F] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowAuthPassword((v) => !v)}
                  aria-label={showAuthPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-[#18181B] cursor-pointer"
                >
                  {showAuthPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={authSubmitting}>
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
              className="w-full text-xs text-[#14452F] underline underline-offset-4 hover:opacity-80 cursor-pointer"
            >
              {forceLoginMode ? '← Set up new Owner Name & Password instead' : 'Sign in with environment passcode instead'}
            </button>
          )}
          <button type="button" onClick={() => navigate('/')} className="w-full text-xs text-[#52525B] hover:text-[#18181B] cursor-pointer">
            ← Return to Storefront
          </button>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: any }> = [
    { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
    { id: 'orders', label: 'Orders & Returns', icon: ShoppingCart },
    { id: 'products', label: 'Products', icon: Package },
    { id: 'inventory', label: 'Inventory', icon: Warehouse },
    { id: 'collections', label: 'Collections', icon: Layers },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'discounts', label: 'Discounts', icon: Percent },
    { id: 'reviews', label: 'Reviews', icon: MessageSquare },
    { id: 'marketing', label: 'Marketing', icon: Mail },
    { id: 'theme', label: 'Theme & Content', icon: Palette },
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
      is_featured: true,
      is_new: true,
      selling_price: '',
      original_price: '',
      images: [{ url: '/src/assets/images/product_kurta_ivory_1796040730669.jpg', alt_text: '' }],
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

  return (
    <div className="min-h-screen flex bg-[#F7F6F2] text-[#18181B]">
      {/* Left Sidebar */}
      <aside className="w-60 shrink-0 border-r border-[#E4E1DA] bg-white hidden md:flex flex-col justify-between no-print">
        <div className="p-4 space-y-6">
          <div className="px-2 pt-1">
            <p className="font-display text-lg font-semibold tracking-wider">{settings?.logo_text || 'OUTFITS BY KD'}</p>
            <p className="text-[11px] text-[#71717A] capitalize">{staff.role} · {staff.name}</p>
          </div>
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    active ? 'bg-[#14452F] text-white' : 'text-[#3F3F46] hover:bg-[#F2F0EB]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#E4E1DA] space-y-2">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex w-full items-center gap-2 rounded-md border border-[#D6D2C9] px-3 py-2 text-xs font-medium hover:bg-[#F2F0EB] cursor-pointer"
          >
            <Store className="h-3.5 w-3.5" />
            <span>View Live Store</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              await apiFetch('/api/admin/auth/logout', { method: 'POST', authScope: 'admin' });
              setAdminMemoryToken(null);
              setStaff(null);
            }}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 flex flex-col">
        {/* Top Mobile + Breadcrumb Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E1DA] bg-white px-6 py-3.5 no-print">
          <div className="flex items-center gap-3">
            <select
              value={tab}
              onChange={(e) => setTab(e.target.value as AdminTab)}
              className="md:hidden rounded border border-[#D6D2C9] px-2.5 py-1.5 text-xs font-medium"
            >
              {navItems.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.label}
                </option>
              ))}
            </select>
            <span className="text-xs font-medium text-[#71717A]">
              Admin / <strong className="text-[#18181B] capitalize">{tab}</strong>
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => navigate('/')} className="text-xs font-medium text-[#14452F] hover:underline cursor-pointer">
              Storefront ↗
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6 max-w-[1280px] w-full">
          {/* 1. DASHBOARD & ANALYTICS */}
          {tab === 'dashboard' && dashData && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="font-display text-2xl font-semibold">Store Overview & Analytics</h1>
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
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Total Revenue', val: formatMoney(dashData.metrics.revenue, 'PKR') },
                  { label: 'Orders', val: String(dashData.metrics.ordersCount) },
                  { label: 'Average Order Value', val: formatMoney(dashData.metrics.aov, 'PKR') },
                  { label: 'Abandoned Carts', val: String(dashData.metrics.abandonedCount) },
                ].map((kpi) => (
                  <div key={kpi.label} className="rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-1">
                    <p className="text-xs text-[#71717A]">{kpi.label}</p>
                    <p className="text-2xl font-semibold tabular-nums">{kpi.val}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Sales Over Time Chart */}
                <div className="lg:col-span-7 rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold">Revenue Over Time</h2>
                    <span className="text-xs text-[#71717A] tabular-nums">
                      New vs Returning: {dashData.metrics.newCustomers} / {dashData.metrics.returningCustomers}
                    </span>
                  </div>
                  {dashData.salesByDay.length === 0 ? (
                    <p className="text-xs text-[#71717A] py-8 text-center">No sales recorded in this range.</p>
                  ) : (
                    <div className="flex items-end gap-2 h-44 pt-4">
                      {(() => {
                        const maxRev = Math.max(...dashData.salesByDay.map((d: any) => d.revenue), 1);
                        return dashData.salesByDay.map((d: any) => (
                          <div key={d.day} className="flex-1 flex flex-col items-center gap-1.5 min-w-[28px]">
                            <div
                              className="w-full rounded-t bg-[#14452F]"
                              style={{ height: `${Math.max(10, Math.round((d.revenue / maxRev) * 130))}px` }}
                              title={`${d.day}: Rs. ${d.revenue.toLocaleString()}`}
                            />
                            <span className="text-[10px] font-mono text-[#71717A]">{d.day.slice(5)}</span>
                          </div>
                        ));
                      })()}
                    </div>
                  )}
                </div>

                {/* City-wise Pakistan Sales */}
                <div className="lg:col-span-5 rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-4">
                  <h2 className="text-sm font-semibold">Sales by Pakistani City</h2>
                  <div className="space-y-2.5 text-xs">
                    {dashData.citySales.map((c: any) => (
                      <div key={c.city} className="flex items-center justify-between border-b border-[#E4E1DA] pb-2">
                        <span className="font-medium">{c.city} ({c.orders})</span>
                        <span className="font-mono tabular-nums">{formatMoney(c.revenue, 'PKR')}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Low Stock Alerts */}
                <div className="rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-3">
                  <h2 className="text-sm font-semibold">Low Stock Alerts</h2>
                  {dashData.lowStockVariants.length === 0 ? (
                    <p className="text-xs text-[#71717A]">All variants are well stocked.</p>
                  ) : (
                    <div className="divide-y divide-[#E4E1DA] text-xs">
                      {dashData.lowStockVariants.map((v: any) => (
                        <div key={v.id} className="py-2 flex items-center justify-between">
                          <div>
                            <p className="font-medium">{v.product_title}</p>
                            <p className="text-[#71717A] font-mono">{v.sku} · {v.option1} {v.option2}</p>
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
                <div className="rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-3">
                  <h2 className="text-sm font-semibold">Top Selling Pieces</h2>
                  <div className="divide-y divide-[#E4E1DA] text-xs">
                    {dashData.topProducts.map((tp: any) => (
                      <div key={tp.product_id} className="py-2 flex items-center justify-between">
                        <span>{tp.title} ({tp.units_sold} sold)</span>
                        <span className="font-mono font-semibold tabular-nums">{formatMoney(tp.revenue, 'PKR')}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 2. ORDERS & RETURNS */}
          {tab === 'orders' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-display text-2xl font-semibold">Orders & Returns</h1>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search #, email, city..."
                    className="rounded border border-[#D6D2C9] bg-white px-3 py-1.5 text-xs"
                  />
                  <select
                    value={orderStatusFilter}
                    onChange={(e) => setOrderStatusFilter(e.target.value)}
                    className="rounded border border-[#D6D2C9] bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="">All Statuses</option>
                    {['placed', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <a href="/api/admin/orders/export/csv" className="inline-flex items-center gap-1.5 rounded border border-[#D6D2C9] bg-white px-3 py-1.5 text-xs font-medium hover:bg-[#F2F0EB]">
                    <Download className="h-3.5 w-3.5" />
                    Export CSV
                  </a>
                </div>
              </div>

              {selectedOrderIds.length > 0 && (
                <div className="flex items-center gap-3 rounded bg-[#F2F0EB] px-4 py-2.5 text-xs">
                  <span>{selectedOrderIds.length} selected</span>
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

              <div className="overflow-x-auto rounded-lg border border-[#E4E1DA] bg-white">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-[#E4E1DA] bg-[#F2F0EB] text-[#52525B]">
                    <tr>
                      <th className="p-3 w-8">
                        <input
                          type="checkbox"
                          checked={selectedOrderIds.length === orders.length && orders.length > 0}
                          onChange={(e) => setSelectedOrderIds(e.target.checked ? orders.map((o) => o.id) : [])}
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
                  <tbody className="divide-y divide-[#E4E1DA]">
                    {orders.map((o) => (
                      <tr key={o.id} className="hover:bg-[#FAF9F6]">
                        <td className="p-3">
                          <input
                            type="checkbox"
                            checked={selectedOrderIds.includes(o.id)}
                            onChange={(e) =>
                              setSelectedOrderIds((prev) =>
                                e.target.checked ? [...prev, o.id] : prev.filter((id) => id !== o.id)
                              )
                            }
                          />
                        </td>
                        <td className="p-3 font-mono font-semibold">{o.order_number}</td>
                        <td className="p-3">
                          <p className="font-medium">{o.shipping_address?.name || o.email}</p>
                          <p className="text-[#71717A]">{o.phone}</p>
                        </td>
                        <td className="p-3">{o.shipping_address?.city}</td>
                        <td className="p-3 uppercase">{o.payment_method} ({o.payment_status})</td>
                        <td className="p-3">
                          <Badge tone={o.order_status === 'delivered' ? 'success' : o.order_status === 'cancelled' ? 'danger' : 'accent'}>
                            {o.order_status}
                          </Badge>
                        </td>
                        <td className="p-3 text-right font-semibold">{formatMoney(o.total, 'PKR')}</td>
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
                <div className="rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-3">
                  <h2 className="text-sm font-semibold">Return & Refund Requests</h2>
                  <div className="divide-y divide-[#E4E1DA] text-xs">
                    {returnsList.map((r) => (
                      <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <p className="font-mono font-semibold">{r.order_number} · {r.customer_email}</p>
                          <p className="text-[#52525B]">{r.reason} · Refund Est: {formatMoney(r.refund_amount, 'PKR')}</p>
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
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-display text-2xl font-semibold">Products ({products.length})</h1>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Filter products..."
                    className="rounded border border-[#D6D2C9] bg-white px-3 py-1.5 text-xs"
                  />
                  <Button size="sm" variant="outline" onClick={() => setCsvImportOpen(true)}>
                    <Upload className="h-3.5 w-3.5" />
                    Import CSV
                  </Button>
                  <a href="/api/admin/products/export/csv" className="inline-flex items-center gap-1.5 rounded border border-[#D6D2C9] bg-white px-3 py-1.5 text-xs font-medium">
                    <Download className="h-3.5 w-3.5" />
                    Export
                  </a>
                  <Button size="sm" onClick={openNewProduct}>
                    <Plus className="h-3.5 w-3.5" />
                    Add Product
                  </Button>
                </div>
              </div>

              {selectedProductIds.length > 0 && (
                <div className="flex items-center gap-2 rounded bg-[#F2F0EB] px-4 py-2 text-xs">
                  <span>{selectedProductIds.length} selected</span>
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

              <div className="overflow-x-auto rounded-lg border border-[#E4E1DA] bg-white">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-[#E4E1DA] bg-[#F2F0EB] text-[#52525B]">
                    <tr>
                      <th className="p-3 w-8">
                        <input
                          type="checkbox"
                          checked={selectedProductIds.length === products.length && products.length > 0}
                          onChange={(e) => setSelectedProductIds(e.target.checked ? products.map((p) => p.id) : [])}
                        />
                      </th>
                      <th className="p-3">Product</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Inventory</th>
                      <th className="p-3">Price</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E1DA]">
                    {products
                      .filter((p) => p.title.toLowerCase().includes(productSearch.toLowerCase()))
                      .map((p) => {
                        const totalStock = p.variants.reduce((s, v) => s + v.stock_quantity, 0);
                        return (
                          <tr key={p.id} className="hover:bg-[#FAF9F6]">
                            <td className="p-3">
                              <input
                                type="checkbox"
                                checked={selectedProductIds.includes(p.id)}
                                onChange={(e) =>
                                  setSelectedProductIds((prev) =>
                                    e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id)
                                  )
                                }
                              />
                            </td>
                            <td className="p-3 flex items-center gap-3">
                              <ProductImage src={p.images[0]?.url} alt={p.title} className="h-10 w-10 rounded border shrink-0" />
                              <div>
                                <p className="font-semibold text-[#18181B]">{p.title}</p>
                                <p className="text-[#71717A]">{p.vendor} · {p.variants.length} variant(s)</p>
                              </div>
                            </td>
                            <td className="p-3">
                              <Badge tone={p.status === 'active' ? 'success' : 'neutral'}>{p.status}</Badge>
                            </td>
                            <td className="p-3">{totalStock} in stock</td>
                            <td className="p-3 font-medium">{formatMoney(p.variants[0]?.price || 0, 'PKR')}</td>
                            <td className="p-3 text-right space-x-2">
                              <button
                                type="button"
                                onClick={() => {
                                  const cloned = JSON.parse(JSON.stringify(p));
                                  const firstPrice = Number(cloned.variants?.[0]?.price || 0);
                                  const firstCompare = Number(cloned.variants?.[0]?.compare_at_price || 0);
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
                                className="text-[#14452F] font-medium hover:underline cursor-pointer"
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
                                className="text-[#52525B] hover:text-[#18181B] cursor-pointer"
                                title="Duplicate"
                              >
                                <Copy className="h-3.5 w-3.5 inline" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingProduct(p)}
                                className="text-[#B91C1C] hover:text-[#991B1B] cursor-pointer"
                                title="Delete"
                                aria-label={`Delete ${p.title}`}
                              >
                                <Trash2 className="h-3.5 w-3.5 inline" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. INVENTORY */}
          {tab === 'inventory' && (
            <div className="space-y-6">
              <h1 className="font-display text-2xl font-semibold">Inventory Matrix</h1>
              <div className="overflow-x-auto rounded-lg border border-[#E4E1DA] bg-white">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-[#E4E1DA] bg-[#F2F0EB]">
                    <tr>
                      <th className="p-3">SKU</th>
                      <th className="p-3">Product & Variant</th>
                      <th className="p-3">Available</th>
                      <th className="p-3">Adjust Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E1DA]">
                    {inventoryItems.map((it) => (
                      <tr key={it.id}>
                        <td className="p-3 font-mono">{it.sku}</td>
                        <td className="p-3">
                          <span className="font-medium">{it.product_title}</span> · {it.option1} {it.option2}
                        </td>
                        <td className="p-3">
                          <Badge tone={it.stock_quantity <= 5 ? 'warning' : 'success'}>{it.stock_quantity}</Badge>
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
                            className="w-20 rounded border border-[#D6D2C9] px-2 py-1 text-xs"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-3">
                <h2 className="text-sm font-semibold">Recent Stock History</h2>
                <div className="divide-y divide-[#E4E1DA] text-xs tabular-nums">
                  {stockHistory.map((h) => (
                    <div key={h.id} className="py-2 flex justify-between">
                      <span>{h.product_title} ({h.sku}) · {h.reason}</span>
                      <span className="font-mono">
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
              <div className="flex items-center justify-between">
                <h1 className="font-display text-2xl font-semibold">Collections (Manual & Automatic)</h1>
                <Button
                  size="sm"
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
                  <Plus className="h-3.5 w-3.5" />
                  New Collection
                </Button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {collectionsList.map((c) => (
                  <div key={c.id} className="rounded-lg border border-[#E4E1DA] bg-white p-5 flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-sm">{c.title}</h3>
                        <Badge tone="accent">{c.type}</Badge>
                      </div>
                      <p className="text-xs text-[#52525B]">{c.description}</p>
                      <p className="text-[11px] font-mono text-[#71717A]">/collections/{c.slug}</p>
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
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-display text-2xl font-semibold">Customers & Segments</h1>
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
              </div>
              <div className="overflow-x-auto rounded-lg border border-[#E4E1DA] bg-white">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="border-b border-[#E4E1DA] bg-[#F2F0EB]">
                    <tr>
                      <th className="p-3">Customer</th>
                      <th className="p-3">Phone</th>
                      <th className="p-3">Orders</th>
                      <th className="p-3">Total Spent</th>
                      <th className="p-3">Store Credit</th>
                      <th className="p-3">Tags</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E1DA]">
                    {customersList
                      .filter((c) => {
                        if (customerSegment === 'vip') return c.total_spent >= 15000;
                        if (customerSegment === 'repeat') return c.orders_count >= 2;
                        if (customerSegment === 'new') return c.orders_count <= 1;
                        return true;
                      })
                      .map((c) => (
                        <tr key={c.id}>
                          <td className="p-3">
                            <p className="font-semibold">{c.name}</p>
                            <p className="text-[#71717A]">{c.email}</p>
                          </td>
                          <td className="p-3">{c.phone}</td>
                          <td className="p-3">{c.orders_count}</td>
                          <td className="p-3 font-semibold">{formatMoney(c.total_spent, 'PKR')}</td>
                          <td className="p-3 font-mono text-[#14452F]">{formatMoney(c.store_credit || 0, 'PKR')}</td>
                          <td className="p-3">{(c.tags || []).join(', ') || '—'}</td>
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
              <h1 className="font-display text-2xl font-semibold">Discounts & Gift Cards</h1>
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
                  className="lg:col-span-4 rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-3"
                >
                  <h2 className="text-sm font-semibold">Create Discount Code</h2>
                  <Input
                    label="Code"
                    required
                    value={newDiscount.code}
                    onChange={(e) => setNewDiscount({ ...newDiscount, code: e.target.value.toUpperCase() })}
                    placeholder="SUMMER20"
                  />
                  <div className="grid grid-cols-2 gap-3 items-end">
                    <div className="w-full space-y-1.5">
                      <label className="block text-xs font-medium text-[#3F3F46] leading-5">Type</label>
                      <select
                        value={newDiscount.type}
                        onChange={(e) => setNewDiscount({ ...newDiscount, type: e.target.value })}
                        className="w-full rounded-md border border-[#D6D2C9] bg-white px-3.5 py-2.5 text-sm text-[#18181B] min-h-[42px] focus:border-[#14452F] focus:outline-none focus:ring-1 focus:ring-[#14452F]"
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
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label="Min Order (Rs.)"
                      type="number"
                      value={newDiscount.min_order}
                      onChange={(e) => setNewDiscount({ ...newDiscount, min_order: Number(e.target.value) })}
                    />
                    <Input
                      label="Usage Limit"
                      type="number"
                      value={newDiscount.usage_limit}
                      onChange={(e) => setNewDiscount({ ...newDiscount, usage_limit: Number(e.target.value) })}
                    />
                  </div>
                  <Button type="submit" className="w-full" size="sm">
                    Create Code
                  </Button>
                </form>

                <div className="lg:col-span-8 space-y-4">
                  <div className="rounded-lg border border-[#E4E1DA] bg-white overflow-hidden">
                    <table className="w-full text-left text-xs tabular-nums">
                      <thead className="border-b border-[#E4E1DA] bg-[#F2F0EB]">
                        <tr>
                          <th className="p-3">Code</th>
                          <th className="p-3">Type</th>
                          <th className="p-3">Value</th>
                          <th className="p-3">Used</th>
                          <th className="p-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E4E1DA]">
                        {discounts.map((d) => (
                          <tr key={d.id}>
                            <td className="p-3 font-mono font-semibold">{d.code}</td>
                            <td className="p-3 capitalize">{d.type}</td>
                            <td className="p-3">{d.type === 'percentage' ? `${d.value}%` : formatMoney(d.value, 'PKR')}</td>
                            <td className="p-3">{d.used_count} / {d.usage_limit || '∞'}</td>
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
                  <div className="rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold">Gift Cards</h3>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          value={newGiftBalance}
                          onChange={(e) => setNewGiftBalance(Number(e.target.value))}
                          className="w-24 rounded border border-[#D6D2C9] px-2 py-1 text-xs"
                        />
                        <Button
                          size="sm"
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
                    <div className="divide-y divide-[#E4E1DA] text-xs tabular-nums">
                      {giftCards.map((g) => (
                        <div key={g.id} className="py-2 flex justify-between">
                          <span className="font-mono font-semibold">{g.code}</span>
                          <span>Balance: {formatMoney(g.balance, 'PKR')} / {formatMoney(g.initial_balance, 'PKR')}</span>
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
              <h1 className="font-display text-2xl font-semibold">Reviews Moderation</h1>
              <div className="space-y-3">
                {reviewsList.map((r) => (
                  <div key={r.id} className="rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-sm">{r.product_title} · {r.rating} ★</p>
                        <p className="text-xs text-[#71717A]">By {r.author_name}</p>
                      </div>
                      <Badge tone={r.status === 'approved' ? 'success' : r.status === 'rejected' ? 'danger' : 'warning'}>
                        {r.status}
                      </Badge>
                    </div>
                    <p className="text-sm text-[#3F3F46]">{r.body}</p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button
                        size="sm"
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
          {tab === 'marketing' && marketingData && (
            <div className="space-y-6">
              <h1 className="font-display text-2xl font-semibold">Marketing, Abandoned Carts & Email Logs</h1>

              <div className="rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-3">
                <h2 className="text-sm font-semibold">Abandoned Carts ({marketingData.abandonedCarts.length})</h2>
                {marketingData.abandonedCarts.length === 0 ? (
                  <p className="text-xs text-[#71717A]">No abandoned checkouts recorded yet.</p>
                ) : (
                  <div className="divide-y divide-[#E4E1DA] text-xs">
                    {marketingData.abandonedCarts.map((c: any) => (
                      <div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="font-medium">{c.email || c.phone || 'Guest'}</p>
                          <p className="text-[#71717A] tabular-nums">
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
                <div className="rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-3">
                  <h2 className="text-sm font-semibold">Newsletter Subscribers ({marketingData.subscribers.length})</h2>
                  <div className="divide-y divide-[#E4E1DA] text-xs max-h-64 overflow-y-auto">
                    {marketingData.subscribers.map((s: any) => (
                      <div key={s.id} className="py-2 flex justify-between">
                        <span>{s.email}</span>
                        <span className="text-[#71717A]">{new Date(s.subscribed_at).toLocaleDateString()}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-3">
                  <h2 className="text-sm font-semibold">Outbound Email Dispatch Log</h2>
                  <div className="divide-y divide-[#E4E1DA] text-xs max-h-64 overflow-y-auto">
                    {marketingData.emailLogs.map((l: any) => (
                      <div key={l.id} className="py-2 space-y-0.5">
                        <p className="font-medium">{l.subject}</p>
                        <p className="text-[#71717A]">To: {l.recipient} · {l.body_preview}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 10. THEME & CONTENT EDITOR */}
          {tab === 'theme' && contentData && (
            <div className="space-y-8">
              <div className="flex items-center justify-between">
                <h1 className="font-display text-2xl font-semibold">Theme & Content Editor</h1>
                <Button
                  size="sm"
                  onClick={async () => {
                    await apiFetch('/api/admin/homepage-sections', {
                      method: 'PUT',
                      authScope: 'admin',
                      body: JSON.stringify({ sections: contentData.sections }),
                    });
                    await refreshBootstrap();
                    showToast('Homepage layout saved & published', 'success');
                  }}
                >
                  Save Homepage Layout
                </Button>
              </div>

              {/* Theme Background Photo & Hero Banner Upload */}
              <div className="rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-5">
                <div>
                  <h2 className="text-sm font-semibold">Theme Background & Hero Banner Photos</h2>
                  <p className="text-xs text-[#71717A] mt-0.5">
                    Upload a photo from your device gallery to change the storefront background theme photo or homepage hero banner.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* Storefront Theme Background Photo */}
                  <div className="rounded-md border border-[#E4E1DA] bg-[#FAF9F6] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-[#18181B]">Storefront Theme Background Photo</p>
                      {settings?.bg_image && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch('/api/admin/theme-background', {
                              method: 'PATCH',
                              authScope: 'admin',
                              body: JSON.stringify({ bg_image: '' }),
                            });
                            await refreshBootstrap();
                            showToast('Storefront background reset to default studio canvas', 'success');
                          }}
                          className="text-[11px] text-[#B91C1C] hover:underline cursor-pointer"
                        >
                          Remove Photo
                        </button>
                      )}
                    </div>
                    <div className="h-36 w-full overflow-hidden rounded border border-[#E4E1DA] bg-[#FAF9F6] flex items-center justify-center">
                      {settings?.bg_image ? (
                        <img src={settings.bg_image} alt="Storefront background preview" className="h-full w-full object-cover" />
                      ) : (
                        <span className="text-xs text-[#71717A]">Default Studio Ivory (#FAF9F6)</span>
                      )}
                    </div>
                    <label className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#14452F] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0F3624] cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{uploadingThemeTarget === 'bg' ? 'Uploading photo...' : 'Upload Background Photo from Gallery'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingThemeTarget !== null}
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          setUploadingThemeTarget('bg');
                          try {
                            const url = await uploadGalleryPhoto(file);
                            await apiFetch('/api/admin/theme-background', {
                              method: 'PATCH',
                              authScope: 'admin',
                              body: JSON.stringify({ bg_image: url }),
                            });
                            await refreshBootstrap();
                            showToast('Theme background photo updated', 'success');
                          } catch (err: any) {
                            showToast(err.message || 'Failed to upload background photo', 'error');
                          } finally {
                            setUploadingThemeTarget(null);
                          }
                        }}
                      />
                    </label>
                  </div>

                  {/* Homepage Hero Banner Photo & Copy */}
                  {(() => {
                    const heroIdx = contentData.sections.findIndex((s: any) => s.type === 'hero');
                    const heroSec = heroIdx >= 0 ? contentData.sections[heroIdx] : null;
                    const defaultHeroImg = '/src/assets/images/hero_atelier_campaign_1796040730277.jpg';
                    const heroImg = heroLocalPreview || heroSec?.content?.image || defaultHeroImg;
                    const isCustomHeroImg = Boolean(heroSec?.content?.image && heroSec.content.image !== defaultHeroImg);

                    const updateHeroField = (patch: { title?: string; subtitle?: string; content?: Record<string, any> }) => {
                      if (heroIdx < 0) return;
                      const copy = [...contentData.sections];
                      copy[heroIdx] = {
                        ...copy[heroIdx],
                        ...(patch.title !== undefined ? { title: patch.title } : {}),
                        ...(patch.subtitle !== undefined ? { subtitle: patch.subtitle } : {}),
                        content: patch.content ? { ...(copy[heroIdx].content || {}), ...patch.content } : copy[heroIdx].content,
                      };
                      setContentData({ ...contentData, sections: copy });
                    };

                    return (
                      <div className="rounded-md border border-[#E4E1DA] bg-[#FAF9F6] p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-[#18181B]">Homepage Hero Banner & Text</p>
                          {heroSec && isCustomHeroImg && (
                            <button
                              type="button"
                              disabled={uploadingThemeTarget !== null || savingHeroSection}
                              onClick={async () => {
                                const copy = [...contentData.sections];
                                copy[heroIdx] = {
                                  ...copy[heroIdx],
                                  content: { ...(copy[heroIdx].content || {}), image: defaultHeroImg },
                                };
                                setContentData({ ...contentData, sections: copy });
                                setHeroLocalPreview(null);
                                setHeroUploadStatus({ tone: 'loading', message: 'Resetting banner to default image...' });
                                try {
                                  await apiFetch('/api/admin/homepage-sections', {
                                    method: 'PUT',
                                    authScope: 'admin',
                                    body: JSON.stringify({ sections: copy }),
                                  });
                                  await refreshBootstrap();
                                  setHeroUploadStatus({ tone: 'success', message: 'Hero banner reset to default.' });
                                  showToast('Hero banner reset to default', 'success');
                                } catch (err: any) {
                                  const msg = err.message || 'Failed to reset hero banner.';
                                  setHeroUploadStatus({ tone: 'error', message: msg });
                                  showToast(msg, 'error');
                                }
                              }}
                              className="text-[11px] font-medium text-[#B91C1C] hover:underline cursor-pointer disabled:opacity-50"
                            >
                              Remove / Reset to default
                            </button>
                          )}
                        </div>

                        <div className="relative h-40 w-full overflow-hidden rounded border border-[#E4E1DA] bg-[#18181B]">
                          <img src={heroImg} alt="Hero banner preview" className="h-full w-full object-cover object-center" />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />
                          <div className="absolute bottom-2.5 left-3 right-3 text-white">
                            <p className="font-display text-sm font-semibold line-clamp-1">{heroSec?.title || 'Hero Headline'}</p>
                            <p className="text-[11px] text-white/80 line-clamp-1">{heroSec?.content?.ctaText || 'Shop Now'}</p>
                          </div>
                        </div>

                        <input
                          ref={heroFileInputRef}
                          id="admin-hero-banner-file"
                          type="file"
                          accept="image/*"
                          disabled={uploadingThemeTarget !== null || !heroSec}
                          className="sr-only"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file || heroIdx < 0) return;

                            const previewUrl = URL.createObjectURL(file);
                            setHeroLocalPreview(previewUrl);
                            setUploadingThemeTarget('hero');
                            setHeroUploadStatus({ tone: 'loading', message: 'Optimizing & uploading hero banner...' });

                            try {
                              const url = await uploadGalleryPhoto(file);
                              const copy = [...contentData.sections];
                              copy[heroIdx] = {
                                ...copy[heroIdx],
                                content: { ...(copy[heroIdx].content || {}), image: url },
                              };
                              setContentData({ ...contentData, sections: copy });
                              await apiFetch('/api/admin/homepage-sections', {
                                method: 'PUT',
                                authScope: 'admin',
                                body: JSON.stringify({ sections: copy }),
                              });
                              await refreshBootstrap();
                              setHeroLocalPreview(null);
                              setHeroUploadStatus({ tone: 'success', message: 'Hero banner uploaded and published for all visitors.' });
                              showToast('Hero banner photo updated', 'success');
                            } catch (err: any) {
                              setHeroLocalPreview(null);
                              const msg = err.message || 'Failed to upload hero banner image.';
                              setHeroUploadStatus({ tone: 'error', message: msg });
                              showToast(msg, 'error');
                            } finally {
                              URL.revokeObjectURL(previewUrl);
                              setUploadingThemeTarget(null);
                            }
                          }}
                        />

                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="flex-1"
                            disabled={uploadingThemeTarget !== null || !heroSec}
                            onClick={() => heroFileInputRef.current?.click()}
                          >
                            <Upload className="h-3.5 w-3.5" />
                            <span>{uploadingThemeTarget === 'hero' ? 'Uploading photo...' : 'Upload Hero Banner Image'}</span>
                          </Button>
                          {heroSec && isCustomHeroImg && (
                            <Button
                              type="button"
                              size="sm"
                              variant="danger"
                              disabled={uploadingThemeTarget !== null || savingHeroSection}
                              onClick={async () => {
                                const copy = [...contentData.sections];
                                copy[heroIdx] = {
                                  ...copy[heroIdx],
                                  content: { ...(copy[heroIdx].content || {}), image: defaultHeroImg },
                                };
                                setContentData({ ...contentData, sections: copy });
                                setHeroLocalPreview(null);
                                setHeroUploadStatus({ tone: 'loading', message: 'Resetting banner to default...' });
                                try {
                                  await apiFetch('/api/admin/homepage-sections', {
                                    method: 'PUT',
                                    authScope: 'admin',
                                    body: JSON.stringify({ sections: copy }),
                                  });
                                  await refreshBootstrap();
                                  setHeroUploadStatus({ tone: 'success', message: 'Banner reset to default.' });
                                  showToast('Hero banner reset to default', 'success');
                                } catch (err: any) {
                                  const msg = err.message || 'Failed to reset banner.';
                                  setHeroUploadStatus({ tone: 'error', message: msg });
                                  showToast(msg, 'error');
                                }
                              }}
                            >
                              Reset
                            </Button>
                          )}
                        </div>

                        {heroUploadStatus.tone !== 'idle' && (
                          <div
                            className={`rounded px-3 py-2 text-xs border ${
                              heroUploadStatus.tone === 'error'
                                ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
                                : heroUploadStatus.tone === 'success'
                                ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
                                : 'border-[#D6D2C9] bg-white text-[#3F3F46]'
                            }`}
                          >
                            {heroUploadStatus.message}
                          </div>
                        )}

                        {heroSec && (
                          <div className="space-y-2.5 border-t border-[#E4E1DA] pt-3">
                            <Input
                              label="Hero Headline"
                              value={heroSec.title || ''}
                              onChange={(e) => updateHeroField({ title: e.target.value })}
                              placeholder="Crafted for Warm Days & Quiet Evenings"
                            />
                            <div>
                              <label className="block text-xs font-medium text-[#3F3F46] mb-1">Hero Sub-text</label>
                              <textarea
                                rows={2}
                                value={heroSec.subtitle || ''}
                                onChange={(e) => updateHeroField({ subtitle: e.target.value })}
                                className="w-full rounded-md border border-[#D6D2C9] bg-white px-3 py-2 text-xs text-[#18181B] focus:border-[#14452F] focus:outline-none"
                              />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <Input
                                label="Button Text"
                                value={heroSec.content?.ctaText || ''}
                                onChange={(e) => updateHeroField({ content: { ctaText: e.target.value } })}
                                placeholder="Shop Now"
                              />
                              <Input
                                label="Eyebrow Label"
                                value={heroSec.content?.eyebrow || ''}
                                onChange={(e) => updateHeroField({ content: { eyebrow: e.target.value } })}
                                placeholder="Autumn / Summer Atelier Edit"
                              />
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              className="w-full"
                              disabled={savingHeroSection}
                              onClick={async () => {
                                setSavingHeroSection(true);
                                try {
                                  await apiFetch('/api/admin/homepage-sections', {
                                    method: 'PUT',
                                    authScope: 'admin',
                                    body: JSON.stringify({ sections: contentData.sections }),
                                  });
                                  await refreshBootstrap();
                                  setHeroUploadStatus({ tone: 'success', message: 'Hero headline, sub-text, and button saved.' });
                                  showToast('Hero banner text saved & published', 'success');
                                } catch (err: any) {
                                  const msg = err.message || 'Failed to save hero banner text.';
                                  setHeroUploadStatus({ tone: 'error', message: msg });
                                  showToast(msg, 'error');
                                } finally {
                                  setSavingHeroSection(false);
                                }
                              }}
                            >
                              {savingHeroSection ? 'Saving Hero Text...' : 'Save Hero Headline & Button'}
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>

              <div className="rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-3">
                <h2 className="text-sm font-semibold">Homepage Sections (Reorder, Show/Hide & Edit Copy)</h2>
                <div className="space-y-3">
                  {contentData.sections.map((sec: any, idx: number) => (
                    <div key={sec.id} className="rounded border border-[#E4E1DA] p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => {
                            const copy = [...contentData.sections];
                            [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                            setContentData({ ...contentData, sections: copy });
                          }}
                          className="p-1.5 rounded border border-[#D6D2C9] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === contentData.sections.length - 1}
                          onClick={() => {
                            const copy = [...contentData.sections];
                            [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
                            setContentData({ ...contentData, sections: copy });
                          }}
                          className="p-1.5 rounded border border-[#D6D2C9] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={sec.title}
                          onChange={(e) => {
                            const copy = [...contentData.sections];
                            copy[idx].title = e.target.value;
                            setContentData({ ...contentData, sections: copy });
                          }}
                          className="rounded border border-[#D6D2C9] px-2.5 py-1.5 text-xs font-medium"
                        />
                        <input
                          type="text"
                          value={sec.subtitle}
                          onChange={(e) => {
                            const copy = [...contentData.sections];
                            copy[idx].subtitle = e.target.value;
                            setContentData({ ...contentData, sections: copy });
                          }}
                          className="rounded border border-[#D6D2C9] px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(sec.is_visible)}
                          onChange={(e) => {
                            const copy = [...contentData.sections];
                            copy[idx].is_visible = e.target.checked ? 1 : 0;
                            setContentData({ ...contentData, sections: copy });
                          }}
                        />
                        <span>Visible</span>
                      </label>
                    </div>
                  ))}
                </div>
              </div>

              {/* Blog Post Publisher */}
              <div className="rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-4">
                <h2 className="text-sm font-semibold">Publish Journal Article</h2>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await apiFetch('/api/admin/blog', { method: 'POST', authScope: 'admin', body: JSON.stringify(newPost) });
                    setNewPost({ title: '', excerpt: '', content: '' });
                    loadTab();
                    showToast('Journal article published', 'success');
                  }}
                  className="space-y-3"
                >
                  <Input label="Article Title" required value={newPost.title} onChange={(e) => setNewPost({ ...newPost, title: e.target.value })} />
                  <Input label="Excerpt" value={newPost.excerpt} onChange={(e) => setNewPost({ ...newPost, excerpt: e.target.value })} />
                  <textarea
                    required
                    rows={4}
                    value={newPost.content}
                    onChange={(e) => setNewPost({ ...newPost, content: e.target.value })}
                    placeholder="Article body..."
                    className="w-full rounded border border-[#D6D2C9] px-3 py-2 text-xs"
                  />
                  <Button type="submit" size="sm">
                    Publish Article
                  </Button>
                </form>
              </div>
            </div>
          )}

          {/* 11. SETTINGS */}
          {tab === 'settings' && settingsData && (
            <div className="space-y-8">
              <h1 className="font-display text-2xl font-semibold">Store Settings, Shipping Zones & Staff</h1>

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
                className="rounded-lg border border-[#E4E1DA] bg-white p-6 space-y-4"
              >
                <div>
                  <h2 className="text-sm font-semibold">Admin Account & Login Credentials</h2>
                  <p className="text-xs text-[#71717A]">Edit your admin display name, sign-in email, or update your password.</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-end">
                  <Input
                    label="Admin Name"
                    labelClassName="leading-5 whitespace-nowrap"
                    required
                    value={adminProfile.name}
                    onChange={(e) => setAdminProfile({ ...adminProfile, name: e.target.value })}
                  />
                  <Input
                    label="Admin Email"
                    labelClassName="leading-5 whitespace-nowrap"
                    type="email"
                    required
                    value={adminProfile.email}
                    onChange={(e) => setAdminProfile({ ...adminProfile, email: e.target.value })}
                  />
                  <Input
                    label="New Password (optional, 8+ characters)"
                    labelClassName="leading-5 whitespace-nowrap"
                    type="password"
                    minLength={8}
                    value={adminProfile.new_password}
                    onChange={(e) => setAdminProfile({ ...adminProfile, new_password: e.target.value })}
                    placeholder="Leave blank to keep current"
                  />
                </div>
                <Button type="submit" size="sm" disabled={savingProfile}>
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
                className="rounded-lg border border-[#E4E1DA] bg-white p-6 space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-end">
                  <Input
                    label="Store / Admin Panel Name"
                    labelClassName="leading-5 whitespace-nowrap"
                    value={settingsData.settings.store_name}
                    onChange={(e) => setSettingsData({ ...settingsData, settings: { ...settingsData.settings, store_name: e.target.value } })}
                  />
                  <Input
                    label="Brand Logo Text"
                    labelClassName="leading-5 whitespace-nowrap"
                    value={settingsData.settings.logo_text}
                    onChange={(e) => setSettingsData({ ...settingsData, settings: { ...settingsData.settings, logo_text: e.target.value } })}
                  />
                  <Input
                    label="WhatsApp Number"
                    labelClassName="leading-5 whitespace-nowrap"
                    value={settingsData.settings.whatsapp_number}
                    onChange={(e) => setSettingsData({ ...settingsData, settings: { ...settingsData.settings, whatsapp_number: e.target.value } })}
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
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                  <Input
                    label="GA4 Measurement ID"
                    labelClassName="leading-5 whitespace-nowrap"
                    value={settingsData.settings.ga4_id}
                    onChange={(e) => setSettingsData({ ...settingsData, settings: { ...settingsData.settings, ga4_id: e.target.value } })}
                    placeholder="G-XXXXXXXXXX"
                  />
                  <Input
                    label="Meta Pixel ID"
                    labelClassName="leading-5 whitespace-nowrap"
                    value={settingsData.settings.meta_pixel_id}
                    onChange={(e) => setSettingsData({ ...settingsData, settings: { ...settingsData.settings, meta_pixel_id: e.target.value } })}
                  />
                </div>
                <div className="flex flex-wrap gap-4 pt-2 text-xs">
                  {['cod', 'jazzcash', 'easypaisa', 'bank_transfer', 'card'].map((pm) => (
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
                      />
                      <span>{pm}</span>
                    </label>
                  ))}
                </div>
                <Button type="submit" size="sm">
                  Save Store Settings
                </Button>
              </form>

              {/* Shipping Zones */}
              <div className="rounded-lg border border-[#E4E1DA] bg-white p-6 space-y-4">
                <h2 className="text-sm font-semibold">Pakistan City Shipping Zones</h2>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <input
                    placeholder="City"
                    value={newZone.city}
                    onChange={(e) => setNewZone({ ...newZone, city: e.target.value })}
                    className="rounded border border-[#D6D2C9] px-2.5 py-1.5 text-xs"
                  />
                  <input
                    placeholder="Province"
                    value={newZone.province}
                    onChange={(e) => setNewZone({ ...newZone, province: e.target.value })}
                    className="rounded border border-[#D6D2C9] px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    placeholder="Rate (Rs.)"
                    value={newZone.base_rate}
                    onChange={(e) => setNewZone({ ...newZone, base_rate: Number(e.target.value) })}
                    className="rounded border border-[#D6D2C9] px-2.5 py-1.5 text-xs"
                  />
                  <input
                    placeholder="Est Days"
                    value={newZone.estimated_days}
                    onChange={(e) => setNewZone({ ...newZone, estimated_days: e.target.value })}
                    className="rounded border border-[#D6D2C9] px-2.5 py-1.5 text-xs"
                  />
                  <Button
                    size="sm"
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
                <div className="divide-y divide-[#E4E1DA] text-xs tabular-nums">
                  {settingsData.shippingZones.map((z: ShippingZone) => (
                    <div key={z.id} className="py-2 flex justify-between">
                      <span>{z.city} ({z.province}) · {z.estimated_days}</span>
                      <span className="font-mono">Rs. {z.base_rate} (Free ≥ Rs. {z.free_shipping_above})</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Staff & Audit Log */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-4">
                  <h2 className="text-sm font-semibold">Staff Accounts & Roles</h2>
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
                        className="rounded border border-[#D6D2C9] px-2.5 py-1.5 text-xs"
                      />
                      <input
                        placeholder="Email"
                        type="email"
                        required
                        value={newStaff.email}
                        onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })}
                        className="rounded border border-[#D6D2C9] px-2.5 py-1.5 text-xs"
                      />
                      <input
                        placeholder="Password (8+)"
                        type="password"
                        required
                        minLength={8}
                        value={newStaff.password}
                        onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })}
                        className="rounded border border-[#D6D2C9] px-2.5 py-1.5 text-xs"
                      />
                      <select
                        value={newStaff.role}
                        onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value as any })}
                        className="rounded border border-[#D6D2C9] px-2.5 py-1.5 text-xs bg-white"
                      >
                        <option value="manager">Manager</option>
                        <option value="staff">Staff</option>
                        <option value="owner">Owner</option>
                      </select>
                      <Button type="submit" size="sm" className="col-span-2">
                        Add Staff Member
                      </Button>
                    </form>
                  )}
                  <div className="divide-y divide-[#E4E1DA] text-xs">
                    {settingsData.staff.map((st: StaffUser) => (
                      <div key={st.id} className="py-2 flex justify-between">
                        <span>{st.name} ({st.email})</span>
                        <Badge>{st.role}</Badge>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-3">
                  <h2 className="text-sm font-semibold">Audit Log</h2>
                  <div className="divide-y divide-[#E4E1DA] text-xs max-h-64 overflow-y-auto">
                    {settingsData.auditLogs.map((log: any) => (
                      <div key={log.id} className="py-2">
                        <p className="font-medium">{log.action} · {log.entity_type} {log.entity_id || ''}</p>
                        <p className="text-[#71717A]">{log.staff_email} · {new Date(log.created_at).toLocaleString()}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {staff.role === 'owner' && (
                <div className="rounded-lg border border-[#E4E1DA] bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-semibold">Launch Readiness — Sample Demo Orders</h2>
                    <p className="text-xs text-[#71717A]">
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
              <div className="space-y-4 bg-white p-6 rounded border-2 border-[#18181B] max-w-md mx-auto">
                <div className="flex items-start justify-between border-b-2 border-[#18181B] pb-3">
                  <div>
                    <p className="font-display text-lg font-semibold tracking-wider">OUTFITS BY KD</p>
                    <p className="text-[11px] text-[#52525B]">{settings?.address || 'Lahore, Pakistan'} · {settings?.contact_phone || '+923709317114'}</p>
                  </div>
                  <div className="text-right">
                    <span className="inline-block bg-[#18181B] text-white px-2.5 py-1 font-mono text-xs font-semibold">
                      {activeOrder.payment_method === 'cod' && activeOrder.payment_status !== 'paid' ? 'COD PARCEL' : 'PREPAID'}
                    </span>
                    <p className="font-mono text-xs mt-1">{activeOrder.order_number}</p>
                  </div>
                </div>

                <div className="space-y-1 text-xs border-b border-[#E4E1DA] pb-3">
                  <p className="text-[10px] uppercase tracking-wider text-[#71717A]">Deliver To</p>
                  <p className="text-sm font-semibold text-[#18181B]">{activeOrder.shipping_address?.name}</p>
                  <p>{activeOrder.shipping_address?.address_line}</p>
                  <p className="font-semibold">
                    {activeOrder.shipping_address?.city}, {activeOrder.shipping_address?.province} {activeOrder.shipping_address?.postal_code}
                  </p>
                  <p className="font-mono font-medium">Tel: {activeOrder.phone}</p>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs border-b border-[#E4E1DA] pb-3 tabular-nums">
                  <div>
                    <p className="text-[10px] uppercase text-[#71717A]">Courier / Tracking</p>
                    <p className="font-semibold">{activeOrder.courier || 'Unassigned'}</p>
                    <p className="font-mono text-[11px]">{activeOrder.tracking_number || 'Assign tracking #'}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] uppercase text-[#71717A]">COD Collect Amount</p>
                    <p className="font-mono text-base font-bold text-[#18181B]">
                      {activeOrder.payment_method === 'cod' && activeOrder.payment_status !== 'paid'
                        ? formatMoney(activeOrder.total, 'PKR')
                        : 'Rs. 0 (PAID)'}
                    </p>
                  </div>
                </div>

                <div className="text-[11px] text-[#52525B]">
                  <p className="font-semibold text-[#18181B] mb-1">Contents ({(activeOrder.items || []).reduce((s, i) => s + i.quantity, 0)} piece(s)):</p>
                  {(activeOrder.items || []).map((it) => (
                    <p key={it.id}>
                      • {it.title} ({it.variant_title}) × {it.quantity}
                    </p>
                  ))}
                </div>

                <div className="flex gap-2 no-print pt-2">
                  <Button size="sm" onClick={() => window.print()}>
                    <Printer className="h-3.5 w-3.5" />
                    Print Shipping Label
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setPrintMode(null)}>
                    Back
                  </Button>
                </div>
              </div>
            ) : printMode ? (
              <div className="space-y-6 bg-white p-6 rounded border border-[#E4E1DA]">
                <div className="flex justify-between items-start border-b pb-4">
                  <div>
                    <h2 className="font-display text-xl font-semibold">OUTFITS BY KD</h2>
                    <p className="text-xs text-[#71717A]">{settings?.address || 'Lahore, Pakistan'} · {settings?.contact_email || 'mansoorbalti112@gmail.com'}</p>
                  </div>
                  <div className="text-right text-xs">
                    <p className="font-mono font-semibold text-sm">{printMode === 'invoice' ? 'TAX INVOICE' : 'PACKING SLIP'}</p>
                    <p className="font-mono">{activeOrder.order_number}</p>
                    <p>{new Date(activeOrder.created_at).toLocaleDateString()}</p>
                  </div>
                </div>
                <div className="text-xs space-y-1">
                  <p className="font-semibold">Ship To: {activeOrder.shipping_address?.name}</p>
                  <p>{activeOrder.shipping_address?.address_line}</p>
                  <p>{activeOrder.shipping_address?.city}, {activeOrder.shipping_address?.province}</p>
                  <p>Phone: {activeOrder.phone}</p>
                </div>
                <table className="w-full text-left text-xs border-collapse tabular-nums">
                  <thead>
                    <tr className="border-b border-[#E4E1DA]">
                      <th className="py-2">Item</th>
                      <th className="py-2">SKU</th>
                      <th className="py-2">Qty</th>
                      {printMode === 'invoice' && <th className="py-2 text-right">Amount</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E1DA]">
                    {(activeOrder.items || []).map((it) => (
                      <tr key={it.id}>
                        <td className="py-2">{it.title} ({it.variant_title})</td>
                        <td className="py-2 font-mono">{it.sku}</td>
                        <td className="py-2">{it.quantity}</td>
                        {printMode === 'invoice' && <td className="py-2 text-right">{formatMoney(it.price * it.quantity, 'PKR')}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {printMode === 'invoice' && (
                  <div className="text-right text-xs space-y-1 border-t pt-3 tabular-nums">
                    <p>Subtotal: {formatMoney(activeOrder.subtotal, 'PKR')}</p>
                    <p>Shipping: {formatMoney(activeOrder.shipping_total, 'PKR')}</p>
                    {(activeOrder.credit_used || 0) > 0 && <p>Store Credit: -{formatMoney(activeOrder.credit_used || 0, 'PKR')}</p>}
                    <p className="font-semibold text-sm">Total ({activeOrder.payment_method.toUpperCase()}): {formatMoney(activeOrder.total, 'PKR')}</p>
                  </div>
                )}
                <div className="flex gap-2 no-print">
                  <Button size="sm" onClick={() => window.print()}>
                    <Printer className="h-3.5 w-3.5" />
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
                    <FileText className="h-3.5 w-3.5" />
                    Invoice PDF
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setPrintMode('packing')}>
                    <Printer className="h-3.5 w-3.5" />
                    Packing Slip
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setPrintMode('label')}>
                    <Truck className="h-3.5 w-3.5" />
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
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#14452F]/40 bg-[#14452F]/5 px-3 py-1.5 text-xs font-medium text-[#14452F] hover:bg-[#14452F]/10"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        WhatsApp Customer
                      </a>
                    ) : null;
                  })()}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-[#F2F0EB] p-4 rounded">
                  <div>
                    <p className="font-semibold">Customer & Address</p>
                    <p>{activeOrder.shipping_address?.name}</p>
                    <p>{activeOrder.shipping_address?.address_line}, {activeOrder.shipping_address?.city}</p>
                    <p>{activeOrder.email} · {activeOrder.phone}</p>
                  </div>
                  <div>
                    <p className="font-semibold">Fulfillment</p>
                    <p>Courier: {activeOrder.courier || 'Unassigned'}</p>
                    <p>Tracking: {activeOrder.tracking_number || 'Pending'}</p>
                    <p>Total: {formatMoney(activeOrder.total, 'PKR')} ({activeOrder.payment_method.toUpperCase()})</p>
                  </div>
                </div>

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
                    <label className="block text-xs font-medium text-[#3F3F46] leading-5">Order Status</label>
                    <select
                      value={activeOrder.order_status}
                      onChange={(e) => setActiveOrder({ ...activeOrder, order_status: e.target.value as any })}
                      className="w-full rounded-md border border-[#D6D2C9] bg-white px-3.5 py-2.5 text-sm text-[#18181B] min-h-[42px] focus:border-[#14452F] focus:outline-none focus:ring-1 focus:ring-[#14452F]"
                    >
                      {['placed', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'].map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div className="w-full space-y-1.5">
                    <label className="block text-xs font-medium text-[#3F3F46] leading-5">Payment Status</label>
                    <select
                      value={activeOrder.payment_status}
                      onChange={(e) => setActiveOrder({ ...activeOrder, payment_status: e.target.value as any })}
                      className="w-full rounded-md border border-[#D6D2C9] bg-white px-3.5 py-2.5 text-sm text-[#18181B] min-h-[42px] focus:border-[#14452F] focus:outline-none focus:ring-1 focus:ring-[#14452F]"
                    >
                      {['pending', 'paid', 'failed', 'refunded'].map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div className="w-full space-y-1.5">
                    <label className="block text-xs font-medium text-[#3F3F46] leading-5">Courier</label>
                    <select
                      value={activeOrder.courier || ''}
                      onChange={(e) => setActiveOrder({ ...activeOrder, courier: e.target.value })}
                      className="w-full rounded-md border border-[#D6D2C9] bg-white px-3.5 py-2.5 text-sm text-[#18181B] min-h-[42px] focus:border-[#14452F] focus:outline-none focus:ring-1 focus:ring-[#14452F]"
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
                  />
                  <Button type="submit" className="sm:col-span-2">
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
              />
              <Input
                label="URL Slug"
                value={editingProduct.slug}
                onChange={(e) => setEditingProduct({ ...editingProduct, slug: e.target.value })}
                placeholder="auto-generated-from-title"
              />
              <Input
                label="Vendor / Brand"
                value={editingProduct.vendor}
                onChange={(e) => setEditingProduct({ ...editingProduct, vendor: e.target.value })}
              />
              <Input
                label="Product Type"
                value={editingProduct.product_type}
                onChange={(e) => setEditingProduct({ ...editingProduct, product_type: e.target.value })}
              />
            </div>

            {/* Pricing Section */}
            <div className="rounded-md border border-[#E4E1DA] bg-[#FAF9F6] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#18181B]">Product Pricing (PKR)</span>
                {Number(editingProduct.selling_price) > 0 && (
                  <span className="text-xs text-[#52525B] tabular-nums">
                    Storefront displays:{' '}
                    <strong className="text-[#18181B]">{formatMoney(Number(editingProduct.selling_price), 'PKR')}</strong>
                    {Number(editingProduct.original_price) > Number(editingProduct.selling_price) && (
                      <>
                        {' '}
                        <span className="line-through text-[#71717A]">{formatMoney(Number(editingProduct.original_price), 'PKR')}</span>{' '}
                        <span className="text-[#14452F] font-semibold">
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
                />
              </div>
              <p className="text-[11px] text-[#71717A]">
                Customer pays the Selling Price. Strikethrough Original Price and Save % badge appear only if Original Price is filled and greater than Selling Price.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3F3F46] mb-1">Description</label>
              <textarea
                rows={3}
                value={editingProduct.description}
                onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                className="w-full rounded border border-[#D6D2C9] px-3 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Fit & Sizing Note"
                value={editingProduct.fit_note || ''}
                onChange={(e) => setEditingProduct({ ...editingProduct, fit_note: e.target.value })}
                placeholder="e.g. Tailored relaxed silhouette. True to size."
              />
              <Input
                label="Fabric Care Instructions"
                value={editingProduct.care_instructions || ''}
                onChange={(e) => setEditingProduct({ ...editingProduct, care_instructions: e.target.value })}
                placeholder="e.g. Cold gentle wash; line dry in shade."
              />
            </div>

            {/* Images (Gallery Upload) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Product Gallery Photos ({(editingProduct.images || []).length})</span>
                <label className="inline-flex items-center gap-1.5 rounded border border-[#D6D2C9] bg-white px-3 py-1.5 text-xs font-medium text-[#18181B] hover:bg-[#F2F0EB] cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{uploadingThemeTarget === 'product' ? 'Uploading...' : 'Upload from Gallery'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={uploadingThemeTarget !== null}
                    className="hidden"
                    onChange={async (e) => {
                      const files = Array.from(e.target.files || []);
                      e.target.value = '';
                      if (files.length === 0) return;
                      setUploadingThemeTarget('product');
                      try {
                        const uploadedUrls: Array<{ url: string; alt_text: string }> = [];
                        for (const f of files) {
                          const url = await uploadGalleryPhoto(f);
                          uploadedUrls.push({ url, alt_text: editingProduct.title || 'Product photo' });
                        }
                        setEditingProduct((prev: any) => ({
                          ...prev,
                          images: [...(prev?.images || []), ...uploadedUrls],
                        }));
                        showToast(`Uploaded ${uploadedUrls.length} gallery photo(s)`, 'success');
                      } catch (err: any) {
                        showToast(err.message || 'Failed to upload product photo', 'error');
                      } finally {
                        setUploadingThemeTarget(null);
                      }
                    }}
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                {(editingProduct.images || []).map((im: any, i: number) => (
                  <div key={i} className="relative h-16 w-16 rounded border overflow-hidden">
                    <ProductImage src={im.url} alt={im.alt_text || 'Product'} className="h-full w-full" />
                    <button
                      type="button"
                      onClick={() =>
                        setEditingProduct({
                          ...editingProduct,
                          images: editingProduct.images.filter((_: any, idx: number) => idx !== i),
                        })
                      }
                      className="absolute top-0 right-0 bg-black/70 text-white text-[10px] px-1 cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Variants Matrix */}
            <div className="space-y-2 border-t border-[#E4E1DA] pt-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Variants Matrix ({editingProduct.variants?.length || 0})</span>
                <Button type="button" size="sm" variant="outline" onClick={regenerateVariantMatrix}>
                  Rebuild Matrix
                </Button>
              </div>
              <div className="max-h-56 overflow-y-auto border border-[#E4E1DA] rounded">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="bg-[#F2F0EB] border-b border-[#E4E1DA]">
                    <tr>
                      <th className="p-2">Option</th>
                      <th className="p-2">SKU</th>
                      <th className="p-2">Selling Price (Rs.)</th>
                      <th className="p-2">Original Price (Rs.)</th>
                      <th className="p-2">Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E1DA]">
                    {(editingProduct.variants || []).map((v: any, idx: number) => (
                      <tr key={idx}>
                        <td className="p-2">{[v.option1, v.option2].filter(Boolean).join(' / ') || 'Default'}</td>
                        <td className="p-2">
                          <input
                            value={v.sku}
                            onChange={(e) => {
                              const copy = [...editingProduct.variants];
                              copy[idx].sku = e.target.value;
                              setEditingProduct({ ...editingProduct, variants: copy });
                            }}
                            className="w-28 rounded border border-[#D6D2C9] px-2 py-1 font-mono text-xs"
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
                            className="w-24 rounded border border-[#D6D2C9] px-2 py-1 text-xs"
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
                            className="w-24 rounded border border-[#D6D2C9] px-2 py-1 text-xs"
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
                            className="w-20 rounded border border-[#D6D2C9] px-2 py-1 text-xs"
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
              <Button type="submit">Save Product</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* CSV IMPORT MODAL */}
      <Modal open={csvImportOpen} onClose={() => setCsvImportOpen(false)} title="Import Products from CSV">
        <div className="space-y-4">
          <p className="text-xs text-[#52525B]">Paste CSV rows (Title, Slug, Vendor, Type, Price, Stock):</p>
          <textarea
            rows={6}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full rounded border border-[#D6D2C9] p-3 font-mono text-xs"
          />
          <Button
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
            />
            <Input
              label="Slug"
              value={editingCollection.slug}
              onChange={(e) => setEditingCollection({ ...editingCollection, slug: e.target.value })}
            />
            <Input
              label="Description"
              value={editingCollection.description}
              onChange={(e) => setEditingCollection({ ...editingCollection, description: e.target.value })}
            />
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#3F3F46]">Collection Cover Photo</span>
                <label className="inline-flex items-center gap-1.5 rounded border border-[#D6D2C9] bg-white px-2.5 py-1 text-xs font-medium text-[#18181B] hover:bg-[#F2F0EB] cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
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
                <div className="h-24 w-full overflow-hidden rounded border border-[#E4E1DA] bg-[#F2F0EB]">
                  <ProductImage src={editingCollection.image} alt={editingCollection.title || 'Collection'} className="h-full w-full" />
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Collection Type</label>
              <select
                value={editingCollection.type}
                onChange={(e) => setEditingCollection({ ...editingCollection, type: e.target.value })}
                className="w-full rounded border border-[#D6D2C9] px-3 py-2 text-xs bg-white"
              >
                <option value="manual">Manual (Pick Products)</option>
                <option value="automatic">Automatic (Rule Builder)</option>
              </select>
            </div>

            {editingCollection.type === 'automatic' ? (
              <div className="space-y-2 rounded bg-[#F2F0EB] p-3 text-xs">
                <p className="font-semibold">Automatic Rule</p>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={editingCollection.rules?.[0]?.field || 'price'}
                    onChange={(e) =>
                      setEditingCollection({
                        ...editingCollection,
                        rules: [{ ...(editingCollection.rules?.[0] || { operator: 'lt', value: 10000 }), field: e.target.value }],
                      })
                    }
                    className="rounded border border-[#D6D2C9] bg-white px-2 py-1"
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
                    className="rounded border border-[#D6D2C9] bg-white px-2 py-1"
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
                    className="rounded border border-[#D6D2C9] bg-white px-2 py-1"
                  />
                </div>
              </div>
            ) : (
              <div className="max-h-40 overflow-y-auto border border-[#E4E1DA] rounded p-2 space-y-1 text-xs">
                {products.map((p) => {
                  const checked = (editingCollection.product_ids || []).includes(p.id);
                  return (
                    <label key={p.id} className="flex items-center gap-2 cursor-pointer py-1">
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
                      />
                      <span>{p.title}</span>
                    </label>
                  );
                })}
              </div>
            )}

            <Button type="submit" className="w-full">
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
            <p className="text-sm text-[#18181B]">Delete this product? This cannot be undone.</p>
            <div className="rounded-md border border-[#E4E1DA] bg-white px-3.5 py-2.5 text-xs">
              <p className="font-semibold text-[#18181B]">{deletingProduct.title}</p>
              <p className="text-[#71717A]">{deletingProduct.vendor} · {deletingProduct.variants.length} variant(s)</p>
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
          <p className="text-sm text-[#18181B]">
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
    </div>
  );
}
