import React, { useEffect, useState } from 'react';
import { CheckCircle2, MapPin, MessageCircle, Package, RotateCcw, Trash2, Truck, Wallet } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../utils/api';
import { formatMoney } from '../utils/format';
import { getReturnDays, getReturnPolicyStatement } from '../utils/returnPolicy';
import { Accordion, Badge, Button, Input, ProductCard, ProductImage, Tabs } from '../components/ui/DesignSystem';
import type { BlogPost, CustomerAddress, Order, Product, ReturnRequest, StaticPage } from '../types/store';

export function AccountPage() {
  const { customer, setCustomer, logoutCustomer, navigate, currency, addToCart, showToast } = useStore();
  const [authMode, setAuthMode] = useState<'login' | 'signup' | 'forgot'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const [tab, setTab] = useState<'orders' | 'addresses' | 'wishlist' | 'returns' | 'profile'>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [wishlistProducts, setWishlistProducts] = useState<Product[]>([]);
  const [returns, setReturns] = useState<ReturnRequest[]>([]);
  const [walletBalance, setWalletBalance] = useState<number>(customer?.store_credit || 0);

  // New Address Form
  const [addrName, setAddrName] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrLine, setAddrLine] = useState('');
  const [addrCity, setAddrCity] = useState('Lahore');
  const [addrProvince, setAddrProvince] = useState('Punjab');
  const [addrPostal, setAddrPostal] = useState('');

  // Profile Edit
  const [profName, setProfName] = useState('');
  const [profPhone, setProfPhone] = useState('');

  const loadDashboard = async () => {
    try {
      const res = await apiFetch<any>('/api/account/dashboard');
      setOrders(res.orders || []);
      setAddresses(res.addresses || []);
      setWishlistProducts(res.wishlistProducts || []);
      setReturns(res.returns || []);
      if (typeof res.store_credit === 'number') setWalletBalance(res.store_credit);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (customer) {
      setProfName(customer.name);
      setProfPhone(customer.phone || '');
      loadDashboard();
    }
  }, [customer]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (authMode === 'forgot') {
        const res = await apiFetch<{ message: string }>('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });
        showToast(res.message, 'success');
        setAuthMode('login');
      } else if (authMode === 'signup') {
        const res = await apiFetch<{ token: string; customer: any }>('/api/auth/signup', {
          method: 'POST',
          body: JSON.stringify({ name, email, phone, password }),
        });
        setCustomer(res.customer, res.token);
        showToast('Account created and signed in', 'success');
      } else {
        const res = await apiFetch<{ token: string; customer: any }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setCustomer(res.customer, res.token);
        showToast('Signed in successfully', 'success');
      }
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/account/addresses', {
        method: 'POST',
        body: JSON.stringify({
          name: addrName,
          phone: addrPhone,
          address_line: addrLine,
          city: addrCity,
          province: addrProvince,
          postal_code: addrPostal,
          is_default: addresses.length === 0,
        }),
      });
      setAddrName('');
      setAddrPhone('');
      setAddrLine('');
      showToast('Address saved', 'success');
      loadDashboard();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleReorder = async (order: Order) => {
    if (!order.items?.length) return;
    try {
      const res = await apiFetch<{ products: Product[] }>('/api/collections/all?limit=48');
      const prodMap = new Map(res.products.map((p) => [p.id, p]));
      let added = 0;
      for (const it of order.items) {
        const p = prodMap.get(it.product_id);
        const v = p?.variants.find((vr) => vr.id === it.variant_id) || p?.variants[0];
        if (p && v && v.stock_quantity > 0) {
          await addToCart(p, v, it.quantity, false);
          added++;
        }
      }
      if (added > 0) navigate('/cart');
      else showToast('Items from that order are currently sold out', 'error');
    } catch {
      showToast('Unable to reorder items', 'error');
    }
  };

  if (!customer) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-lg border border-[#E4E1DA] bg-white p-8 space-y-6">
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-semibold">
              {authMode === 'login' ? 'Sign In' : authMode === 'signup' ? 'Create Account' : 'Reset Password'}
            </h1>
            <p className="text-xs text-[#52525B]">
              {authMode === 'login'
                ? 'View order history, saved addresses, and wishlist.'
                : authMode === 'signup'
                ? 'Join Outfits By KD for faster checkout and return tracking.'
                : 'Enter your email to receive password reset instructions.'}
            </p>
          </div>

          <form onSubmit={handleAuth} className="space-y-4">
            {authMode === 'signup' && (
              <>
                <Input label="Full Name" required value={name} onChange={(e) => setName(e.target.value)} />
                <Input label="Mobile Number" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0300-1234567" />
              </>
            )}
            <Input label="Email Address" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            {authMode !== 'forgot' && (
              <Input label="Password" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
            )}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Please wait...' : authMode === 'login' ? 'Sign In' : authMode === 'signup' ? 'Create Account' : 'Send Reset Link'}
            </Button>
          </form>

          <div className="flex items-center justify-between text-xs text-[#52525B] pt-2 border-t border-[#E4E1DA]">
            {authMode === 'login' ? (
              <>
                <button type="button" onClick={() => setAuthMode('signup')} className="hover:text-[#18181B] underline cursor-pointer">
                  Create account
                </button>
                <button type="button" onClick={() => setAuthMode('forgot')} className="hover:text-[#18181B] underline cursor-pointer">
                  Forgot password?
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setAuthMode('login')} className="hover:text-[#18181B] underline cursor-pointer">
                Back to Sign In
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E4E1DA] pb-5">
        <div>
          <h1 className="font-display text-3xl font-semibold">Welcome, {customer.name}</h1>
          <p className="text-xs text-[#71717A] mt-1">
            {customer.email} · {orders.length} order(s)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-2 rounded-md border border-[#14452F]/25 bg-[#14452F]/5 px-3 py-1.5 text-xs">
            <Wallet className="h-3.5 w-3.5 text-[#14452F]" />
            <span className="text-[#52525B]">Store Credit:</span>
            <strong className="font-semibold text-[#14452F] tabular-nums">{formatMoney(walletBalance, currency)}</strong>
          </div>
          <Button variant="outline" size="sm" onClick={logoutCustomer}>
            Sign Out
          </Button>
        </div>
      </div>

      <Tabs
        tabs={[
          { id: 'orders', label: `Orders (${orders.length})` },
          { id: 'addresses', label: `Addresses (${addresses.length})` },
          { id: 'wishlist', label: `Wishlist (${wishlistProducts.length})` },
          { id: 'returns', label: `Returns (${returns.length})` },
          { id: 'profile', label: 'Profile' },
        ]}
        active={tab}
        onChange={(id) => setTab(id as any)}
      />

      {tab === 'orders' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="rounded-lg border border-[#E4E1DA] bg-white p-10 text-center space-y-3">
              <p className="text-sm text-[#52525B]">You have not placed any orders yet.</p>
              <Button onClick={() => navigate('/collections/all')}>Start Shopping</Button>
            </div>
          ) : (
            orders.map((o) => (
              <div key={o.id} className="rounded-lg border border-[#E4E1DA] bg-white p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E1DA] pb-3">
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-semibold text-sm">{o.order_number}</span>
                    <Badge tone={o.order_status === 'delivered' ? 'success' : o.order_status === 'cancelled' ? 'danger' : 'accent'}>
                      {o.order_status}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-[#52525B]">
                    <span>{new Date(o.created_at).toLocaleDateString()}</span>
                    <span className="font-semibold text-[#18181B] tabular-nums">{formatMoney(o.total, currency)}</span>
                    <Button size="sm" variant="outline" onClick={() => handleReorder(o)}>
                      Reorder
                    </Button>
                  </div>
                </div>
                <div className="space-y-2 text-xs">
                  {(o.items || []).map((it) => (
                    <div key={it.id} className="flex justify-between text-[#3F3F46]">
                      <span>
                        {it.title} ({it.variant_title}) × {it.quantity}
                      </span>
                      <span className="tabular-nums">{formatMoney(it.price * it.quantity, currency)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'addresses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-3">
            {addresses.map((a) => (
              <div key={a.id} className="rounded-lg border border-[#E4E1DA] bg-white p-4 flex items-start justify-between">
                <div className="text-sm space-y-1">
                  <p className="font-semibold">
                    {a.name} {a.is_default ? <Badge tone="accent">Default</Badge> : null}
                  </p>
                  <p className="text-xs text-[#52525B]">{a.address_line}</p>
                  <p className="text-xs text-[#52525B]">
                    {a.city}, {a.province} {a.postal_code}
                  </p>
                  <p className="text-xs text-[#71717A]">{a.phone}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch(`/api/account/addresses/${a.id}`, { method: 'DELETE' });
                    loadDashboard();
                  }}
                  className="text-[#71717A] hover:text-[#B91C1C] p-1 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          <form onSubmit={handleAddAddress} className="lg:col-span-5 rounded-lg border border-[#E4E1DA] bg-white p-6 space-y-3">
            <h3 className="font-display text-lg font-semibold">Add Address</h3>
            <Input label="Recipient Name" required value={addrName} onChange={(e) => setAddrName(e.target.value)} />
            <Input label="Phone" required value={addrPhone} onChange={(e) => setAddrPhone(e.target.value)} />
            <Input label="Street Address" required value={addrLine} onChange={(e) => setAddrLine(e.target.value)} />
            <div className="grid grid-cols-2 gap-3">
              <Input label="City" required value={addrCity} onChange={(e) => setAddrCity(e.target.value)} />
              <Input label="Province" required value={addrProvince} onChange={(e) => setAddrProvince(e.target.value)} />
            </div>
            <Input label="Postal Code" value={addrPostal} onChange={(e) => setAddrPostal(e.target.value)} />
            <Button type="submit" className="w-full">
              Save Address
            </Button>
          </form>
        </div>
      )}

      {tab === 'wishlist' && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
          {wishlistProducts.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}

      {tab === 'returns' && (
        <div className="space-y-3">
          {returns.length === 0 ? (
            <p className="text-sm text-[#52525B]">No return requests submitted.</p>
          ) : (
            returns.map((r) => (
              <div key={r.id} className="rounded-lg border border-[#E4E1DA] bg-white p-4 flex justify-between items-center text-sm">
                <div>
                  <p className="font-semibold font-mono">{r.order_number}</p>
                  <p className="text-xs text-[#52525B]">{r.reason}</p>
                </div>
                <Badge tone={r.status === 'refunded' ? 'success' : 'neutral'}>{r.status}</Badge>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'profile' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await apiFetch('/api/account/profile', {
              method: 'PUT',
              body: JSON.stringify({ name: profName, phone: profPhone, accepts_marketing: true }),
            });
            showToast('Profile updated', 'success');
          }}
          className="max-w-md rounded-lg border border-[#E4E1DA] bg-white p-6 space-y-4"
        >
          <Input label="Full Name" required value={profName} onChange={(e) => setProfName(e.target.value)} />
          <Input label="Phone" value={profPhone} onChange={(e) => setProfPhone(e.target.value)} />
          <Button type="submit">Save Profile</Button>
        </form>
      )}
    </div>
  );
}

export function TrackOrderPage() {
  const { currency, settings, showToast } = useStore();
  const returnDays = getReturnDays(settings);
  const [orderNumber, setOrderNumber] = useState('#1001');
  const [contact, setContact] = useState('ayesha.khan@example.pk');
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(false);

  // Return request form
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnReason, setReturnReason] = useState('Size exchange needed');
  const [returnPhoto, setReturnPhoto] = useState('');

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiFetch<{ order: Order }>('/api/orders/track', {
        method: 'POST',
        body: JSON.stringify({ order_number: orderNumber, contact }),
      });
      setOrder(res.order);
    } catch (err: any) {
      setOrder(null);
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    try {
      await apiFetch('/api/returns', {
        method: 'POST',
        body: JSON.stringify({
          order_number: order.order_number,
          email: order.email,
          items: order.items || [],
          reason: returnReason,
          photo: returnPhoto,
        }),
      });
      showToast('Return request submitted successfully', 'success');
      setReturnOpen(false);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const stages = ['placed', 'confirmed', 'packed', 'shipped', 'delivered'];
  const currentStageIdx = order ? Math.max(0, stages.indexOf(order.order_status)) : 0;

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-semibold">Track Order & Request Return</h1>
        <p className="text-sm text-[#52525B]">
          Enter your Order Number (e.g. #1001) and the email or phone used at checkout.
        </p>
      </div>

      <form onSubmit={handleLookup} className="rounded-lg border border-[#E4E1DA] bg-white p-6 grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
        <Input label="Order Number" required value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} placeholder="#1001" />
        <Input label="Email or Phone" required value={contact} onChange={(e) => setContact(e.target.value)} placeholder="ayesha.khan@example.pk" />
        <Button type="submit" disabled={loading}>
          {loading ? 'Checking...' : 'Track Shipment'}
        </Button>
      </form>

      {order && (
        <div className="rounded-lg border border-[#E4E1DA] bg-white p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E1DA] pb-4">
            <div>
              <p className="font-mono text-lg font-semibold text-[#18181B]">Order {order.order_number}</p>
              <p className="text-xs text-[#71717A]">
                {order.shipping_address?.city}, {order.shipping_address?.province} · Total {formatMoney(order.total, currency)}
              </p>
            </div>
            <Badge tone={order.order_status === 'delivered' ? 'success' : 'accent'}>
              {order.order_status.toUpperCase()}
            </Badge>
          </div>

          {/* 5-Stage Progress Bar */}
          <div className="grid grid-cols-5 gap-2 text-center">
            {stages.map((st, idx) => {
              const reached = idx <= currentStageIdx;
              return (
                <div key={st} className="space-y-1.5">
                  <div className={`h-1.5 rounded-full ${reached ? 'bg-[#14452F]' : 'bg-[#E4E1DA]'}`} />
                  <span className={`block text-[11px] capitalize ${reached ? 'font-semibold text-[#18181B]' : 'text-[#71717A]'}`}>
                    {st}
                  </span>
                </div>
              );
            })}
          </div>

          {order.courier && (
            <div className="rounded bg-[#F2F0EB] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-[#14452F]" />
                <span>
                  Courier: <strong>{order.courier}</strong> · Tracking: <strong className="font-mono">{order.tracking_number}</strong>
                </span>
              </div>
            </div>
          )}

          {/* Timeline */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#71717A]">Status Timeline</h3>
            <div className="space-y-2.5 border-l border-[#D6D2C9] pl-4">
              {(order.events || []).map((ev) => (
                <div key={ev.id} className="text-xs">
                  <p className="font-medium text-[#18181B] capitalize">{ev.status} — {ev.note}</p>
                  <p className="text-[#71717A]">{new Date(ev.created_at).toLocaleString()}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Return Request Trigger */}
          <div className="border-t border-[#E4E1DA] pt-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="block text-xs font-medium text-[#18181B]">Need a size exchange or return?</span>
              <span className="block text-[11px] text-[#52525B]">{getReturnPolicyStatement(returnDays)}</span>
            </div>
            <Button size="sm" variant="outline" onClick={() => setReturnOpen(!returnOpen)}>
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{returnOpen ? 'Close Return Form' : 'Request Return / Exchange'}</span>
            </Button>
          </div>

          {returnOpen && (
            <form onSubmit={handleReturnSubmit} className="rounded bg-[#F2F0EB] p-4 space-y-3">
              <p className="text-xs font-medium text-[#14452F]">{getReturnPolicyStatement(returnDays)}</p>
              <Input label="Reason for Return" required value={returnReason} onChange={(e) => setReturnReason(e.target.value)} />
              <div>
                <label className="block text-xs font-medium text-[#3F3F46] mb-1">Attach Photo (optional)</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const r = new FileReader();
                    r.onload = () => typeof r.result === 'string' && setReturnPhoto(r.result);
                    r.readAsDataURL(f);
                  }}
                  className="text-xs"
                />
              </div>
              <Button type="submit" size="sm">
                Submit Return Request
              </Button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

export function WishlistPage() {
  const { wishlistIds, navigate } = useStore();
  const [products, setProducts] = useState<Product[]>([]);

  useEffect(() => {
    apiFetch<{ products: Product[] }>('/api/collections/all?limit=48')
      .then((res) => {
        setProducts((res.products || []).filter((p) => wishlistIds.includes(p.id)));
      })
      .catch(() => {});
  }, [wishlistIds]);

  return (
    <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="border-b border-[#E4E1DA] pb-4">
        <h1 className="font-display text-3xl font-semibold">Saved Wishlist ({products.length})</h1>
      </div>
      {products.length === 0 ? (
        <div className="py-16 text-center space-y-3">
          <p className="text-sm text-[#52525B]">Your wishlist is currently empty.</p>
          <Button onClick={() => navigate('/collections/all')}>Explore Pieces</Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}

export function BlogListPage({ slug }: { slug?: string }) {
  const { navigate } = useStore();
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [single, setSingle] = useState<{ post: BlogPost; related: BlogPost[] } | null>(null);

  useEffect(() => {
    if (slug) {
      apiFetch<any>(`/api/blog/${slug}`).then(setSingle).catch(() => setSingle(null));
    } else {
      apiFetch<{ posts: BlogPost[] }>('/api/blog').then((r) => setPosts(r.posts || []));
    }
  }, [slug]);

  if (slug && single) {
    return (
      <article className="mx-auto max-w-3xl px-4 py-12 space-y-8">
        <button type="button" onClick={() => navigate('/blog')} className="text-xs text-[#14452F] hover:underline cursor-pointer">
          ← Back to Atelier Journal
        </button>
        <div className="space-y-3">
          <p className="text-xs uppercase tracking-wider text-[#71717A]">
            {single.post.author} · {new Date(single.post.published_at).toLocaleDateString()}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#18181B]">{single.post.title}</h1>
        </div>
        <div className="aspect-[16/9] overflow-hidden rounded-lg border border-[#E4E1DA]">
          <ProductImage src={single.post.cover_image} alt={single.post.title} className="h-full w-full" />
        </div>
        <div className="space-y-4 text-base leading-relaxed text-[#3F3F46] whitespace-pre-line">
          {single.post.content}
        </div>
        {single.related.length > 0 && (
          <div className="border-t border-[#E4E1DA] pt-8 space-y-4">
            <h2 className="font-display text-2xl font-semibold">Related Stories</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {single.related.map((rp) => (
                <button
                  key={rp.id}
                  type="button"
                  onClick={() => navigate(`/blog/${rp.slug}`)}
                  className="text-left rounded-md border border-[#E4E1DA] bg-white p-4 hover:border-[#18181B] cursor-pointer"
                >
                  <p className="font-semibold text-sm">{rp.title}</p>
                  <p className="text-xs text-[#52525B] mt-1 line-clamp-2">{rp.excerpt}</p>
                </button>
              ))}
            </div>
          </div>
        )}
      </article>
    );
  }

  return (
    <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="border-b border-[#E4E1DA] pb-4">
        <h1 className="font-display text-3xl font-semibold">Atelier Journal</h1>
        <p className="text-sm text-[#52525B] mt-1">Essays on textile heritage, craft, and Pakistani tailoring.</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {posts.map((post) => (
          <button
            key={post.id}
            type="button"
            onClick={() => navigate(`/blog/${post.slug}`)}
            className="group text-left rounded-lg border border-[#E4E1DA] bg-white overflow-hidden hover:border-[#18181B] cursor-pointer"
          >
            <div className="aspect-[16/9] overflow-hidden">
              <ProductImage src={post.cover_image} alt={post.title} className="h-full w-full group-hover:scale-105 transition-transform duration-300" />
            </div>
            <div className="p-6 space-y-2">
              <p className="text-xs uppercase tracking-wider text-[#71717A]">{post.author}</p>
              <h2 className="font-display text-xl font-semibold text-[#18181B] group-hover:text-[#14452F]">{post.title}</h2>
              <p className="text-sm text-[#52525B] line-clamp-2">{post.excerpt}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

export function StaticContentPage({ slug }: { slug: string }) {
  const { settings, showToast } = useStore();
  const [page, setPage] = useState<StaticPage | null>(null);
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cMsg, setCMsg] = useState('');
  const [lastWaUrl, setLastWaUrl] = useState('');

  useEffect(() => {
    if (slug === 'contact') {
      setPage({ id: 0, title: 'Contact Outfits By KD', slug: 'contact', content: '', updated_at: '' });
      return;
    }
    apiFetch<{ page: StaticPage }>(`/api/pages/${slug}`)
      .then((res) => setPage(res.page))
      .catch(() => setPage(null));
  }, [slug]);

  if (slug === 'contact') {
    const handleContactSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      const name = cName.trim();
      const phone = cPhone.trim();
      const message = cMsg.trim();
      if (!name || !phone || !message) return;

      const text = `Assalam-o-Alaikum Outfits By KD!\n\nName: ${name}\nPhone: ${phone}\nMessage: ${message}`;
      const waUrl = `https://wa.me/923709317114?text=${encodeURIComponent(text)}`;
      setLastWaUrl(waUrl);

      // Open WhatsApp in a new tab synchronously inside user submit gesture without window.open
      const link = document.createElement('a');
      link.href = waUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      link.remove();

      apiFetch('/api/contact', {
        method: 'POST',
        body: JSON.stringify({ name, phone, message }),
      }).catch(() => {});

      showToast('Opening WhatsApp with your message...', 'success');
      setCName('');
      setCPhone('');
      setCMsg('');
    };

    return (
      <div className="mx-auto max-w-4xl px-4 py-12 space-y-10">
        <div className="space-y-2 border-b border-[#E4E1DA] pb-4">
          <h1 className="font-display text-3xl font-semibold">Contact Outfits By KD</h1>
          <p className="text-sm text-[#52525B]">Reach our team directly on WhatsApp for bespoke sizing, order inquiries, delivery all over Pakistan, or wholesale.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
          <form
            onSubmit={handleContactSubmit}
            className="md:col-span-7 rounded-lg border border-[#E4E1DA] bg-white p-6 space-y-4"
          >
            <Input label="Name" required value={cName} onChange={(e) => setCName(e.target.value)} placeholder="Your full name" />
            <Input label="Phone / WhatsApp" type="tel" required value={cPhone} onChange={(e) => setCPhone(e.target.value)} placeholder="0300-1234567" />
            <div>
              <label className="block text-xs font-medium text-[#3F3F46] mb-1">Message</label>
              <textarea
                required
                rows={4}
                value={cMsg}
                onChange={(e) => setCMsg(e.target.value)}
                placeholder="How can our studio assist you?"
                className="w-full rounded border border-[#D6D2C9] px-3 py-2 text-sm"
              />
            </div>
            <Button type="submit" className="w-full sm:w-auto">
              <MessageCircle className="h-4 w-4" />
              <span>Send via WhatsApp</span>
            </Button>

            {lastWaUrl && (
              <div className="rounded-md border border-[#14452F]/25 bg-[#14452F]/5 p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#3F3F46]">WhatsApp didn&apos;t open automatically?</span>
                <a
                  href={lastWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#14452F] underline"
                >
                  Open WhatsApp Chat →
                </a>
              </div>
            )}
          </form>

          <div className="md:col-span-5 space-y-4">
            <div className="rounded-lg border border-[#E4E1DA] bg-[#F2F0EB] p-6 space-y-3 text-sm">
              <div className="flex items-center gap-2 font-semibold text-[#18181B]">
                <MapPin className="h-4 w-4 text-[#14452F]" />
                <span>Rawalpindi Studio</span>
              </div>
              <p className="text-xs text-[#52525B]">{settings?.address}</p>
              <p className="text-xs text-[#52525B]">Mon – Sat: 11:00 AM – 8:00 PM PKT</p>
              <p className="text-xs text-[#52525B]">{settings?.contact_phone || '+923709317114'}</p>
              <p className="text-xs text-[#52525B]">{settings?.contact_email || 'mansoorbalti112@gmail.com'}</p>
              <a
                href="https://wa.me/923709317114"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-xs font-semibold text-[#14452F] hover:underline pt-2"
              >
                <MessageCircle className="h-4 w-4" />
                Chat directly on WhatsApp
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!page) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <p className="text-sm text-[#52525B]">Loading studio document...</p>
      </div>
    );
  }

  const returnDays = getReturnDays(settings);
  const showReturnBanner = ['return-policy', 'shipping-policy', 'faq', 'terms'].includes(slug);

  if (slug === 'faq') {
    const blocks = page.content.split('\n\n').filter(Boolean);
    const qa = blocks.map((b) => {
      const lines = b.split('\n');
      return {
        title: lines[0]?.replace(/^Q:\s*/i, '') || 'Question',
        content: <p>{lines.slice(1).join(' ').replace(/^A:\s*/i, '')}</p>,
      };
    });
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 space-y-8">
        <h1 className="font-display text-3xl font-semibold">{page.title}</h1>
        <Accordion items={qa} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 space-y-6">
      <h1 className="font-display text-3xl font-semibold border-b border-[#E4E1DA] pb-4">{page.title}</h1>
      {showReturnBanner && (
        <div className="rounded-md border border-[#14452F]/25 bg-[#F2F0EB] px-4 py-3 text-sm font-medium text-[#18181B]">
          {getReturnPolicyStatement(returnDays)}
        </div>
      )}
      <div className="text-base leading-relaxed text-[#3F3F46] whitespace-pre-line">{page.content}</div>
    </div>
  );
}

export function NotFoundPage() {
  const { navigate } = useStore();
  return (
    <div className="mx-auto max-w-xl px-4 py-28 text-center space-y-4">
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#71717A]">404</p>
      <h1 className="font-display text-4xl font-semibold text-[#18181B]">Page Not Found</h1>
      <p className="text-sm text-[#52525B]">The route you requested does not exist in our studio catalog.</p>
      <Button onClick={() => navigate('/')}>Return to Storefront</Button>
    </div>
  );
}
