import React, { useEffect, useState } from 'react';
import { ChevronDown, Heart, Menu, Search, ShoppingBag, User, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { ProductImage } from '../ui/DesignSystem';
import type { MenuItem } from '../../types/store';

export function StoreHeader() {
  const {
    settings,
    menus,
    routePath,
    navigate,
    cartCount,
    setCartDrawerOpen,
    setSearchOpen,
    wishlistIds,
    customer,
  } = useStore();

  const [barDismissed, setBarDismissed] = useState(false);
  const [barIndex, setBarIndex] = useState(0);
  const [megaOpenId, setMegaOpenId] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileAccordionId, setMobileAccordionId] = useState<number | null>(null);

  const messages = settings?.announcement_messages?.length
    ? settings.announcement_messages
    : ['Complimentary express delivery across Pakistan on orders above Rs. 5,000'];

  useEffect(() => {
    if (messages.length <= 1) return;
    const timer = setInterval(() => {
      setBarIndex((i) => (i + 1) % messages.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [messages.length]);

  const currentPathname = (routePath.split('?')[0] || '/').replace(/\/+$/, '') || '/';

  const isNavActive = (url: string) => {
    const target = (url.split('?')[0] || '/').replace(/\/+$/, '') || '/';
    if (target === '/' || target === '/index.html') {
      return currentPathname === '/' || currentPathname === '/index.html';
    }
    if (target === '/collections/all') {
      return (
        currentPathname === '/collections/all' ||
        (currentPathname.startsWith('/collections/') && currentPathname !== '/collections/new-arrivals')
      );
    }
    return currentPathname === target || currentPathname.startsWith(`${target}/`);
  };

  const navItems = React.useMemo(() => {
    const defaultItems: MenuItem[] = [
      { id: -1, menu_id: 0, parent_id: null, label: 'Home', url: '/', position: 1, featured_image: null },
      { id: -2, menu_id: 0, parent_id: null, label: 'New In', url: '/collections/new-arrivals', position: 2, featured_image: null },
      { id: -3, menu_id: 0, parent_id: null, label: 'Collections', url: '/collections/all', position: 3, featured_image: null },
      { id: -4, menu_id: 0, parent_id: null, label: 'Journal', url: '/blog', position: 4, featured_image: null },
      { id: -5, menu_id: 0, parent_id: null, label: 'Track Order', url: '/track', position: 5, featured_image: null },
      { id: -6, menu_id: 0, parent_id: null, label: 'About', url: '/pages/about', position: 6, featured_image: null },
    ];
    const raw = menus.header || [];
    if (raw.length === 0) return defaultItems;
    const hasHome = raw.some((m) => m.url === '/' || m.label.trim().toLowerCase() === 'home');
    const list = hasHome ? raw : [defaultItems[0], ...raw];
    const order = ['home', 'new in', 'collections', 'journal', 'track order', 'about'];
    return [...list].sort((a, b) => {
      const ia = order.indexOf(a.label.trim().toLowerCase());
      const ib = order.indexOf(b.label.trim().toLowerCase());
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return (a.position ?? 0) - (b.position ?? 0);
    });
  }, [menus.header]);

  const handleLink = (url: string) => {
    setMegaOpenId(null);
    setMobileMenuOpen(false);
    navigate(url);
  };

  const announcementEnabled = settings?.announcement_config?.enabled !== false;
  const announcementBg = settings?.announcement_config?.bg_color || '#18181B';
  const announcementText = settings?.announcement_config?.text_color || '#FAF9F6';

  return (
    <div className="sticky top-0 z-40 no-print">
      {/* Slim Dismissible Announcement Bar */}
      {announcementEnabled && !barDismissed && (
        <div
          className="relative flex min-h-8 items-center justify-center px-9 py-1.5 text-[11px] leading-snug tracking-wide"
          style={{ backgroundColor: announcementBg, color: announcementText }}
        >
          <p className="text-center">{messages[barIndex % messages.length]}</p>
          <button
            type="button"
            onClick={() => setBarDismissed(true)}
            aria-label="Dismiss announcement"
            className="absolute right-2.5 p-1 opacity-70 hover:opacity-100 cursor-pointer"
            style={{ color: announcementText }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 3-Zone Sticky Header */}
      <header
        className="relative border-b border-[#E4E1DA] bg-[#FAF9F6]/95 backdrop-blur-md"
        onMouseLeave={() => setMegaOpenId(null)}
      >
        <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-2 md:gap-4 lg:gap-7 px-3 sm:px-5 lg:px-8">
          {/* Mobile menu trigger + Zone 1: Brand Wordmark */}
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 flex-1 md:flex-initial shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden p-2 -ml-1.5 text-[#18181B] hover:bg-[#F2F0EB] rounded-md shrink-0 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => handleLink('/')}
              className="font-display text-base md:text-[15px] lg:text-xl font-semibold tracking-[0.04em] lg:tracking-[0.08em] text-[#18181B] truncate cursor-pointer"
            >
              {settings?.logo_text || 'OUTFITS BY KD'}
            </button>
          </div>

          {/* Zone 2: Concise Navigation Links (with Mega Menu) */}
          <nav className="hidden md:flex items-center gap-3 lg:gap-6 xl:gap-7 text-xs lg:text-sm font-medium text-[#3F3F46]" aria-label="Main navigation">
            {navItems.slice(0, 6).map((item) => {
              const hasChildren = Boolean(item.children && item.children.length > 0);
              const active = isNavActive(item.url);
              return (
                <div
                  key={item.id}
                  className="relative"
                  onMouseEnter={() => setMegaOpenId(hasChildren ? item.id : null)}
                >
                  <button
                    type="button"
                    onClick={() => handleLink(item.url)}
                    className={`inline-flex items-center gap-1 py-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'text-[#18181B] font-semibold underline decoration-[#14452F] decoration-2 underline-offset-[7px]'
                        : 'text-[#3F3F46] hover:text-[#18181B] hover:underline hover:underline-offset-[7px]'
                    }`}
                  >
                    <span>{item.label}</span>
                    {hasChildren && <ChevronDown className="h-3.5 w-3.5 opacity-70" />}
                  </button>
                </div>
              );
            })}
          </nav>

          {/* Zone 3: Search, Wishlist, Account & Primary Bag Action */}
          <div className="flex items-center gap-1 sm:gap-2 lg:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search store"
              className="flex h-9 w-9 lg:h-10 lg:w-10 items-center justify-center rounded-md text-[#18181B] hover:bg-[#F2F0EB] shrink-0 cursor-pointer"
            >
              <Search className="h-[18px] w-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => handleLink('/wishlist')}
              aria-label="Wishlist"
              className="hidden sm:flex relative h-9 w-9 lg:h-10 lg:w-10 items-center justify-center rounded-md text-[#18181B] hover:bg-[#F2F0EB] cursor-pointer"
            >
              <Heart className="h-[18px] w-[18px]" />
              {wishlistIds.length > 0 && (
                <span className="absolute top-1.5 right-1.5 h-4 min-w-[16px] px-1 rounded-full bg-[#18181B] text-[10px] font-mono text-white flex items-center justify-center">
                  {wishlistIds.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleLink('/account')}
              aria-label="Customer account"
              className="hidden sm:flex h-9 w-9 lg:h-10 lg:w-10 items-center justify-center rounded-md text-[#18181B] hover:bg-[#F2F0EB] cursor-pointer"
              title={customer ? customer.name : 'Account'}
            >
              <User className="h-[18px] w-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 sm:gap-2 rounded-md bg-[#14452F] px-2.5 sm:px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0F3624] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="h-4 w-4" />
              <span className="tabular-nums">Bag ({cartCount})</span>
            </button>
          </div>
        </div>

        {/* Desktop & Tablet Mega Menu Dropdown */}
        {megaOpenId !== null && (
          <div className="hidden md:block absolute inset-x-0 top-full border-b border-[#E4E1DA] bg-[#FAF9F6] shadow-lg">
            {(() => {
              const parent = navItems.find((m) => m.id === megaOpenId);
              if (!parent || !parent.children?.length) return null;
              return (
                <div className="mx-auto grid max-w-[1360px] grid-cols-12 gap-8 px-8 py-8">
                  <div className="col-span-5 space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#71717A]">{parent.label}</p>
                    <ul className="space-y-2.5">
                      {parent.children.map((child) => (
                        <li key={child.id}>
                          <button
                            type="button"
                            onClick={() => handleLink(child.url)}
                            className="text-base font-medium text-[#18181B] hover:text-[#14452F] hover:underline underline-offset-4 cursor-pointer"
                          >
                            {child.label}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="col-span-7 grid grid-cols-2 gap-4">
                    {parent.children
                      .filter((c) => c.featured_image)
                      .slice(0, 2)
                      .map((feat) => (
                        <button
                          key={feat.id}
                          type="button"
                          onClick={() => handleLink(feat.url)}
                          className="group relative aspect-[4/3] overflow-hidden rounded-md border border-[#E4E1DA] text-left cursor-pointer"
                        >
                          <ProductImage src={feat.featured_image} alt={feat.label} className="h-full w-full transition-transform duration-300 group-hover:scale-105" />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                          <span className="absolute bottom-3 left-3 text-sm font-medium text-white">{feat.label}</span>
                        </button>
                      ))}
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </header>

      {/* Mobile Slide-In Drawer with Accordion Submenus */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden bg-black/45">
          <div className="w-80 max-w-[85vw] bg-[#FAF9F6] h-full flex flex-col border-r border-[#E4E1DA] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E4E1DA] px-5 py-4">
              <span className="font-display text-lg font-semibold tracking-wider text-[#18181B]">
                {settings?.logo_text || 'OUTFITS BY KD'}
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close mobile menu"
                className="p-2 rounded-md text-[#52525B] hover:bg-[#F2F0EB] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 divide-y divide-[#E4E1DA]">
              {navItems.map((item) => {
                const hasChildren = Boolean(item.children && item.children.length > 0);
                const isOpen = mobileAccordionId === item.id;
                const active = isNavActive(item.url);
                return (
                  <div key={item.id} className="py-3">
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => handleLink(item.url)}
                        className={`text-base text-left flex-1 cursor-pointer ${
                          active
                            ? 'font-semibold text-[#14452F] underline decoration-[#14452F] decoration-2 underline-offset-4'
                            : 'font-medium text-[#18181B]'
                        }`}
                      >
                        {item.label}
                      </button>
                      {hasChildren && (
                        <button
                          type="button"
                          onClick={() => setMobileAccordionId(isOpen ? null : item.id)}
                          aria-label={`Toggle ${item.label} submenu`}
                          className="p-2 text-[#52525B] cursor-pointer"
                        >
                          <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                        </button>
                      )}
                    </div>
                    {hasChildren && isOpen && (
                      <div className="mt-2 pl-3 space-y-2 border-l border-[#E4E1DA]">
                        {item.children!.map((sub) => (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => handleLink(sub.url)}
                            className="block w-full text-left py-1 text-sm text-[#52525B] hover:text-[#18181B] cursor-pointer"
                          >
                            {sub.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="pt-4 space-y-2">
                <button
                  type="button"
                  onClick={() => handleLink('/account')}
                  className="flex items-center gap-2.5 w-full py-2 text-sm font-medium text-[#18181B] cursor-pointer"
                >
                  <User className="h-4 w-4" />
                  <span>{customer ? customer.name : 'Customer Account'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleLink('/wishlist')}
                  className="flex items-center gap-2.5 w-full py-2 text-sm font-medium text-[#18181B] cursor-pointer"
                >
                  <Heart className="h-4 w-4" />
                  <span>Wishlist ({wishlistIds.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleLink('/admin')}
                  className="flex items-center gap-2.5 w-full py-2 text-sm font-medium text-[#14452F] cursor-pointer"
                >
                  <span>Merchant Admin Console</span>
                </button>
              </div>
            </div>
          </div>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}
    </div>
  );
}
