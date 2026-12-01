import React, { useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { apiFetch } from '../../utils/api';
import { Button } from '../ui/DesignSystem';

export function StoreFooter() {
  const { settings, menus, navigate, lang, setLang, currency, setCurrency, showToast, t } = useStore();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      showToast(res.message, 'success');
      setEmail('');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="border-t border-[#E4E1DA] bg-[#F2F0EB] text-[#18181B] no-print">
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          {/* Brand & Studio Contact */}
          <div className="md:col-span-4 space-y-4">
            <h3 className="font-display text-xl font-semibold tracking-wider">{settings?.logo_text || 'OUTFITS BY KD'}</h3>
            <p className="text-sm leading-relaxed text-[#52525B] max-w-sm">
              Contemporary Pakistani tailoring, handwoven shawls, and full-grain leather footwear. Dispatched nationwide from Rawalpindi.
            </p>
            <div className="space-y-1 text-xs text-[#52525B]">
              <p>{settings?.address}</p>
              <p>{settings?.contact_phone} · {settings?.contact_email}</p>
            </div>

            {/* Language (RTL Urdu) & Currency Switcher */}
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <div className="inline-flex rounded border border-[#D6D2C9] bg-[#FAF9F6] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`px-2.5 py-1 rounded-sm cursor-pointer ${lang === 'en' ? 'bg-[#18181B] text-white' : 'text-[#52525B]'}`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLang('ur')}
                  className={`px-2.5 py-1 rounded-sm cursor-pointer ${lang === 'ur' ? 'bg-[#18181B] text-white' : 'text-[#52525B]'}`}
                >
                  اردو
                </button>
              </div>
              <div className="inline-flex rounded border border-[#D6D2C9] bg-[#FAF9F6] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setCurrency('PKR')}
                  className={`px-2.5 py-1 rounded-sm cursor-pointer ${currency === 'PKR' ? 'bg-[#18181B] text-white' : 'text-[#52525B]'}`}
                >
                  PKR
                </button>
                <button
                  type="button"
                  onClick={() => setCurrency('USD')}
                  className={`px-2.5 py-1 rounded-sm cursor-pointer ${currency === 'USD' ? 'bg-[#18181B] text-white' : 'text-[#52525B]'}`}
                >
                  USD
                </button>
              </div>
            </div>
          </div>

          {/* Shop Links */}
          <div className="md:col-span-2 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#71717A]">Shop</h4>
            <ul className="space-y-2 text-sm">
              {menus.footerShop.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => navigate(item.url)}
                    className="text-[#3F3F46] hover:text-[#18181B] hover:underline underline-offset-4 cursor-pointer"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Customer Care Links */}
          <div className="md:col-span-3 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#71717A]">Help & Company</h4>
            <ul className="space-y-2 text-sm">
              {menus.footerHelp.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => navigate(item.url)}
                    className="text-[#3F3F46] hover:text-[#18181B] hover:underline underline-offset-4 cursor-pointer"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={() => navigate('/pages/privacy-policy')}
                  className="text-[#3F3F46] hover:text-[#18181B] hover:underline underline-offset-4 cursor-pointer"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('/pages/terms')}
                  className="text-[#3F3F46] hover:text-[#18181B] hover:underline underline-offset-4 cursor-pointer"
                >
                  Terms of Service
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('/admin')}
                  className="text-[#14452F] font-medium hover:underline underline-offset-4 cursor-pointer"
                >
                  {t('adminPortal')}
                </button>
              </li>
            </ul>
          </div>

          {/* Newsletter */}
          <div className="md:col-span-3 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#71717A]">Atelier Dispatch</h4>
            <p className="text-xs text-[#52525B] leading-relaxed">
              Receive private access to new fabric batches and seasonal releases.
            </p>
            <form onSubmit={handleSubscribe} className="flex flex-col gap-2">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.pk"
                className="w-full rounded-md border border-[#D6D2C9] bg-[#FAF9F6] px-3 py-2 text-sm focus:border-[#14452F] focus:outline-none"
              />
              <Button type="submit" size="sm" disabled={submitting}>
                {submitting ? 'Joining...' : 'Subscribe'}
              </Button>
            </form>
          </div>
        </div>

        <div className="mt-12 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-[#E4E1DA] pt-6 text-xs text-[#71717A]">
          <p>© {new Date().getFullYear()} {settings?.store_name || 'Outfits By KD'}. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-4">
            <span>Cash on Delivery</span>
            <span>·</span>
            <span>JazzCash</span>
            <span>·</span>
            <span>Easypaisa</span>
            <span>·</span>
            <span>Bank Transfer</span>
            <span>·</span>
            <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="hover:text-[#18181B]">
              Sitemap
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
