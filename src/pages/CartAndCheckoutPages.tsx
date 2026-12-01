import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Lock, MessageCircle, Minus, Plus, ShoppingBag, Tag, Trash2, Truck, Wallet } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../utils/api';
import { formatMoney, trackAnalyticsEvent } from '../utils/format';
import { getReturnDays, getReturnPolicyStatement } from '../utils/returnPolicy';
import { Button, Input, ProductImage } from '../components/ui/DesignSystem';
import type { CustomerAddress } from '../types/store';

export function CartPage() {
  const {
    cart,
    cartSubtotal,
    updateCartQuantity,
    removeFromCart,
    cartNote,
    setCartNote,
    appliedDiscountCode,
    setAppliedDiscountCode,
    settings,
    currency,
    navigate,
    showToast,
    t,
  } = useStore();

  const [code, setCode] = useState(appliedDiscountCode);
  const [discountAmount, setDiscountAmount] = useState(0);

  const freeThreshold = settings?.free_shipping_threshold ?? 5000;
  const remaining = Math.max(0, freeThreshold - cartSubtotal);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<any>('/api/discounts/validate', {
        method: 'POST',
        body: JSON.stringify({ code, items: cart.map((i) => ({ variant_id: i.variant_id, quantity: i.quantity })) }),
      });
      setAppliedDiscountCode(res.code);
      setDiscountAmount(res.discountAmount || 0);
      showToast(res.message, 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  if (cart.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center space-y-4">
        <ShoppingBag className="h-12 w-12 mx-auto text-[#A1A1AA]" />
        <h1 className="font-display text-3xl font-semibold">Your Shopping Bag is Empty</h1>
        <p className="text-sm text-[#52525B]">Explore our tailored cotton kurtas, linen overshirts, and footwear.</p>
        <Button onClick={() => navigate('/collections/all')}>{t('continueShopping')}</Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <h1 className="font-display text-3xl font-semibold">Shopping Bag</h1>

      <div className="rounded-md border border-[#E4E1DA] bg-[#F2F0EB] px-5 py-3.5 text-xs font-medium text-[#18181B]">
        {remaining === 0
          ? 'Complimentary express delivery across Pakistan unlocked.'
          : `Add ${formatMoney(remaining, currency)} more to unlock free nationwide shipping.`}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-8 divide-y divide-[#E4E1DA] border-y border-[#E4E1DA]">
          {cart.map((item) => (
            <div key={item.variant_id} className="py-5 flex gap-5 items-center">
              <ProductImage src={item.image} alt={item.title} className="h-24 w-24 rounded border border-[#E4E1DA] shrink-0" />
              <div className="flex-1 min-w-0 space-y-1">
                <button
                  type="button"
                  onClick={() => navigate(`/products/${item.slug}`)}
                  className="font-semibold text-base text-[#18181B] hover:underline text-left cursor-pointer"
                >
                  {item.title}
                </button>
                <p className="text-xs text-[#71717A]">{item.variant_title} · SKU {item.sku}</p>
                <p className="text-sm font-medium tabular-nums">{formatMoney(item.price, currency)}</p>
              </div>
              <div className="flex items-center gap-4">
                <div className="inline-flex items-center rounded border border-[#D6D2C9] bg-white">
                  <button
                    type="button"
                    onClick={() => updateCartQuantity(item.variant_id, item.quantity - 1)}
                    className="p-2 cursor-pointer"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="px-3 text-xs font-medium tabular-nums">{item.quantity}</span>
                  <button
                    type="button"
                    onClick={() => updateCartQuantity(item.variant_id, item.quantity + 1)}
                    className="p-2 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                <span className="w-24 text-right font-semibold tabular-nums text-sm">
                  {formatMoney(item.price * item.quantity, currency)}
                </span>
                <button
                  type="button"
                  onClick={() => removeFromCart(item.variant_id)}
                  aria-label="Remove"
                  className="p-2 text-[#71717A] hover:text-[#B91C1C] cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="lg:col-span-4 rounded-lg border border-[#E4E1DA] bg-white p-6 space-y-5">
          <h2 className="font-display text-xl font-semibold">Order Summary</h2>
          <form onSubmit={handleApply} className="flex gap-2">
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Discount or Gift Card"
              className="flex-1 rounded border border-[#D6D2C9] px-3 py-2 text-xs"
            />
            <Button type="submit" size="sm" variant="outline">
              Apply
            </Button>
          </form>
          <div>
            <label className="block text-xs font-medium text-[#52525B] mb-1">Order Note</label>
            <textarea
              rows={2}
              value={cartNote}
              onChange={(e) => setCartNote(e.target.value)}
              className="w-full rounded border border-[#D6D2C9] px-3 py-2 text-xs"
            />
          </div>
          <div className="space-y-2 border-t border-[#E4E1DA] pt-4 text-sm tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#52525B]">{t('subtotal')}</span>
              <span>{formatMoney(cartSubtotal, currency)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-[#14452F]">
                <span>{t('discount')}</span>
                <span>-{formatMoney(discountAmount, currency)}</span>
              </div>
            )}
            <div className="flex justify-between text-xs text-[#71717A]">
              <span>Shipping</span>
              <span>Calculated at checkout</span>
            </div>
          </div>
          <Button className="w-full" size="lg" onClick={() => navigate('/checkout')}>
            {t('checkout')}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function CheckoutPage({ onOrderComplete }: { onOrderComplete: (order: any) => void }) {
  const {
    cart,
    cartSubtotal,
    cartNote,
    appliedDiscountCode,
    setAppliedDiscountCode,
    shippingZones,
    customer,
    settings,
    currency,
    clearCart,
    refreshBootstrap,
    navigate,
    showToast,
  } = useStore();

  const [savedAddresses, setSavedAddresses] = useState<CustomerAddress[]>([]);
  const [email, setEmail] = useState(customer?.email || '');
  const [phone, setPhone] = useState(customer?.phone || '');
  const [name, setName] = useState(customer?.name || '');
  const [addressLine, setAddressLine] = useState('');
  const [city, setCity] = useState('Lahore');
  const [province, setProvince] = useState('Punjab');
  const [postalCode, setPostalCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'jazzcash' | 'easypaisa' | 'bank_transfer' | 'card'>('jazzcash');
  const [paymentRef, setPaymentRef] = useState('');
  const [notes, setNotes] = useState(cartNote);
  const [honeypot, setHoneypot] = useState('');

  const [promoCode, setPromoCode] = useState(appliedDiscountCode);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [freeShippingCode, setFreeShippingCode] = useState(false);
  const [useStoreCredit, setUseStoreCredit] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    trackAnalyticsEvent('begin_checkout', {
      currency: 'PKR',
      value: cartSubtotal,
      items: cart.map((i) => ({ item_id: i.sku, item_name: i.title, price: i.price, quantity: i.quantity })),
    });
  }, [cart, cartSubtotal]);

  useEffect(() => {
    if (!customer) return;
    apiFetch<{ addresses: CustomerAddress[] }>('/api/account/dashboard')
      .then((res) => {
        setSavedAddresses(res.addresses || []);
        const def = res.addresses?.find((a) => a.is_default) || res.addresses?.[0];
        if (def) {
          setName(def.name);
          setPhone(def.phone);
          setAddressLine(def.address_line);
          setCity(def.city);
          setProvince(def.province);
          setPostalCode(def.postal_code);
        }
      })
      .catch(() => {});
  }, [customer]);

  const totalWeight = useMemo(() => cart.reduce((s, i) => s + (i.weight || 0.5) * i.quantity, 0), [cart]);
  const selectedZone = useMemo(
    () => shippingZones.find((z) => z.city === city) || shippingZones[shippingZones.length - 1],
    [city, shippingZones]
  );

  useEffect(() => {
    if (selectedZone && selectedZone.province !== 'All Provinces') {
      setProvince(selectedZone.province);
    }
  }, [selectedZone]);

  useEffect(() => {
    const pm = settings?.payment_methods;
    if (!pm) return;
    const available = (['jazzcash', 'easypaisa', 'bank_transfer', 'card'] as const).filter((k) => pm[k]);
    if (available.length > 0 && !available.includes(paymentMethod)) {
      setPaymentMethod(available[0]);
    }
  }, [settings?.payment_methods, paymentMethod]);

  const freeThreshold = selectedZone?.free_shipping_above ?? settings?.free_shipping_threshold ?? 5000;
  const computedShipping =
    freeShippingCode || cartSubtotal >= freeThreshold
      ? 0
      : (selectedZone?.base_rate ?? 250) + Math.floor(totalWeight) * (selectedZone?.rate_per_kg ?? 50);

  const taxTotal = Math.round((Math.max(0, cartSubtotal - discountAmount) * (settings?.tax_percent || 0)) / 100);
  const preCreditTotal = Math.max(0, cartSubtotal - discountAmount) + computedShipping + taxTotal;
  const availableCredit = Math.max(0, customer?.store_credit || 0);
  const appliedCredit = useStoreCredit && availableCredit > 0 ? Math.min(availableCredit, preCreditTotal) : 0;
  const grandTotal = Math.max(0, preCreditTotal - appliedCredit);

  // Validate pre-applied discount
  useEffect(() => {
    if (!appliedDiscountCode || cart.length === 0) return;
    apiFetch<any>('/api/discounts/validate', {
      method: 'POST',
      body: JSON.stringify({
        code: appliedDiscountCode,
        city,
        items: cart.map((i) => ({ variant_id: i.variant_id, quantity: i.quantity })),
      }),
    })
      .then((res) => {
        setDiscountAmount(res.freeShipping ? 0 : res.discountAmount || 0);
        setFreeShippingCode(Boolean(res.freeShipping));
      })
      .catch(() => {});
  }, [appliedDiscountCode, cart, city]);

  const captureAbandonedCart = () => {
    if (!email && !phone) return;
    apiFetch('/api/cart/sync', {
      method: 'POST',
      body: JSON.stringify({
        session_id: localStorage.getItem('zayr_guest_sid') || email,
        email,
        phone,
        items: cart,
      }),
    }).catch(() => {});
  };

  const applyPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<any>('/api/discounts/validate', {
        method: 'POST',
        body: JSON.stringify({
          code: promoCode,
          city,
          items: cart.map((i) => ({ variant_id: i.variant_id, quantity: i.quantity })),
        }),
      });
      setAppliedDiscountCode(res.code);
      setDiscountAmount(res.freeShipping ? 0 : res.discountAmount || 0);
      setFreeShippingCode(Boolean(res.freeShipping));
      showToast(res.message, 'success');
    } catch (err: any) {
      setDiscountAmount(0);
      setFreeShippingCode(false);
      showToast(err.message, 'error');
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ order: any }>('/api/checkout', {
        method: 'POST',
        body: JSON.stringify({
          email,
          phone,
          name,
          address_line: addressLine,
          city,
          province,
          postal_code: postalCode,
          payment_method: paymentMethod,
          payment_reference: paymentRef,
          discount_code: appliedDiscountCode,
          notes,
          use_store_credit: useStoreCredit,
          session_id: localStorage.getItem('zayr_guest_sid') || '',
          website_hp: honeypot,
          items: cart.map((i) => ({ variant_id: i.variant_id, quantity: i.quantity })),
        }),
      });
      trackAnalyticsEvent('purchase', {
        transaction_id: res.order.order_number,
        currency: 'PKR',
        value: res.order.total,
      });
      clearCart();
      await refreshBootstrap();
      onOrderComplete(res.order);
      navigate(`/thank-you?order=${encodeURIComponent(res.order.order_number)}`);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (cart.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center space-y-4">
        <h1 className="font-display text-3xl font-semibold">Nothing in Checkout</h1>
        <p className="text-sm text-[#52525B]">Add items to your shopping bag before proceeding to checkout.</p>
        <Button onClick={() => navigate('/collections/all')}>Browse Collection</Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex items-center justify-between border-b border-[#E4E1DA] pb-5 mb-8">
        <div>
          <h1 className="font-display text-3xl font-semibold">Checkout</h1>
          <p className="text-xs text-[#71717A] mt-1">Express Checkout & Local Payments across Pakistan</p>
        </div>
        {!customer && (
          <button
            type="button"
            onClick={() => navigate('/account')}
            className="text-xs font-medium text-[#14452F] hover:underline cursor-pointer"
          >
            Already have an account? Sign in →
          </button>
        )}
      </div>

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left: Form */}
        <div className="lg:col-span-7 space-y-8">
          {savedAddresses.length > 0 && (
            <div className="rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#71717A]">Saved Addresses</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {savedAddresses.map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => {
                      setName(addr.name);
                      setPhone(addr.phone);
                      setAddressLine(addr.address_line);
                      setCity(addr.city);
                      setProvince(addr.province);
                      setPostalCode(addr.postal_code);
                    }}
                    className="rounded border border-[#D6D2C9] p-3 text-left text-xs hover:border-[#14452F] cursor-pointer"
                  >
                    <p className="font-semibold text-[#18181B]">{addr.name}</p>
                    <p className="text-[#52525B] mt-0.5">{addr.address_line}, {addr.city}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Contact */}
          <div className="rounded-lg border border-[#E4E1DA] bg-white p-6 space-y-4">
            <h2 className="font-display text-xl font-semibold">1. Contact Information</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Email Address"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={captureAbandonedCart}
                placeholder="ayesha@example.pk"
              />
              <Input
                label="Mobile Number (Pakistan)"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                onBlur={captureAbandonedCart}
                placeholder="0300-1234567"
              />
            </div>
          </div>

          {/* Shipping Address */}
          <div className="rounded-lg border border-[#E4E1DA] bg-white p-6 space-y-4">
            <h2 className="font-display text-xl font-semibold">2. Delivery Address</h2>
            <Input label="Full Name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Ayesha Khan" />
            <Input
              label="Street Address, House / Apartment & Sector"
              required
              value={addressLine}
              onChange={(e) => setAddressLine(e.target.value)}
              placeholder="House 14, Street 6, DHA Phase 5"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#3F3F46]">City</label>
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-md border border-[#D6D2C9] bg-white px-3 py-2.5 text-sm min-h-[42px]"
                >
                  {shippingZones.map((z) => (
                    <option key={z.id} value={z.city}>
                      {z.city}
                    </option>
                  ))}
                </select>
              </div>
              <Input label="Province" required value={province} onChange={(e) => setProvince(e.target.value)} />
              <Input label="Postal Code" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} placeholder="54000" />
            </div>

            {selectedZone && (
              <div className="flex items-center justify-between rounded bg-[#F2F0EB] px-4 py-3 text-xs">
                <span className="flex items-center gap-2 font-medium text-[#18181B]">
                  <Truck className="h-4 w-4 text-[#14452F]" />
                  {selectedZone.name} ({selectedZone.estimated_days})
                </span>
                <span className="font-semibold tabular-nums">
                  {computedShipping === 0 ? 'FREE' : formatMoney(computedShipping, currency)}
                </span>
              </div>
            )}
          </div>

          {/* Payment Method */}
          <div className="rounded-lg border border-[#E4E1DA] bg-white p-6 space-y-4">
            <h2 className="font-display text-xl font-semibold">3. Payment Method</h2>
            <div className="space-y-2.5">
              {[
                { id: 'jazzcash', label: 'JazzCash Mobile Wallet', sub: 'Pay via JazzCash MPIN or account transfer', enabled: settings?.payment_methods?.jazzcash ?? true },
                { id: 'easypaisa', label: 'Easypaisa Wallet', sub: 'Instant transfer via Easypaisa mobile account', enabled: settings?.payment_methods?.easypaisa ?? true },
                { id: 'bank_transfer', label: 'Direct Bank Transfer (IBFT)', sub: 'Meezan / HBL studio account transfer', enabled: settings?.payment_methods?.bank_transfer ?? true },
                { id: 'card', label: 'Debit / Credit Card (PayFast)', sub: 'Visa or Mastercard verified checkout', enabled: settings?.payment_methods?.card ?? true },
              ]
                .filter((m) => m.enabled)
                .map((m) => (
                  <label
                    key={m.id}
                    className={`flex items-start gap-3 rounded-md border p-3.5 cursor-pointer transition-colors ${
                      paymentMethod === m.id ? 'border-[#14452F] bg-[#14452F]/5' : 'border-[#D6D2C9]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="payment_method"
                      checked={paymentMethod === m.id}
                      onChange={() => setPaymentMethod(m.id as any)}
                      className="mt-0.5 accent-[#14452F]"
                    />
                    <div>
                      <p className="text-sm font-medium text-[#18181B]">{m.label}</p>
                      <p className="text-xs text-[#71717A]">{m.sub}</p>
                    </div>
                  </label>
                ))}
            </div>

            <Input
              label="Transaction Reference / Wallet Account (Optional for verification)"
              value={paymentRef}
              onChange={(e) => setPaymentRef(e.target.value)}
              placeholder="e.g. TID-984210 or last 4 digits"
            />

            <Input label="Order Notes (Optional)" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Delivery gate instructions..." />
            {/* Anti-spam honeypot */}
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              className="hidden"
              aria-hidden="true"
            />
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={submitting}>
            <Lock className="h-4 w-4" />
            <span>{submitting ? 'Confirming Order...' : `Complete Order · ${formatMoney(grandTotal, currency)}`}</span>
          </Button>
        </div>

        {/* Right: Order Summary */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 rounded-lg border border-[#E4E1DA] bg-white p-6 space-y-5">
          <h2 className="font-display text-xl font-semibold">Order Summary</h2>
          <div className="divide-y divide-[#E4E1DA] max-h-80 overflow-y-auto">
            {cart.map((item) => (
              <div key={item.variant_id} className="py-3 flex items-center gap-3">
                <ProductImage src={item.image} alt={item.title} className="h-14 w-14 rounded border border-[#E4E1DA] shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-[#18181B] truncate">{item.title}</p>
                  <p className="text-xs text-[#71717A]">
                    {item.variant_title} × {item.quantity}
                  </p>
                </div>
                <span className="text-sm font-medium tabular-nums">{formatMoney(item.price * item.quantity, currency)}</span>
              </div>
            ))}
          </div>

          <div className="flex gap-2">
            <div className="relative flex-1">
              <Tag className="h-3.5 w-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                placeholder="Discount or Gift Card code"
                className="w-full rounded border border-[#D6D2C9] pl-8 pr-3 py-2 text-xs"
              />
            </div>
            <Button type="button" variant="outline" size="sm" onClick={applyPromo}>
              Apply
            </Button>
          </div>

          {availableCredit > 0 && (
            <label className="flex items-center justify-between gap-3 rounded-md border border-[#14452F]/30 bg-[#14452F]/5 px-3.5 py-2.5 text-xs cursor-pointer">
              <span className="flex items-center gap-2 font-medium text-[#18181B]">
                <Wallet className="h-4 w-4 text-[#14452F]" />
                Apply Store Credit ({formatMoney(availableCredit, currency)} available)
              </span>
              <input
                type="checkbox"
                checked={useStoreCredit}
                onChange={(e) => setUseStoreCredit(e.target.checked)}
                className="accent-[#14452F]"
              />
            </label>
          )}

          <div className="space-y-2 border-t border-[#E4E1DA] pt-4 text-sm tabular-nums">
            <div className="flex justify-between text-[#52525B]">
              <span>Subtotal</span>
              <span>{formatMoney(cartSubtotal, currency)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-[#14452F]">
                <span>Discount ({appliedDiscountCode})</span>
                <span>-{formatMoney(discountAmount, currency)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#52525B]">
              <span>Shipping ({city})</span>
              <span>{computedShipping === 0 ? 'FREE' : formatMoney(computedShipping, currency)}</span>
            </div>
            {taxTotal > 0 && (
              <div className="flex justify-between text-[#52525B]">
                <span>Tax</span>
                <span>{formatMoney(taxTotal, currency)}</span>
              </div>
            )}
            {appliedCredit > 0 && (
              <div className="flex justify-between text-[#14452F]">
                <span>Store Credit Applied</span>
                <span>-{formatMoney(appliedCredit, currency)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-[#E4E1DA] pt-3 text-base font-semibold text-[#18181B]">
              <span>Total</span>
              <span>{formatMoney(grandTotal, currency)}</span>
            </div>
          </div>
          <p className="rounded bg-[#F2F0EB] px-3 py-2 text-[11px] text-[#52525B] leading-relaxed">
            {getReturnPolicyStatement(getReturnDays(settings))}
          </p>
        </aside>
      </form>
    </div>
  );
}

export function ThankYouPage({ lastOrder }: { lastOrder: any }) {
  const { navigate, currency, settings } = useStore();
  if (!lastOrder) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center space-y-4">
        <CheckCircle2 className="h-12 w-12 mx-auto text-[#14452F]" />
        <h1 className="font-display text-3xl font-semibold">Thank You for Your Order</h1>
        <p className="text-sm text-[#52525B]">You can check live courier status anytime on our Order Tracking page.</p>
        <div className="flex justify-center gap-3">
          <Button onClick={() => navigate('/track')}>Track Order</Button>
          <Button variant="outline" onClick={() => navigate('/')}>
            Back to Store
          </Button>
        </div>
      </div>
    );
  }

  const returnDays = getReturnDays(settings);
  const policyText = getReturnPolicyStatement(returnDays);
  const itemSummary = (lastOrder.items || []).map((it: any) => `${it.title} (${it.variant_title}) x${it.quantity}`).join(', ');
  const waConfirmText = encodeURIComponent(
    `Assalam-o-Alaikum Outfits By KD! Please confirm my order ${lastOrder.order_number} for ${itemSummary} to ${lastOrder.shipping_address?.city}. Total payable: ${formatMoney(lastOrder.total, 'PKR')}. Policy: ${policyText}`
  );

  return (
    <div className="mx-auto max-w-2xl px-4 py-14 space-y-8">
      <div className="rounded-lg border border-[#E4E1DA] bg-white p-8 space-y-6">
        <div className="flex items-start gap-4">
          <CheckCircle2 className="h-10 w-10 text-[#14452F] shrink-0" />
          <div>
            <p className="text-xs font-mono uppercase tracking-wider text-[#14452F]">Order Confirmed</p>
            <h1 className="font-display text-3xl font-semibold text-[#18181B]">
              Thank you, {lastOrder.shipping_address?.name}!
            </h1>
            <p className="text-sm text-[#52525B] mt-1">
              Order <strong className="font-mono text-[#18181B]">{lastOrder.order_number}</strong> has been received and a confirmation dispatch was recorded.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded bg-[#F2F0EB] p-4 text-xs">
          <div>
            <p className="font-semibold text-[#18181B]">Shipping To</p>
            <p className="text-[#52525B] mt-1">{lastOrder.shipping_address?.address_line}</p>
            <p className="text-[#52525B]">
              {lastOrder.shipping_address?.city}, {lastOrder.shipping_address?.province}
            </p>
            <p className="text-[#52525B]">{lastOrder.shipping_address?.phone}</p>
          </div>
          <div>
            <p className="font-semibold text-[#18181B]">Payment Summary</p>
            <p className="text-[#52525B] mt-1 uppercase">Method: {lastOrder.payment_method}</p>
            <p className="text-[#52525B]">Status: {lastOrder.payment_status}</p>
            {lastOrder.credit_used > 0 && (
              <p className="text-[#14452F] tabular-nums">Store Credit: -{formatMoney(lastOrder.credit_used, currency)}</p>
            )}
            <p className="font-semibold text-[#18181B] mt-1 tabular-nums">Total: {formatMoney(lastOrder.total, currency)}</p>
          </div>
        </div>

        <div className="divide-y divide-[#E4E1DA] border-y border-[#E4E1DA]">
          {(lastOrder.items || []).map((item: any, idx: number) => (
            <div key={idx} className="py-3 flex items-center justify-between text-sm">
              <div>
                <p className="font-medium text-[#18181B]">{item.title}</p>
                <p className="text-xs text-[#71717A]">
                  {item.variant_title} × {item.quantity}
                </p>
              </div>
              <span className="font-medium tabular-nums">{formatMoney(item.price * item.quantity, currency)}</span>
            </div>
          ))}
        </div>

        <div className="rounded-md border border-[#14452F]/25 bg-[#14452F]/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs space-y-0.5">
            <p className="font-semibold text-[#18181B]">Fast-Track Order Confirmation via WhatsApp</p>
            <p className="text-[#52525B]">Send a 1-tap verification message for delivery all over Pakistan.</p>
          </div>
          <a
            href={`https://wa.me/${settings?.whatsapp_number || '923709317114'}?text=${waConfirmText}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-md bg-[#14452F] px-4 py-2 text-xs font-medium text-white hover:bg-[#0F3524] shrink-0"
          >
            <MessageCircle className="h-4 w-4" />
            <span>Confirm on WhatsApp</span>
          </a>
        </div>

        <p className="text-xs text-[#52525B]">{policyText}</p>

        <div className="flex flex-wrap gap-3">
          <Button onClick={() => navigate('/track')}>Track Order Status</Button>
          <Button variant="outline" onClick={() => navigate('/collections/all')}>
            Continue Shopping
          </Button>
        </div>
      </div>
    </div>
  );
}
