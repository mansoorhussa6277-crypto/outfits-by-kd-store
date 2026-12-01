import React, { useState } from 'react';
import { ChevronDown, Eye, Heart, Plus, Star, X } from 'lucide-react';
import type { Product } from '../../types/store';
import { useStore } from '../../context/StoreContext';
import { formatMoney } from '../../utils/format';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#14452F] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';
  const sizes = {
    sm: 'px-3.5 py-2 text-xs min-h-[36px] rounded-md',
    md: 'px-5 py-2.5 text-sm min-h-[42px] rounded-md',
    lg: 'px-7 py-3.5 text-sm min-h-[48px] rounded-md',
  };
  const variants = {
    primary: 'bg-[#14452F] text-white hover:bg-[#0F3624]',
    secondary: 'bg-[#18181B] text-white hover:bg-[#27272A]',
    outline: 'border border-[#D6D2C9] bg-transparent text-[#18181B] hover:border-[#18181B] hover:bg-[#F2F0EB]/60',
    ghost: 'bg-transparent text-[#18181B] hover:bg-[#F2F0EB]',
    danger: 'bg-[#B91C1C] text-white hover:bg-[#991B1B]',
  };
  return (
    <button className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} {...rest}>
      {children}
    </button>
  );
}

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  labelClassName?: string;
}

