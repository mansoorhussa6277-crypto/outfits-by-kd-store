import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Info,
  MessageCircle,
  RotateCw,
  ShoppingBag,
  X,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { formatMoney } from '../../utils/format';
import { SHOWCASE_DRESSES, type ShowcaseDress } from '../../data/collectionShowcaseData';

type BuyAnimPhase = 'idle' | 'folding' | 'dropping' | 'bagged';

interface CollectionShowcaseProps {
  dresses?: ShowcaseDress[];
  defaultCenterIndex?: number;
  embedded?: boolean;
  previewMode?: boolean;
}

interface GarmentPalette {
  base: string;
  shade: string;
  highlight: string;
  trim: string;
  seam: string;
  collar: string;
}

const SVG_GARMENT_PALETTES: Record<string, GarmentPalette> = {
  charcoal: {
    base: '#2B2C30',
    shade: '#1B1C20',
    highlight: '#3D3F46',
    trim: '#9CA3AF',
    seam: '#484A52',
    collar: '#202126',
  },
  espresso: {
    base: '#3D2920',
    shade: '#281912',
    highlight: '#52382D',
    trim: '#EFE8DC',
    seam: '#6A4D3E',
    collar: '#EDE6D8',
  },
  ivory: {
    base: '#EFECE3',
    shade: '#DDD6C7',
    highlight: '#FAF8F3',
    trim: '#C4B8A3',
    seam: '#D5CCB9',
    collar: '#E6E0D3',
  },
  olive: {
    base: '#4E583D',
    shade: '#38402B',
    highlight: '#647050',
    trim: '#879371',
    seam: '#687354',
    collar: '#424B33',
  },
  sandstone: {
    base: '#CFAF86',
    shade: '#B28F66',
    highlight: '#E3C8A4',
    trim: '#A47F55',
    seam: '#A47F55',
    collar: '#C5A276',
  },
  slate: {
    base: '#2D3A4B',
    shade: '#1D2735',
    highlight: '#3F5168',
    trim: '#9FB0C4',
    seam: '#4B5E77',
    collar: '#243040',
  },
};

function TailoredGarmentSvg({ token, alt }: { token: string; alt: string }) {
  const parts = token.replace('svg:garment:', '').split('-');
  const paletteKey = parts[0] || 'charcoal';
  const side = parts[1] === 'back' ? 'back' : 'front';
  const pal = SVG_GARMENT_PALETTES[paletteKey] || SVG_GARMENT_PALETTES.charcoal;
  const uid = `g-${paletteKey}-${side}`;

  return (
    <div className="relative h-full w-full flex items-center justify-center select-none" aria-label={alt}>
      <svg
        viewBox="0 0 360 480"
        className="h-full w-full drop-shadow-[0_12px_18px_rgba(24,20,16,0.12)]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={`${uid}-fabric`} x1="60" y1="60" x2="300" y2="440" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={pal.highlight} />
            <stop offset="52%" stopColor={pal.base} />
            <stop offset="100%" stopColor={pal.shade} />
          </linearGradient>
          <linearGradient id={`${uid}-fold`} x1="180" y1="100" x2="180" y2="440" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#000000" stopOpacity="0.14" />
            <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.18" />
          </linearGradient>
        </defs>

        {/* Minimalist brushed steel hanger */}
        <path
          d="M180 28 C180 18 193 16 193 26 C193 33 181 36 180 43"
          stroke="#9CA3AF"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M180 43 L130 69 C126 71 128 76 133 76 L227 76 C232 76 234 71 230 69 Z"
          stroke="#9CA3AF"
          strokeWidth="2.3"
          strokeLinejoin="round"
        />

        {/* Sleeves */}
        <path
          d="M116 84 L82 238 L108 244 L126 146 Z"
          fill={`url(#${uid}-fabric)`}
          stroke={pal.seam}
          strokeWidth="1"
        />
        <path
          d="M244 84 L278 238 L252 244 L234 146 Z"
          fill={`url(#${uid}-fabric)`}
          stroke={pal.seam}
          strokeWidth="1"
        />
        {/* Sleeve cuffs */}
        <path d="M84 228 L110 234" stroke={pal.trim} strokeWidth="2" />
        <path d="M276 228 L250 234" stroke={pal.trim} strokeWidth="2" />

        {/* Main Garment Silhouette */}
        <path
          d="M150 67 C163 77 197 77 210 67 L244 84 L236 168 L244 434 C205 440 155 440 116 434 L124 168 L116 84 Z"
          fill={`url(#${uid}-fabric)`}
          stroke={pal.seam}
          strokeWidth="1.2"
        />

        {/* Natural vertical drape shading */}
        <path
          d="M150 67 C163 77 197 77 210 67 L244 84 L236 168 L244 434 C205 440 155 440 116 434 L124 168 L116 84 Z"
          fill={`url(#${uid}-fold)`}
        />

        {side === 'front' ? (
          <>
            {/* Mandarin collar */}
            <path
              d="M150 66 C163 76 197 76 210 66 L207 55 C195 62 165 62 153 55 Z"
              fill={pal.collar}
              stroke={pal.trim}
              strokeWidth="1.2"
            />
            {/* Front placket & tonal trim */}
            <path d="M174 74 V196 L180 206 L186 196 V74" fill={pal.shade} stroke={pal.trim} strokeWidth="1" />
            <circle cx="180" cy="96" r="2.2" fill={pal.trim} />
            <circle cx="180" cy="122" r="2.2" fill={pal.trim} />
            <circle cx="180" cy="148" r="2.2" fill={pal.trim} />
            <circle cx="180" cy="174" r="2.2" fill={pal.trim} />
            {/* Side slits & hem stitching */}
            <path d="M119 370 V433" stroke={pal.trim} strokeWidth="1.2" strokeOpacity="0.6" />
            <path d="M241 370 V433" stroke={pal.trim} strokeWidth="1.2" strokeOpacity="0.6" />
            <path d="M122 426 Q180 431 238 426" stroke={pal.trim} strokeWidth="1" strokeDasharray="3 3" strokeOpacity="0.7" />
          </>
        ) : (
          <>
            {/* Clean Tailored Back View: Shoulder yoke, box pleat & keyhole */}
            <path
              d="M152 67 Q180 76 208 67"
              stroke={pal.trim}
              strokeWidth="1.6"
            />
            <path d="M121 112 Q180 120 239 112" stroke={pal.seam} strokeWidth="1.1" />
            {/* Subtle back keyhole closure */}
            <path d="M180 74 V104" stroke={pal.shade} strokeWidth="3.2" strokeLinecap="round" />
            <circle cx="180" cy="74" r="2.4" fill={pal.trim} />
            {/* Center tailored pleat / princess seams */}
            <path d="M180 116 V436" stroke={pal.seam} strokeWidth="1" strokeOpacity="0.65" />
            <path d="M148 92 Q154 180 144 350" stroke={pal.seam} strokeWidth="0.9" strokeOpacity="0.45" />
            <path d="M212 92 Q206 180 216 350" stroke={pal.seam} strokeWidth="0.9" strokeOpacity="0.45" />
            <path d="M122 426 Q180 431 238 426" stroke={pal.trim} strokeWidth="1" strokeDasharray="3 3" strokeOpacity="0.65" />
          </>
        )}
      </svg>
    </div>
  );
}