export function Input({ label, error, className = '', labelClassName = '', id, ...rest }: InputProps) {
  const inputId = id || (label ? `inp-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);
  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label htmlFor={inputId} className={`block text-xs font-medium text-[#3F3F46] ${labelClassName}`.trim()}>
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={`w-full rounded-md border border-[#D6D2C9] bg-white px-3.5 py-2.5 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:border-[#14452F] focus:outline-none focus:ring-1 focus:ring-[#14452F] min-h-[42px] ${
          error ? 'border-[#B91C1C]' : ''
        } ${className}`}
        {...rest}
      />
      {error && <p className="text-xs text-[#B91C1C]">{error}</p>}
    </div>
  );
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: React.ReactNode;
  tone?: 'neutral' | 'accent' | 'warning' | 'danger' | 'success';
}) {
  const tones = {
    neutral: 'text-[#52525B] border-[#E4E1DA] bg-[#F2F0EB]',
    accent: 'text-[#14452F] border-[#14452F]/25 bg-[#14452F]/5',
    warning: 'text-[#92400E] border-[#F59E0B]/30 bg-[#FEF3C7]',
    danger: 'text-[#991B1B] border-[#EF4444]/30 bg-[#FEE2E2]',
    success: 'text-[#166534] border-[#16A34A]/30 bg-[#DCFCE7]',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium border rounded ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function RatingStars({ rating, count }: { rating: number; count?: number }) {
  return (
    <div className="inline-flex items-center gap-1.5 text-xs text-[#52525B]">
      <div className="flex items-center gap-0.5 text-[#18181B]" aria-label={`Rated ${rating} out of 5`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Star
            key={n}
            className={`h-3.5 w-3.5 ${n <= Math.round(rating) ? 'fill-[#18181B] text-[#18181B]' : 'text-[#D6D2C9]'}`}
          />
        ))}
      </div>
      <span className="tabular-nums font-medium text-[#18181B]">{rating > 0 ? rating.toFixed(1) : 'New'}</span>
      {count !== undefined && count > 0 && <span className="text-[#71717A] tabular-nums">({count})</span>}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  maxWidth = 'max-w-2xl',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]" role="dialog" aria-modal="true">
      <div className={`relative w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-lg bg-[#FAF9F6] border border-[#E4E1DA] shadow-xl`}>
        <div className="flex items-center justify-between border-b border-[#E4E1DA] px-6 py-4 sticky top-0 bg-[#FAF9F6] z-10">
          <h3 className="font-display text-lg font-semibold text-[#18181B]">{title || ''}</h3>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-md text-[#52525B] hover:text-[#18181B] hover:bg-[#F2F0EB] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

export function Drawer({
  open,
  onClose,
  title,
  side = 'right',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  side?: 'left' | 'right';
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex bg-black/45 backdrop-blur-[1px]" role="dialog" aria-modal="true">
      {side === 'right' && <div className="flex-1" onClick={onClose} />}
      <div
        className={`relative w-full max-w-md bg-[#FAF9F6] h-full flex flex-col border-[#E4E1DA] shadow-2xl ${
          side === 'right' ? 'border-l' : 'border-r'
        }`}
      >
        <div className="flex items-center justify-between border-b border-[#E4E1DA] px-6 py-4">
          <h3 className="font-display text-lg font-semibold text-[#18181B]">{title}</h3>
          <button
            onClick={onClose}
            aria-label="Close drawer"
            className="p-2 rounded-md text-[#52525B] hover:text-[#18181B] hover:bg-[#F2F0EB] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">{children}</div>
      </div>
      {side === 'left' && <div className="flex-1" onClick={onClose} />}
    </div>
  );
}

export function Accordion({ items }: { items: Array<{ title: string; content: React.ReactNode }> }) {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  return (
    <div className="divide-y divide-[#E4E1DA] border-y border-[#E4E1DA]">
      {items.map((item, idx) => {
        const isOpen = openIdx === idx;
        return (
          <div key={item.title}>
            <button
              type="button"
              onClick={() => setOpenIdx(isOpen ? null : idx)}
              className="flex w-full items-center justify-between py-4 text-left text-sm font-medium text-[#18181B] hover:text-[#14452F] cursor-pointer"
            >
              <span>{item.title}</span>
              <ChevronDown className={`h-4 w-4 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} />
            </button>
            {isOpen && <div className="pb-4 text-sm leading-relaxed text-[#52525B]">{item.content}</div>}
          </div>
        );
      })}
    </div>
  );
}

export function Tabs({
  tabs,
  active,
  onChange,
}: {
  tabs: Array<{ id: string; label: string }>;
  active: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="inline-flex items-center gap-1 p-1 bg-[#F2F0EB] rounded-lg border border-[#E4E1DA]">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          className={`px-4 py-1.5 text-xs font-medium rounded-md transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            active === tab.id ? 'bg-white text-[#18181B] shadow-sm' : 'text-[#52525B] hover:text-[#18181B]'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded bg-[#ECE9E2] ${className}`} />;
}

/**
 * Renders studio product imagery or bespoke tailored technical garment SVGs
 * with a mandatory zero-broken-image fallback container.
 */
export function ProductImage({
  src,
  alt,
  className = '',
  imgClassName = '',
  fit = 'cover',
  objectPosition = '50% 0%',
  eager = false,
  width,
  height,
}: {
  src?: string | null;
  alt: string;
  className?: string;
  imgClassName?: string;
  fit?: 'cover' | 'contain';
  objectPosition?: string;
  eager?: boolean;
  width?: number;
  height?: number;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  React.useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [src]);

  if (src && src.startsWith('svg:')) {
    const kind = src.replace('svg:', '');
    return (
      <div className={`relative flex flex-col items-center justify-center bg-[#F2F0EB] text-[#18181B] overflow-hidden ${className}`}>
        <svg viewBox="0 0 240 180" className="w-3/4 h-3/4 text-[#27272A]" fill="none" stroke="currentColor" strokeWidth="1.5">
          {kind === 'wool-waistcoat' ? (
            <>
              <path d="M80 28 L104 22 L120 46 L136 22 L160 28 L174 62 L162 146 L120 156 L78 146 L66 62 Z" fill="#E6E2D8" />
              <path d="M120 46 L120 156" />
              <circle cx="120" cy="72" r="2" fill="currentColor" />
              <circle cx="120" cy="94" r="2" fill="currentColor" />
              <circle cx="120" cy="116" r="2" fill="currentColor" />
              <path d="M84 102 H108 V124 H84 Z" />
              <path d="M132 102 H156 V124 H132 Z" />
            </>
          ) : kind === 'studio-tote' ? (
            <>
              <path d="M96 58 C96 28 144 28 144 58" stroke="#78350F" strokeWidth="2.5" />
              <path d="M72 58 H168 L176 150 H64 Z" fill="#EFECE4" />
              <path d="M64 82 H176" strokeDasharray="3 3" stroke="#14452F" />
              <rect x="104" y="98" width="32" height="22" stroke="#14452F" />
            </>
          ) : (
            <>
              <path d="M92 28 L120 38 L148 28 L184 52 L170 86 L154 78 L154 152 L86 152 L86 78 L70 86 L56 52 Z" fill="#FAF9F6" />
              <path d="M104 26 Q120 34 136 26 L136 36 Q120 44 104 36 Z" fill="#E4E1DA" />
              <path d="M120 38 V96" />
              <circle cx="120" cy="54" r="1.8" fill="currentColor" />
              <circle cx="120" cy="72" r="1.8" fill="currentColor" />
              <circle cx="120" cy="90" r="1.8" fill="currentColor" />
            </>
          )}
        </svg>
        <span className="mt-1 text-[10px] uppercase tracking-[0.16em] text-[#71717A] font-mono">Atelier Pattern Edition</span>
      </div>
    );
  }

  if (!src || failed) {
    return (
      <div className={`flex flex-col items-center justify-center bg-[#F2F0EB] p-4 text-center ${className}`}>
        <span className="font-display text-sm text-[#52525B]">{alt}</span>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden ${fit === 'contain' ? 'bg-[#F2F0EB]' : 'bg-[#ECE9E2]'} ${className}`}>
      {!loaded && <div className="absolute inset-0 animate-pulse bg-[#ECE9E2]" aria-hidden="true" />}
      <img
        ref={(el) => {
          if (el && el.complete && el.naturalWidth > 0 && !loaded) {
            setLoaded(true);
          }
        }}
        src={src}
        alt={alt}
        width={width}
        height={height}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => {
          setFailed(true);
          setLoaded(true);
        }}
        style={fit === 'cover' ? { objectPosition } : undefined}
        className={`h-full w-full ${fit === 'contain' ? 'object-contain p-1.5' : 'object-cover'} ${imgClassName} transition-opacity duration-300 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}

export function ProductCard({ product }: { product: Product }) {
  const { navigate, currency, wishlistIds, toggleWishlist, setQuickViewProduct, addToCart, t } = useStore();
  const [hovered, setHovered] = useState(false);

  const primaryVariant = product.variants.find((v) => v.stock_quantity > 0) || product.variants[0];
  const inStock = product.variants.some((v) => v.stock_quantity > 0 || v.allow_backorder);
  const price = primaryVariant?.price ?? 0;
  const compareAt = primaryVariant?.compare_at_price ?? null;
  const discountPct = compareAt && compareAt > price ? Math.round(((compareAt - price) / compareAt) * 100) : 0;
  const isSaved = wishlistIds.includes(product.id);

  const primaryObj = product.images[0];
  const secondaryObj = product.images[1];
  const activeImgObj = hovered && secondaryObj ? secondaryObj : primaryObj;
  const activeUrl = activeImgObj?.url;
  const cardFit = product.image_fit === 'contain' ? 'contain' : 'cover';
  const objectPosition = `${activeImgObj?.focal_x ?? 50}% ${activeImgObj?.focal_y ?? 0}%`;

  const statusTag = !inStock ? 'Sold Out' : discountPct > 0 ? `Save ${discountPct}%` : product.is_new ? 'New Arrival' : null;

  return (
    <article
      className="group flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="relative aspect-[3/4] w-full overflow-hidden rounded-md bg-[#F2F0EB] border border-[#E4E1DA]">
        <button
          type="button"
          onClick={() => navigate(`/products/${product.slug}`)}
          className="block h-full w-full text-left cursor-pointer"
          aria-label={`View ${product.title}`}
        >
          <ProductImage
            src={activeUrl}
            alt={activeImgObj?.alt_text || product.title}
            fit={cardFit}
            objectPosition={objectPosition}
            width={600}
            height={800}
            className="h-full w-full"
            imgClassName="transition-transform duration-300 group-hover:scale-105"
          />
        </button>

        {/* Top-left subtle single text status marker */}
        {statusTag && (
          <span className="pointer-events-none absolute top-3 left-3 bg-[#FAF9F6]/92 px-2 py-0.5 text-[11px] font-medium tracking-wide text-[#18181B] border border-[#E4E1DA] rounded">
            {statusTag}
          </span>
        )}

        {/* Top-right wishlist toggle */}
        <button
          type="button"
          onClick={() => toggleWishlist(product.id)}
          aria-label={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
          className="absolute top-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-[#FAF9F6]/90 border border-[#E4E1DA] text-[#18181B] hover:bg-white transition-colors cursor-pointer"
        >
          <Heart className={`h-4 w-4 ${isSaved ? 'fill-[#B91C1C] text-[#B91C1C]' : ''}`} />
        </button>

        {/* Hover Quick View & Quick Add bar */}
        <div className="absolute inset-x-3 bottom-3 flex items-center gap-2 opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-150">
          <button
            type="button"
            onClick={() => setQuickViewProduct(product)}
            className="flex-1 flex items-center justify-center gap-1.5 rounded bg-[#FAF9F6]/95 border border-[#E4E1DA] py-2 text-xs font-medium text-[#18181B] hover:bg-white cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{t('quickView')}</span>
          </button>
          {primaryVariant && inStock && (
            <button
              type="button"
              onClick={() => addToCart(product, primaryVariant, 1, true)}
              className="flex-1 flex items-center justify-center gap-1.5 rounded bg-[#14452F] py-2 text-xs font-medium text-white hover:bg-[#0F3624] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t('quickAdd')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Clean unboxed metadata */}
      <div className="mt-3 flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-[0.08em] text-[#71717A]">
          <span>{product.vendor} · {product.product_type}</span>
          {(product.review_count || 0) > 0 && (
            <span className="inline-flex items-center gap-1 text-[#18181B] font-medium normal-case tracking-normal tabular-nums">
              ★ {product.avg_rating?.toFixed(1)}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => navigate(`/products/${product.slug}`)}
          className="text-left text-base font-semibold text-[#18181B] hover:text-[#14452F] transition-colors line-clamp-1 cursor-pointer"
        >
          {product.title}
        </button>
        <div className="flex items-baseline gap-2 tabular-nums">
          <span className="text-[15px] font-semibold text-[#18181B]">{formatMoney(price, currency)}</span>
          {Boolean(compareAt && compareAt > price) && (
            <span className="text-xs text-[#71717A] line-through">{formatMoney(compareAt!, currency)}</span>
          )}
        </div>
      </div>
    </article>
  );
}