function ShowcaseGarmentMedia({
  src,
  alt,
  eager = false,
}: {
  src: string;
  alt: string;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (src.startsWith('svg:garment:')) {
    return <TailoredGarmentSvg token={src} alt={alt} />;
  }

  if (failed) {
    return <TailoredGarmentSvg token="svg:garment:ivory-front" alt={alt} />;
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      draggable={false}
      onError={() => setFailed(true)}
      className="h-full w-full object-contain select-none pointer-events-none"
    />
  );
}

export function CollectionShowcase({
  dresses: dressesProp,
  defaultCenterIndex,
  embedded = false,
  previewMode = false,
}: CollectionShowcaseProps) {
  const { settings, currency, navigate } = useStore();
  const [liveDresses, setLiveDresses] = useState<ShowcaseDress[]>(() => dressesProp ?? SHOWCASE_DRESSES);
  const dresses = dressesProp ?? liveDresses;
  const total = dresses.length;
  const [activeIndex, setActiveIndex] = useState<number>(() =>
    defaultCenterIndex !== undefined
      ? Math.max(0, Math.min(defaultCenterIndex, Math.max(0, total - 1)))
      : Math.min(3, Math.max(0, total - 1))
  );
  const [isFlipped, setIsFlipped] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [sizePrompt, setSizePrompt] = useState(false);
  const [buyAnimPhase, setBuyAnimPhase] = useState<BuyAnimPhase>('idle');
  const [bagConfirmText, setBagConfirmText] = useState('');
  const [pendingWaUrl, setPendingWaUrl] = useState('');

  useEffect(() => {
    if (dressesProp !== undefined) return;
    let cancelled = false;
    fetch('/api/showcase')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data || !Array.isArray(data.dresses) || data.dresses.length === 0) return;
        setLiveDresses(data.dresses);
        if (typeof data.defaultCenterIndex === 'number') {
          setActiveIndex((curr) =>
            hasInteracted ? Math.min(curr, data.dresses.length - 1) : Math.max(0, Math.min(data.defaultCenterIndex, data.dresses.length - 1))
          );
        }
      })
      .catch(() => {
        // Fallback seamlessly to curated SHOWCASE_DRESSES
      });
    return () => {
      cancelled = true;
    };
  }, [dressesProp, hasInteracted]);

  useEffect(() => {
    if (defaultCenterIndex !== undefined && dressesProp) {
      setActiveIndex(Math.max(0, Math.min(defaultCenterIndex, Math.max(0, dressesProp.length - 1))));
      setIsFlipped(false);
    }
  }, [defaultCenterIndex, dressesProp]);

  useEffect(() => {
    if (total > 0 && activeIndex >= total) {
      setActiveIndex(total - 1);
    }
  }, [total, activeIndex]);

  // Responsive visible radius: mobile = 1 (3 visible), tablet = 2 (5 visible), desktop = 3 (7 visible)
  const [viewportTier, setViewportTier] = useState<'mobile' | 'tablet' | 'desktop'>(() => {
    if (typeof window === 'undefined') return 'desktop';
    if (window.innerWidth < 768) return 'mobile';
    if (window.innerWidth < 1024) return 'tablet';
    return 'desktop';
  });

  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    const updateTier = () => {
      const w = window.innerWidth;
      setViewportTier(w < 768 ? 'mobile' : w < 1024 ? 'tablet' : 'desktop');
    };
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMq = () => setPrefersReducedMotion(mq.matches);

    window.addEventListener('resize', updateTier, { passive: true });
    mq.addEventListener?.('change', onMq);
    return () => {
      window.removeEventListener('resize', updateTier);
      mq.removeEventListener?.('change', onMq);
    };
  }, []);

  const tapTimerRef = useRef<number | null>(null);
  const buyTimersRef = useRef<number[]>([]);
  const prevOffsetsRef = useRef<Record<string, number>>({});
  const stageTouchStartRef = useRef<{ x: number; y: number } | null>(null);
  const sheetTouchStartYRef = useRef<number | null>(null);
  const didSwipeRef = useRef(false);
  const showcaseRootRef = useRef<HTMLElement | null>(null);

  const clearTapTimer = useCallback(() => {
    if (tapTimerRef.current !== null) {
      window.clearTimeout(tapTimerRef.current);
      tapTimerRef.current = null;
    }
  }, []);

  const clearBuyTimers = useCallback(() => {
    buyTimersRef.current.forEach((id) => window.clearTimeout(id));
    buyTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearTapTimer();
      clearBuyTimers();
    };
  }, [clearTapTimer, clearBuyTimers]);

  const activeDress = dresses[activeIndex] || dresses[0];

  const moveToIndex = useCallback(
    (nextIdx: number) => {
      if (total <= 0 || buyAnimPhase !== 'idle') return;
      clearTapTimer();
      const normalized = ((nextIdx % total) + total) % total;
      setHasInteracted(true);
      setIsFlipped(false);
      setSelectedSize('');
      setSizePrompt(false);
      setActiveIndex(normalized);
    },
    [total, buyAnimPhase, clearTapTimer]
  );

  // Compute signed shortest circular offset [-half .. +half] for each dress
  const half = Math.floor(total / 2);
  const offsetsById = useMemo(() => {
    const map: Record<string, number> = {};
    dresses.forEach((dress, idx) => {
      let diff = idx - activeIndex;
      while (diff > half) diff -= total;
      while (diff < -half) diff += total;
      map[dress.id] = diff;
    });
    return map;
  }, [dresses, activeIndex, half, total]);

  // Identify wrapped edge items to prevent crossing behind in front of user
  const wrappedIds = useMemo(() => {
    const wrapped = new Set<string>();
    const prev = prevOffsetsRef.current;
    Object.keys(offsetsById).forEach((id) => {
      if (prev[id] !== undefined && Math.abs(offsetsById[id] - prev[id]) > half) {
        wrapped.add(id);
      }
    });
    return wrapped;
  }, [offsetsById, half]);

  useEffect(() => {
    prevOffsetsRef.current = offsetsById;
  }, [offsetsById]);

  // Keyboard navigation: Escape closes details; Left/Right arrows slide when showcase is in focus or fullPage
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      if (e.key === 'Escape' && detailsOpen) {
        e.preventDefault();
        setDetailsOpen(false);
        return;
      }

      const isRelevant =
        !embedded ||
        detailsOpen ||
        (showcaseRootRef.current && showcaseRootRef.current.contains(document.activeElement));

      if (!isRelevant && embedded) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        moveToIndex(activeIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        moveToIndex(activeIndex - 1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [detailsOpen, embedded, activeIndex, moveToIndex]);

  // Center dress tap handler: wait 280ms to distinguish single tap (flip) vs double tap (details)
  const handleCenterTap = () => {
    if (buyAnimPhase !== 'idle') return;
    if (didSwipeRef.current) {
      didSwipeRef.current = false;
      return;
    }
    setHasInteracted(true);

    if (tapTimerRef.current !== null) {
      window.clearTimeout(tapTimerRef.current);
      tapTimerRef.current = null;
      setDetailsOpen(true);
      return;
    }

    tapTimerRef.current = window.setTimeout(() => {
      tapTimerRef.current = null;
      setIsFlipped((prev) => !prev);
    }, 280);
  };

  const handleSideTap = (idx: number) => {
    if (buyAnimPhase !== 'idle') return;
    if (didSwipeRef.current) {
      didSwipeRef.current = false;
      return;
    }
    moveToIndex(idx);
  };

  const whatsappNumber = (settings?.whatsapp_number || '923709317114').replace(/[^0-9]/g, '') || '923709317114';

  const buildWhatsappUrl = (dress: ShowcaseDress, sizeLabel: string) => {
    const activePrice = dress.salePrice ?? dress.price;
    const msg = `Assalam-o-Alaikum Outfits By KD, I would like to order "${dress.name}" (Size: ${sizeLabel}) — ${formatMoney(activePrice, currency)}.`;
    return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(msg)}`;
  };

  const openWhatsappTab = (url: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleBuyNow = () => {
    if (!activeDress) return;
    if (!selectedSize) {
      setSizePrompt(true);
      return;
    }

    clearBuyTimers();
    setSizePrompt(false);
    setHasInteracted(true);
    setDetailsOpen(false);
    setIsFlipped(false);

    const waUrl = buildWhatsappUrl(activeDress, selectedSize);
    setPendingWaUrl(waUrl);
    setBagConfirmText(`${activeDress.name} (Size ${selectedSize}) placed in bag`);

    setBuyAnimPhase('folding');

    const t1 = window.setTimeout(() => {
      setBuyAnimPhase('dropping');
    }, 380);

    const t2 = window.setTimeout(() => {
      setBuyAnimPhase('bagged');
    }, 840);

    const t3 = window.setTimeout(() => {
      openWhatsappTab(waUrl);
    }, 1420);

    const t4 = window.setTimeout(() => {
      setBuyAnimPhase('idle');
    }, 3800);

    buyTimersRef.current = [t1, t2, t3, t4];
  };

  const handleDirectWhatsApp = () => {
    if (!activeDress) return;
    const sizeLabel = selectedSize || activeDress.sizes[0] || 'Standard';
    const waUrl = buildWhatsappUrl(activeDress, sizeLabel);
    openWhatsappTab(waUrl);
  };

  const visibleRadius = viewportTier === 'mobile' ? 1 : viewportTier === 'tablet' ? 2 : 3;
  const stepX = viewportTier === 'mobile' ? 158 : viewportTier === 'tablet' ? 164 : 186;
  const cardWidth = viewportTier === 'mobile' ? 224 : viewportTier === 'tablet' ? 254 : 292;
  const cardHeight = Math.round(cardWidth * (4 / 3));

  const effectivePrice = activeDress ? activeDress.salePrice ?? activeDress.price : 0;

  return (
    <section
      ref={showcaseRootRef}
      tabIndex={0}
      aria-label="Collection Showcase"
      className="relative w-full overflow-hidden bg-[#FAFAF8] text-[#1F2937] border-y border-[#E8E8E8] py-12 sm:py-16 lg:py-20 focus:outline-none"
    >
      {/* Subtle Atelier Top Header */}
      <div className="mx-auto max-w-[1440px] px-4 md:px-[24px] lg:px-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-[#E8E8E8]">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#6B7280]">
              Outfits By KD · Atelier Rack
            </p>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#1F2937] mt-2 [text-wrap:balance]">
              Collection Showcase
            </h2>
          </div>
          {!previewMode && (
            <div className="flex items-center gap-5">
              {embedded ? (
                <button
                  type="button"
                  onClick={() => navigate('/collection')}
                  className="text-xs font-medium uppercase tracking-[0.14em] text-[#1F2937] hover:text-[#4B5563] underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open Dedicated Gallery →
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className="text-xs font-medium uppercase tracking-[0.14em] text-[#1F2937] hover:text-[#4B5563] underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  ← Back to Home
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Interactive Hanging Rail Stage */}
      <div
        className="relative mx-auto max-w-[1440px] px-2 sm:px-6 lg:px-12 mt-8 sm:mt-10 select-none"
        onTouchStart={(e) => {
          const touch = e.touches[0];
          if (!touch) return;
          stageTouchStartRef.current = { x: touch.clientX, y: touch.clientY };
          didSwipeRef.current = false;
        }}
        onTouchEnd={(e) => {
          if (!stageTouchStartRef.current) return;
          const touch = e.changedTouches[0];
          if (!touch) return;
          const dx = touch.clientX - stageTouchStartRef.current.x;
          const dy = touch.clientY - stageTouchStartRef.current.y;
          stageTouchStartRef.current = null;
          if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)) {
            didSwipeRef.current = true;
            if (dx < 0) moveToIndex(activeIndex + 1);
            else moveToIndex(activeIndex - 1);
          }
        }}
      >
        {/* Elegant Thin Rail Across Top */}
        <div
          className="relative mx-auto max-w-[1280px] h-[372px] sm:h-[420px] lg:h-[475px] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            transform: detailsOpen
              ? viewportTier === 'desktop'
                ? 'translateX(-180px)'
                : viewportTier === 'tablet'
                ? 'translateX(-140px)'
                : 'translateX(0px)'
              : 'translateX(0px)',
          }}
        >
          {/* Horizontal Pewter Rail Bar */}
          <div className="pointer-events-none absolute top-[22px] inset-x-3 sm:inset-x-8 z-10 flex items-center">
            <span className="keep-round h-2 w-2 bg-[#9CA3AF] shrink-0" />
            <div className="h-[1.5px] flex-1 bg-gradient-to-r from-[#D1D5DB] via-[#9CA3AF] to-[#D1D5DB] shadow-[0_1px_3px_rgba(31,41,55,0.1)]" />
            <span className="keep-round h-2 w-2 bg-[#9CA3AF] shrink-0" />
          </div>

          {/* Subtle Gallery Spotlight Behind Center Dress */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-12 left-1/2 -translate-x-1/2 w-[320px] sm:w-[380px] lg:w-[440px] h-[300px] sm:h-[340px] lg:h-[390px]"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(229,231,235,0.45) 0%, rgba(243,244,246,0.2) 46%, rgba(250,250,248,0) 74%)',
            }}
          />

          {/* Left / Right Carousel Arrow Buttons */}
          <button
            type="button"
            aria-label="Previous dress"
            onClick={() => moveToIndex(activeIndex - 1)}
            className="keep-round absolute left-1 sm:left-3 top-[205px] sm:top-[225px] z-40 flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center border border-[#E8E8E8] bg-white/95 text-[#1F2937] hover:border-[#1F2937] hover:bg-[#F7F7F8] shadow-xs transition-colors cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Next dress"
            onClick={() => moveToIndex(activeIndex + 1)}
            className="keep-round absolute right-1 sm:right-3 top-[205px] sm:top-[225px] z-40 flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center border border-[#E8E8E8] bg-white/95 text-[#1F2937] hover:border-[#1F2937] hover:bg-[#F7F7F8] shadow-xs transition-colors cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          {/* Soft Floor Shadow Gradient at Bottom */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 w-[78%] max-w-[780px] h-10"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(31,41,55,0.12) 0%, rgba(31,41,55,0.04) 55%, rgba(250,250,248,0) 78%)',
            }}
          />

          {/* Single Horizontal Line of Hanging Dresses */}
          <div className="relative h-full w-full">
            {dresses.map((dress, idx) => {
              const offset = offsetsById[dress.id] ?? 0;
              const absOffset = Math.abs(offset);
              const isCenter = offset === 0;
              const isWrapped = wrappedIds.has(dress.id);

              // Performance: only render full media for nearest items (+1 edge buffer for slide animation)
              const shouldRenderMedia = absOffset <= visibleRadius + 1;
              const isWithinViewport = absOffset <= visibleRadius;

              const scale = absOffset === 0 ? 1 : absOffset === 1 ? 0.8 : absOffset === 2 ? 0.64 : 0.5;
              const opacity = !isWithinViewport
                ? 0
                : absOffset === 0
                ? 1
                : absOffset === 1
                ? 0.86
                : absOffset === 2
                ? 0.56
                : 0.34;
              const blurPx = absOffset <= 1 ? 0 : absOffset === 2 ? 0.7 : 1.5;
              const zIndex = isCenter && buyAnimPhase !== 'idle' ? 45 : 30 - absOffset * 7;

              // Center dress buy animation transform (transform & opacity only)
              let centerBuyTransform = '';
              let centerBuyOpacity = opacity;
              if (isCenter) {
                if (buyAnimPhase === 'folding') {
                  centerBuyTransform = 'translate3d(0, 44px, 0) scaleX(0.68) scaleY(0.28)';
                  centerBuyOpacity = 0.94;
                } else if (buyAnimPhase === 'dropping' || buyAnimPhase === 'bagged') {
                  const dropY = viewportTier === 'mobile' ? 355 : viewportTier === 'tablet' ? 395 : 435;
                  centerBuyTransform = `translate3d(0, ${dropY}px, 0) scale(0.14)`;
                  centerBuyOpacity = 0;
                }
              }

              const slotTranslateX = offset * stepX;

              return (
                <div
                  key={dress.id}
                  style={{
                    left: '50%',
                    top: '22px',
                    width: `${cardWidth}px`,
                    zIndex,
                    opacity: centerBuyOpacity,
                    transform: `translate3d(calc(-50% + ${slotTranslateX}px), 0, 0) scale(${scale}) ${centerBuyTransform}`,
                    transformOrigin: 'top center',
                    filter: blurPx > 0 ? `blur(${blurPx}px)` : undefined,
                    transition: isWrapped
                      ? 'none'
                      : buyAnimPhase !== 'idle' && isCenter
                      ? 'transform 460ms cubic-bezier(0.22, 1, 0.36, 1), opacity 420ms ease'
                      : 'transform 620ms cubic-bezier(0.22, 1, 0.36, 1), opacity 520ms ease, filter 520ms ease',
                    pointerEvents: isWithinViewport ? 'auto' : 'none',
                  }}
                  className="absolute"
                >
                  {/* Hanger Connector Hook Meeting the Rail */}
                  <div className="mx-auto flex flex-col items-center pointer-events-none">
                    <span className="keep-round h-2 w-2 border border-[#9CA3AF] bg-[#FAFAF8] -mt-[3px]" />
                    <span className="h-3.5 w-[1.5px] bg-[#9CA3AF]" />
                  </div>

                  {/* Gentle 2–3 deg Sway Wrapper (paused on active dress when flipped or buying) */}
                  <div
                    className={
                      !(isCenter && (isFlipped || buyAnimPhase !== 'idle')) && !prefersReducedMotion
                        ? 'showcase-sway'
                        : ''
                    }
                    style={{
                      animationDelay: `${idx * -0.7}s`,
                      transformOrigin: 'top center',
                    }}
                  >
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => (isCenter ? handleCenterTap() : handleSideTap(idx))}
                        aria-label={
                          isCenter
                            ? `${dress.name} — tap to flip front and back, double tap for details`
                            : `Center ${dress.name}`
                        }
                        className="showcase-3d-stage relative block w-full bg-transparent border-0 p-0 text-left focus-visible:outline-2 focus-visible:outline-[#1F2937] cursor-pointer"
                        style={{ height: `${cardHeight}px` }}
                      >
                        <div
                          className="relative h-full w-full showcase-3d-card"
                          style={{
                            transform:
                              isCenter && isFlipped && !prefersReducedMotion
                                ? 'translateY(-8px) scale(1.03) rotateY(180deg)'
                                : isCenter
                                ? 'translateY(0) scale(1) rotateY(0deg)'
                                : 'none',
                          }}
                        >
                          {/* FRONT FACE */}
                          <div
                            className="showcase-face showcase-face-front absolute inset-0 flex items-center justify-center"
                            style={{
                              opacity: prefersReducedMotion && isCenter && isFlipped ? 0 : 1,
                              filter: isCenter
                                ? 'drop-shadow(0 18px 24px rgba(24, 20, 16, 0.14))'
                                : undefined,
                            }}
                          >
                            {shouldRenderMedia && (
                              <ShowcaseGarmentMedia
                                src={dress.frontImage}
                                alt={`${dress.name} front view`}
                                eager={absOffset <= 1}
                              />
                            )}
                          </div>

                          {/* BACK FACE (rendered for center & immediate neighbors) */}
                          <div
                            className="showcase-face showcase-face-back absolute inset-0 flex items-center justify-center"
                            style={{
                              opacity: prefersReducedMotion ? (isCenter && isFlipped ? 1 : 0) : 1,
                              filter: isCenter
                                ? 'drop-shadow(0 28px 34px rgba(24, 20, 16, 0.22))'
                                : undefined,
                            }}
                          >
                            {absOffset <= 1 && (
                              <ShowcaseGarmentMedia
                                src={dress.backImage}
                                alt={`${dress.name} back view`}
                                eager={isCenter}
                              />
                            )}
                          </div>
                        </div>
                      </button>

                      {/* Visible "i" Info Button on Center Dress (alternative to double tap) */}
                      {isCenter && buyAnimPhase === 'idle' && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setHasInteracted(true);
                              setDetailsOpen(true);
                            }}
                            aria-label="Open dress details"
                            title="Dress details"
                            className="keep-round absolute top-2 right-2 z-40 flex h-10 w-10 items-center justify-center border border-[#E8E8E8] bg-white/95 text-[#1F2937] hover:border-[#1F2937] hover:bg-[#F7F7F8] shadow-xs transition-colors cursor-pointer"
                          >
                            <Info className="h-4 w-4" />
                          </button>

                          {/* Subtle side indicator badge when flipped */}
                          {isFlipped && (
                            <span className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 rounded-md border border-[#E8E8E8] bg-white/95 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.12em] text-[#1F2937] shadow-xs">
                              <RotateCw className="h-3 w-3 text-[#1F2937]" />
                              Back View
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Center Dress Caption + Interactive Hint + Bottom Shopping Bag Target */}
        <div className="mt-2 flex flex-col items-center text-center space-y-3">
          {activeDress && (
            <div className="space-y-1 max-w-md px-4">
              <p className="text-[11px] uppercase tracking-[0.18em] text-[#6B7280]">
                {activeDress.fabric}
              </p>
              <h3 className="text-xl sm:text-2xl font-semibold text-[#1F2937] [text-wrap:balance]">
                {activeDress.name}
              </h3>
              <div className="flex items-center justify-center gap-2.5 text-sm tabular-nums">
                <span className="font-semibold text-[#1F2937]">
                  {formatMoney(effectivePrice, currency)}
                </span>
                {activeDress.salePrice != null && activeDress.salePrice < activeDress.price && (
                  <span className="text-xs text-[#6B7280] line-through">
                    {formatMoney(activeDress.price, currency)}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Small hint text under carousel — fades away after first interaction */}
          <p
            aria-hidden={hasInteracted}
            className={`text-xs tracking-[0.06em] text-[#6B7280] transition-opacity duration-500 ${
              hasInteracted ? 'opacity-0 pointer-events-none select-none' : 'opacity-100'
            }`}
          >
            Tap to flip, double tap for details
          </p>

          {/* Elegant Shopping Bag Target at Bottom */}
          <div className="pt-2 flex flex-col items-center gap-2.5">
            <div
              className={`relative flex h-12 w-12 items-center justify-center rounded-xl border transition-colors duration-300 ${
                buyAnimPhase === 'bagged'
                  ? 'showcase-bag-bounce border-[#1F2937] bg-[#1F2937] text-white'
                  : buyAnimPhase === 'folding' || buyAnimPhase === 'dropping'
                  ? 'border-[#1F2937] bg-[#F7F7F8] text-[#1F2937]'
                  : 'border-[#E8E8E8] bg-white text-[#1F2937] shadow-xs'
              }`}
              aria-label="Boutique shopping bag"
            >
              <ShoppingBag className="h-5 w-5" strokeWidth={1.5} />
              {buyAnimPhase === 'bagged' && (
                <span
                  aria-label="Added to bag"
                  className="keep-round absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center bg-[#15803D] text-white shadow-sm"
                >
                  <Check className="h-3 w-3" strokeWidth={2.5} />
                </span>
              )}
            </div>

            {buyAnimPhase === 'bagged' && bagConfirmText && (
              <div className="rounded-xl border border-[#E8E8E8] bg-white px-4 py-2.5 text-xs text-[#1F2937] shadow-xs space-y-2 max-w-sm">
                <p className="font-medium flex items-center justify-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-[#15803D] shrink-0" />
                  <span>{bagConfirmText}</span>
                </p>
                {pendingWaUrl && (
                  <a
                    href={pendingWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#15803D] hover:underline"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>Continue on WhatsApp →</span>
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Details Panel: Right Side Drawer on Desktop / Tablet, Bottom Sheet on Mobile */}
      {detailsOpen && activeDress && (
        <div className="fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end" role="dialog" aria-modal="true" aria-label={`${activeDress.name} details`}>
          {/* Soft backdrop — click outside to close */}
          <div
            className="fixed inset-0 bg-black/30 backdrop-blur-[1px] transition-opacity"
            onClick={() => setDetailsOpen(false)}
          />

          {/* Panel / Bottom Sheet */}
          <div
            className="relative z-10 w-full md:max-w-md bg-white text-[#1F2937] border-t md:border-t-0 md:border-l border-[#E8E8E8] shadow-2xl flex flex-col max-h-[85dvh] md:max-h-full overflow-y-auto"
            onTouchStart={(e) => {
              if (viewportTier === 'mobile') {
                sheetTouchStartYRef.current = e.touches[0]?.clientY ?? null;
              }
            }}
            onTouchEnd={(e) => {
              if (viewportTier !== 'mobile' || sheetTouchStartYRef.current === null) return;
              const endY = e.changedTouches[0]?.clientY ?? sheetTouchStartYRef.current;
              const dy = endY - sheetTouchStartYRef.current;
              sheetTouchStartYRef.current = null;
              if (dy > 60) {
                setDetailsOpen(false);
              }
            }}
          >
            {/* Mobile Drag Handle */}
            <div className="md:hidden flex justify-center pt-3 pb-1">
              <span className="h-1 w-10 rounded-full bg-[#D1D5DB]" aria-hidden="true" />
            </div>

            <div className="flex items-start justify-between gap-4 border-b border-[#E8E8E8] px-6 py-5">
              <div>
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#6B7280]">Atelier Piece Details</p>
                <h3 className="text-2xl font-semibold text-[#1F2937] mt-1 leading-snug">
                  {activeDress.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailsOpen(false)}
                aria-label="Close details panel"
                className="keep-round flex h-10 w-10 shrink-0 items-center justify-center border border-[#E8E8E8] text-[#1F2937] hover:border-[#1F2937] hover:bg-[#F7F7F8] transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 p-6 space-y-6">
              {/* Price & Sale Price */}
              <div className="flex items-baseline gap-3 tabular-nums">
                <span className="text-2xl font-semibold text-[#1F2937]">
                  {formatMoney(effectivePrice, currency)}
                </span>
                {activeDress.salePrice != null && activeDress.salePrice < activeDress.price && (
                  <>
                    <span className="text-sm text-[#6B7280] line-through">
                      {formatMoney(activeDress.price, currency)}
                    </span>
                    <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#15803D]">
                      Save {Math.round(((activeDress.price - activeDress.salePrice) / activeDress.price) * 100)}%
                    </span>
                  </>
                )}
              </div>

              {/* Fabric Metadata */}
              <div className="border-y border-[#E8E8E8] py-3.5 flex items-center justify-between text-xs">
                <span className="uppercase tracking-[0.14em] text-[#6B7280]">Fabric</span>
                <span className="font-medium text-[#1F2937]">{activeDress.fabric}</span>
              </div>

              {/* Selectable Sizes */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="uppercase tracking-[0.14em] text-[#6B7280]">
                    Select Size {selectedSize ? `· ${selectedSize}` : ''}
                  </span>
                  {sizePrompt && (
                    <span className="text-[#DC2626] font-medium">Please select a size</span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {activeDress.sizes.map((size) => {
                    const active = selectedSize === size;
                    return (
                      <button
                        key={size}
                        type="button"
                        onClick={() => {
                          setSelectedSize(size);
                          setSizePrompt(false);
                        }}
                        className={`min-w-[48px] min-h-[42px] rounded-lg px-4 py-2 text-xs font-semibold uppercase tracking-wider border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'border-[#1F2937] bg-[#1F2937] text-white'
                            : sizePrompt
                            ? 'border-[#DC2626] bg-white text-[#1F2937]'
                            : 'border-[#E8E8E8] bg-white text-[#1F2937] hover:border-[#1F2937]'
                        }`}
                      >
                        {size}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Short Description */}
              <p className="text-sm leading-relaxed text-[#4B5563]">
                {activeDress.description}
              </p>

              {/* Actions: Buy Now + Order on WhatsApp */}
              <div className="pt-2 space-y-3">
                <button
                  type="button"
                  onClick={handleBuyNow}
                  className="w-full min-h-[48px] rounded-lg border border-[#1F2937] bg-[#1F2937] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.16em] text-white hover:bg-[#374151] hover:border-[#374151] transition-colors cursor-pointer"
                >
                  Buy Now
                </button>

                <button
                  type="button"
                  onClick={handleDirectWhatsApp}
                  className="w-full min-h-[48px] rounded-lg inline-flex items-center justify-center gap-2 border border-[#E8E8E8] bg-white px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#1F2937] hover:bg-[#F7F7F8] hover:border-[#D1D5DB] transition-colors cursor-pointer"
                >
                  <MessageCircle className="h-4 w-4 text-[#15803D]" />
                  <span>Order on WhatsApp</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
