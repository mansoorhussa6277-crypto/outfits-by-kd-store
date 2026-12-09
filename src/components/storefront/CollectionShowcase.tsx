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
import type { ShowcaseDress } from '../../types/store';

type BuyAnimPhase = 'idle' | 'playing' | 'packed';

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
  champagne: {
    base: '#DFC9AA',
    shade: '#C1A783',
    highlight: '#EFE1CC',
    trim: '#A68860',
    seam: '#B59B78',
    collar: '#D4BC99',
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
        className="h-full w-full"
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

function buildGarmentSvgMarkup(token: string, includeHanger = true): string {
  const parts = token.replace('svg:garment:', '').split('-');
  const paletteKey = parts[0] || 'charcoal';
  const side = parts[1] === 'back' ? 'back' : 'front';
  const pal = SVG_GARMENT_PALETTES[paletteKey] || SVG_GARMENT_PALETTES.charcoal;
  const uid = `g-${paletteKey}-${side}-${includeHanger ? 'h' : 'nh'}`;

  const hangerMarkup = includeHanger
    ? `<path d="M180 28 C180 18 193 16 193 26 C193 33 181 36 180 43" stroke="#9CA3AF" stroke-width="2.4" stroke-linecap="round"/>
       <path d="M180 43 L130 69 C126 71 128 76 133 76 L227 76 C232 76 234 71 230 69 Z" stroke="#9CA3AF" stroke-width="2.3" stroke-linejoin="round"/>`
    : '';

  const sideMarkup =
    side === 'front'
      ? `<path d="M150 66 C163 76 197 76 210 66 L207 55 C195 62 165 62 153 55 Z" fill="${pal.collar}" stroke="${pal.trim}" stroke-width="1.2"/>
         <path d="M174 74 V196 L180 206 L186 196 V74" fill="${pal.shade}" stroke="${pal.trim}" stroke-width="1"/>
         <circle cx="180" cy="96" r="2.2" fill="${pal.trim}"/>
         <circle cx="180" cy="122" r="2.2" fill="${pal.trim}"/>
         <circle cx="180" cy="148" r="2.2" fill="${pal.trim}"/>
         <circle cx="180" cy="174" r="2.2" fill="${pal.trim}"/>
         <path d="M119 370 V433" stroke="${pal.trim}" stroke-width="1.2" stroke-opacity="0.6"/>
         <path d="M241 370 V433" stroke="${pal.trim}" stroke-width="1.2" stroke-opacity="0.6"/>
         <path d="M122 426 Q180 431 238 426" stroke="${pal.trim}" stroke-width="1" stroke-dasharray="3 3" stroke-opacity="0.7"/>`
      : `<path d="M152 67 Q180 76 208 67" stroke="${pal.trim}" stroke-width="1.6"/>
         <path d="M121 112 Q180 120 239 112" stroke="${pal.seam}" stroke-width="1.1"/>
         <path d="M180 74 V104" stroke="${pal.shade}" stroke-width="3.2" stroke-linecap="round"/>
         <circle cx="180" cy="74" r="2.4" fill="${pal.trim}"/>
         <path d="M180 116 V436" stroke="${pal.seam}" stroke-width="1" stroke-opacity="0.65"/>
         <path d="M148 92 Q154 180 144 350" stroke="${pal.seam}" stroke-width="0.9" stroke-opacity="0.45"/>
         <path d="M212 92 Q206 180 216 350" stroke="${pal.seam}" stroke-width="0.9" stroke-opacity="0.45"/>
         <path d="M122 426 Q180 431 238 426" stroke="${pal.trim}" stroke-width="1" stroke-dasharray="3 3" stroke-opacity="0.65"/>`;

  return `<svg viewBox="0 0 360 480" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="${uid}-fabric" x1="60" y1="60" x2="300" y2="440" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${pal.highlight}"/>
        <stop offset="52%" stop-color="${pal.base}"/>
        <stop offset="100%" stop-color="${pal.shade}"/>
      </linearGradient>
      <linearGradient id="${uid}-fold" x1="180" y1="100" x2="180" y2="440" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#000000" stop-opacity="0.14"/>
        <stop offset="50%" stop-color="#FFFFFF" stop-opacity="0.06"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0.18"/>
      </linearGradient>
    </defs>
    ${hangerMarkup}
    <path d="M116 84 L82 238 L108 244 L126 146 Z" fill="url(#${uid}-fabric)" stroke="${pal.seam}" stroke-width="1"/>
    <path d="M244 84 L278 238 L252 244 L234 146 Z" fill="url(#${uid}-fabric)" stroke="${pal.seam}" stroke-width="1"/>
    <path d="M84 228 L110 234" stroke="${pal.trim}" stroke-width="2"/>
    <path d="M276 228 L250 234" stroke="${pal.trim}" stroke-width="2"/>
    <path d="M150 67 C163 77 197 77 210 67 L244 84 L236 168 L244 434 C205 440 155 440 116 434 L124 168 L116 84 Z" fill="url(#${uid}-fabric)" stroke="${pal.seam}" stroke-width="1.2"/>
    <path d="M150 67 C163 77 197 77 210 67 L244 84 L236 168 L244 434 C205 440 155 440 116 434 L124 168 L116 84 Z" fill="url(#${uid}-fold)"/>
    ${sideMarkup}
  </svg>`;
}

function getGarmentBandImageUrl(src: string): string {
  if (src.startsWith('svg:garment:')) {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(buildGarmentSvgMarkup(src, false))}`;
  }
  return src;
}

function EmptySteelHangerSvg() {
  return (
    <svg viewBox="0 0 360 480" className="h-full w-full pointer-events-none select-none" fill="none" xmlns="http://www.w3.org/2000/svg">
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
    </svg>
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
  const [liveDresses, setLiveDresses] = useState<ShowcaseDress[]>(() => dressesProp ?? []);
  const [showcaseLoading, setShowcaseLoading] = useState<boolean>(() => dressesProp === undefined);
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
  const [buyRunId, setBuyRunId] = useState(0);
  const [bagConfirmText, setBagConfirmText] = useState('');
  const [pendingWaUrl, setPendingWaUrl] = useState('');
  const [animDressUrl, setAnimDressUrl] = useState('');

  useEffect(() => {
    if (dressesProp !== undefined) {
      setShowcaseLoading(false);
      return;
    }
    let cancelled = false;
    setShowcaseLoading(true);
    fetch('/api/showcase')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data && Array.isArray(data.dresses)) {
          setLiveDresses(data.dresses);
          if (typeof data.defaultCenterIndex === 'number' && data.dresses.length > 0) {
            setActiveIndex((curr) =>
              hasInteracted
                ? Math.min(curr, data.dresses.length - 1)
                : Math.max(0, Math.min(data.defaultCenterIndex, data.dresses.length - 1))
            );
          }
        }
      })
      .catch(() => {
        // leave liveDresses as-is if request fails
      })
      .finally(() => {
        if (!cancelled) setShowcaseLoading(false);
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

  const [dressOnHanger, setDressOnHanger] = useState(true);
  const tapTimerRef = useRef<number | null>(null);
  const buyTimersRef = useRef<number[]>([]);
  const activeAnimationsRef = useRef<Animation[]>([]);
  const showcaseAreaRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const bagAnchorRef = useRef<HTMLDivElement | null>(null);
  const bagShadowRef = useRef<HTMLDivElement | null>(null);
  const dressShadowRef = useRef<HTMLDivElement | null>(null);
  const boxBackRef = useRef<HTMLDivElement | null>(null);
  const boxFrontRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<SVGSVGElement | null>(null);
  const animDressRef = useRef<HTMLDivElement | null>(null);
  const topBandRef = useRef<HTMLDivElement | null>(null);
  const bottomBandRef = useRef<HTMLDivElement | null>(null);
  const topDarkRef = useRef<HTMLDivElement | null>(null);
  const bottomDarkRef = useRef<HTMLDivElement | null>(null);
  const backFlapRef = useRef<HTMLDivElement | null>(null);
  const frontFlapRef = useRef<HTMLDivElement | null>(null);
  const tapeRef = useRef<HTMLDivElement | null>(null);
  const packedBadgeRef = useRef<HTMLDivElement | null>(null);
  const buySnapshotRef = useRef<{
    waUrl: string;
    tier: 'mobile' | 'tablet' | 'desktop';
    cardWidth: number;
    cardHeight: number;
    boxWidth: number;
    boxHeight: number;
    reducedMotion: boolean;
  } | null>(null);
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

  const cancelActiveAnimations = useCallback(() => {
    activeAnimationsRef.current.forEach((anim) => {
      try {
        anim.cancel();
      } catch {
        // ignore already finished/cancelled animations
      }
    });
    activeAnimationsRef.current = [];
  }, []);

  const resetPackingAnimation = useCallback(() => {
    clearBuyTimers();
    cancelActiveAnimations();
    buySnapshotRef.current = null;
    setDressOnHanger(true);
    setBuyAnimPhase('idle');
    setBagConfirmText('');
    setPendingWaUrl('');
    setAnimDressUrl('');
  }, [clearBuyTimers, cancelActiveAnimations]);

  useEffect(() => {
    return () => {
      clearTapTimer();
      clearBuyTimers();
      cancelActiveAnimations();
    };
  }, [clearTapTimer, clearBuyTimers, cancelActiveAnimations]);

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

  const visibleRadius = viewportTier === 'mobile' ? 1 : viewportTier === 'tablet' ? 2 : 3;
  const stepX = viewportTier === 'mobile' ? 158 : viewportTier === 'tablet' ? 164 : 186;
  const cardWidth = viewportTier === 'mobile' ? 224 : viewportTier === 'tablet' ? 254 : 292;
  const cardHeight = Math.round(cardWidth * (4 / 3));
  const boxWidth = viewportTier === 'mobile' ? 130 : viewportTier === 'tablet' ? 152 : 170;
  const boxHeight = viewportTier === 'mobile' ? 92 : viewportTier === 'tablet' ? 104 : 116;
  const boxSideWidth = viewportTier === 'mobile' ? 16 : viewportTier === 'tablet' ? 19 : 22;
  const boxMouthHeight = viewportTier === 'mobile' ? 14 : 18;

  const handleBuyNow = () => {
    if (!activeDress || buyAnimPhase !== 'idle') return;
    if (!selectedSize) {
      setSizePrompt(true);
      return;
    }

    clearBuyTimers();
    cancelActiveAnimations();
    setSizePrompt(false);
    setHasInteracted(true);
    setDetailsOpen(false);
    setIsFlipped(false);
    setDressOnHanger(true);

    const waUrl = buildWhatsappUrl(activeDress, selectedSize);
    setPendingWaUrl(waUrl);
    setBagConfirmText(`${activeDress.name} (Size ${selectedSize}) packed`);
    setAnimDressUrl(getGarmentBandImageUrl(activeDress.frontImage));

    buySnapshotRef.current = {
      waUrl,
      tier: viewportTier,
      cardWidth,
      cardHeight,
      boxWidth,
      boxHeight,
      reducedMotion: prefersReducedMotion,
    };

    setBuyAnimPhase('playing');
    setBuyRunId((n) => n + 1);
  };

  useEffect(() => {
    if (buyRunId === 0 || !buySnapshotRef.current) return;
    const snap = buySnapshotRef.current;

    const areaEl = showcaseAreaRef.current;
    const bagAnchor = bagAnchorRef.current;
    const bagShadow = bagShadowRef.current;
    const dressShadow = dressShadowRef.current;
    const boxBack = boxBackRef.current;
    const boxFront = boxFrontRef.current;
    const handleEl = handleRef.current;
    const dressEl = animDressRef.current;
    const topBand = topBandRef.current;
    const bottomBand = bottomBandRef.current;
    const topDark = topDarkRef.current;
    const bottomDark = bottomDarkRef.current;
    const backFlap = backFlapRef.current;
    const frontFlap = frontFlapRef.current;
    const tape = tapeRef.current;
    const packedBadge = packedBadgeRef.current;

    if (
      !areaEl ||
      !bagAnchor ||
      !bagShadow ||
      !dressShadow ||
      !boxBack ||
      !boxFront ||
      !handleEl ||
      !dressEl ||
      !topBand ||
      !bottomBand ||
      !topDark ||
      !bottomDark ||
      !backFlap ||
      !frontFlap ||
      !tape ||
      !packedBadge
    ) {
      return;
    }

    const trackAnim = (anim: Animation) => {
      activeAnimationsRef.current.push(anim);
      return anim;
    };

    const rafId = window.requestAnimationFrame(() => {
      const areaRect = areaEl.getBoundingClientRect();
      const bagRect = bagAnchor.getBoundingClientRect();

      const bagLeft = bagRect.left - areaRect.left;
      const bagTop = bagRect.top - areaRect.top;
      const bagCenterX = bagLeft + snap.boxWidth / 2;

      const startDressLeft = areaRect.width / 2 - snap.cardWidth / 2;
      const startDressTop = 41;
      const startDressCenterX = areaRect.width / 2;
      const startDressCenterY = startDressTop + snap.cardHeight / 2;

      // Position bag sibling layers & ground shadows at resolved anchor coordinates
      const mouthH = snap.tier === 'mobile' ? 14 : 18;
      boxBack.style.left = `${bagLeft}px`;
      boxBack.style.top = `${bagTop - mouthH}px`;
      boxFront.style.left = `${bagLeft}px`;
      boxFront.style.top = `${bagTop}px`;

      bagShadow.style.left = `${bagLeft - 8}px`;
      bagShadow.style.top = `${bagTop + snap.boxHeight - 9}px`;
      bagShadow.style.width = `${snap.boxWidth + 28}px`;
      bagShadow.style.height = '18px';

      const stageH = snap.tier === 'mobile' ? 372 : snap.tier === 'tablet' ? 420 : 475;
      const dressShadowW = Math.round(snap.boxWidth * 0.92);
      const dressShadowBaseX = startDressCenterX - dressShadowW / 2;
      const dressShadowBaseY = stageH - 18;
      dressShadow.style.left = `${dressShadowBaseX}px`;
      dressShadow.style.top = `${dressShadowBaseY}px`;
      dressShadow.style.width = `${dressShadowW}px`;
      dressShadow.style.height = '16px';

      // Position dress container cleanly at its centered hanger slot
      dressEl.style.left = `${startDressLeft}px`;
      dressEl.style.top = `${startDressTop}px`;
      dressEl.style.visibility = 'visible';
      dressEl.style.opacity = '0';
      dressEl.style.transform = 'translate3d(0, 0px, 0) scale(1, 1) rotate(0deg)';
      topBand.style.transform = 'scaleY(1)';
      bottomBand.style.transform = 'scaleY(1)';
      topDark.style.opacity = '0';
      bottomDark.style.opacity = '0';

      // Position Packed badge cleanly above the bag
      packedBadge.style.left = `${Math.max(8, bagCenterX - 58)}px`;
      packedBadge.style.top = `${Math.max(8, bagTop - mouthH - 64)}px`;
      packedBadge.style.opacity = '0';
      packedBadge.style.transform = 'translate3d(0, 8px, 0) scale(0.85)';

      if (snap.reducedMotion) {
        setDressOnHanger(false);
        boxBack.style.opacity = '1';
        boxBack.style.transform = 'translate3d(0, 0px, 0)';
        boxFront.style.opacity = '1';
        boxFront.style.transform = 'translate3d(0, 0px, 0)';
        bagShadow.style.opacity = '0.85';
        dressShadow.style.opacity = '0';
        backFlap.style.transform = 'scaleY(1)';
        frontFlap.style.transform = 'scaleY(1)';
        tape.style.opacity = '1';

        dressEl.style.opacity = '1';
        trackAnim(
          dressEl.animate([{ opacity: 1 }, { opacity: 0 }], {
            duration: 320,
            easing: 'ease-out',
            fill: 'forwards',
          })
        );

        const tHide = window.setTimeout(() => {
          dressEl.style.visibility = 'hidden';
          dressEl.style.opacity = '0';
          setBuyAnimPhase('packed');
          trackAnim(
            packedBadge.animate(
              [
                { opacity: 0, transform: 'translate3d(0, 6px, 0) scale(0.95)' },
                { opacity: 1, transform: 'translate3d(0, 0px, 0) scale(1)' },
              ],
              { duration: 240, easing: 'ease-out', fill: 'forwards' }
            )
          );
        }, 340);

        const tWa = window.setTimeout(() => {
          openWhatsappTab(snap.waUrl);
        }, 900);

        const tReset = window.setTimeout(() => {
          resetPackingAnimation();
        }, 3400);

        buyTimersRef.current = [tHide, tWa, tReset];
        return;
      }

      // Compute flight arc & drop coordinates from live DOM geometry
      const flightScale = snap.tier === 'mobile' ? 0.52 : 0.54;
      const foldedHalfH = ((snap.cardHeight / 3) * flightScale) / 2;

      const targetBagX = bagCenterX - startDressCenterX;
      // Hover directly above the bag opening (keep folded dress cleanly clear above top rim)
      const hoverCenterY = bagTop - mouthH - foldedHalfH - (snap.tier === 'mobile' ? 14 : 18);
      const hoverTranslateY = hoverCenterY - startDressCenterY;
      // Resting center deep inside the solid opaque front face
      const dropCenterY = bagTop + snap.boxHeight * 0.57;
      const dropTranslateY = dropCenterY - startDressCenterY;

      // Peak of arc rises higher than both hanger & hover height while swinging left
      const arcPeakY = Math.min(-34, hoverTranslateY * 0.42 - 34);
      const arcPeakX = targetBagX * 0.48;

      const shadowTargetX = bagCenterX - startDressCenterX;
      const shadowBagY = bagTop + snap.boxHeight - 10 - dressShadowBaseY;

      // Initial states
      boxBack.style.opacity = '0';
      boxBack.style.transform = 'translate3d(-44px, 0px, 0)';
      boxFront.style.opacity = '0';
      boxFront.style.transform = 'translate3d(-44px, 0px, 0)';
      bagShadow.style.opacity = '0';
      dressShadow.style.opacity = '0';
      backFlap.style.transform = 'scaleY(0)';
      frontFlap.style.transform = 'scaleY(0)';
      tape.style.opacity = '0';
      handleEl.style.transform = 'rotate(0deg)';

      // 1. BAG ENTRANCE (0 to 0.70s): smooth left glide + tiny soft settle + ground shadow fade-in
      const bagEntranceKeyframes: Keyframe[] = [
        { offset: 0, opacity: 0, transform: 'translate3d(-44px, 0px, 0)', easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        { offset: 0.78, opacity: 1, transform: 'translate3d(5px, 0px, 0)', easing: 'ease-out' },
        { offset: 1, opacity: 1, transform: 'translate3d(0px, 0px, 0)' },
      ];
      trackAnim(boxBack.animate(bagEntranceKeyframes, { duration: 700, fill: 'forwards' }));
      trackAnim(boxFront.animate(bagEntranceKeyframes, { duration: 700, fill: 'forwards' }));
      trackAnim(
        bagShadow.animate(
          [
            { offset: 0, opacity: 0, transform: 'translate3d(-24px, 0, 0) scale(0.92)', easing: 'ease-out' },
            { offset: 1, opacity: 0.85, transform: 'translate3d(0px, 0, 0) scale(1)' },
          ],
          { duration: 700, fill: 'forwards' }
        )
      );

      // Hand off from static hanging front dress to animated sibling at 0.30s with zero flicker
      const tLeaveHanger = window.setTimeout(() => {
        setDressOnHanger(false);
        dressEl.style.opacity = '1';
      }, 300);

      // 2. HANGER JUMP & ARC TO ABOVE BAG (0.30s to 1.50s)
      trackAnim(
        dressEl.animate(
          [
            { offset: 0, transform: 'translate3d(0px, 0px, 0) scale(1, 1) rotate(0deg)', easing: 'ease-in-out' },
            { offset: 0.16, transform: 'translate3d(0px, 11px, 0) scale(0.97, 0.94) rotate(0deg)', easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
            {
              offset: 0.32,
              transform: `translate3d(${Math.round(arcPeakX * 0.32)}px, ${Math.round(arcPeakY * 0.65)}px, 0) scale(0.84, 0.87) rotate(-6deg)`,
              easing: 'ease-out',
            },
            {
              offset: 0.58,
              transform: `translate3d(${Math.round(arcPeakX)}px, ${Math.round(arcPeakY)}px, 0) scale(0.71, 0.68) rotate(-8deg)`,
              easing: 'ease-in-out',
            },
            {
              offset: 0.85,
              transform: `translate3d(${Math.round(targetBagX * 0.88)}px, ${Math.round(hoverTranslateY * 0.84)}px, 0) scale(0.58, 0.59) rotate(4deg)`,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            },
            {
              offset: 1,
              transform: `translate3d(${Math.round(targetBagX)}px, ${Math.round(hoverTranslateY)}px, 0) scale(${flightScale}, ${flightScale}) rotate(0deg)`,
            },
          ],
          { delay: 300, duration: 1200, fill: 'forwards' }
        )
      );

      // Dynamic ground shadow following dress height & horizontal arc (0.30s to 2.60s)
      trackAnim(
        dressShadow.animate(
          [
            {
              offset: 0,
              opacity: 0.24,
              transform: 'translate3d(0px, 0px, 0) scale(0.95)',
              boxShadow: '0 0 10px 2px rgba(31, 41, 55, 0.18)',
              easing: 'ease-out',
            },
            {
              offset: 0.32,
              opacity: 0.12,
              transform: `translate3d(${Math.round(shadowTargetX * 0.48)}px, ${Math.round(shadowBagY * 0.45)}px, 0) scale(0.52)`,
              boxShadow: '0 0 22px 6px rgba(31, 41, 55, 0.08)',
              easing: 'ease-in-out',
            },
            {
              offset: 0.52,
              opacity: 0.22,
              transform: `translate3d(${Math.round(shadowTargetX)}px, ${Math.round(shadowBagY)}px, 0) scale(0.72)`,
              boxShadow: '0 0 14px 3px rgba(31, 41, 55, 0.14)',
              easing: 'ease-in-out',
            },
            {
              offset: 1,
              opacity: 0.22,
              transform: `translate3d(${Math.round(shadowTargetX)}px, ${Math.round(shadowBagY)}px, 0) scale(0.72)`,
              boxShadow: '0 0 14px 3px rgba(31, 41, 55, 0.14)',
            },
          ],
          { delay: 300, duration: 2300, fill: 'forwards' }
        )
      );

      // 3. FOLD ABOVE THE BAG (1.50s to 2.60s): hover gently & fold in 2D (scaleY only)
      trackAnim(
        dressEl.animate(
          [
            {
              offset: 0,
              transform: `translate3d(${Math.round(targetBagX)}px, ${Math.round(hoverTranslateY)}px, 0) scale(${flightScale}, ${flightScale})`,
              easing: 'ease-in-out',
            },
            {
              offset: 0.5,
              transform: `translate3d(${Math.round(targetBagX)}px, ${Math.round(hoverTranslateY - 5)}px, 0) scale(${(flightScale - 0.015).toFixed(3)}, ${(flightScale - 0.015).toFixed(3)})`,
              easing: 'ease-in-out',
            },
            {
              offset: 1,
              transform: `translate3d(${Math.round(targetBagX)}px, ${Math.round(hoverTranslateY)}px, 0) scale(${(flightScale - 0.02).toFixed(3)}, ${(flightScale - 0.02).toFixed(3)})`,
            },
          ],
          { delay: 1500, duration: 1100, fill: 'forwards' }
        )
      );

      // Bottom band folds UP (1.52s to 2.04s)
      trackAnim(
        bottomBand.animate(
          [
            { offset: 0, transform: 'scaleY(1)', easing: 'ease-in' },
            { offset: 0.5, transform: 'scaleY(0)', easing: 'ease-out' },
            { offset: 1, transform: 'scaleY(-1)' },
          ],
          { delay: 1520, duration: 520, fill: 'forwards' }
        )
      );
      trackAnim(
        bottomDark.animate(
          [
            { offset: 0, opacity: 0, easing: 'ease-in' },
            { offset: 0.5, opacity: 0.14, easing: 'ease-out' },
            { offset: 1, opacity: 0.24 },
          ],
          { delay: 1520, duration: 520, fill: 'forwards' }
        )
      );

      // Top band folds DOWN (2.02s to 2.56s)
      trackAnim(
        topBand.animate(
          [
            { offset: 0, transform: 'scaleY(1)', easing: 'ease-in' },
            { offset: 0.5, transform: 'scaleY(0)', easing: 'ease-out' },
            { offset: 1, transform: 'scaleY(-1)' },
          ],
          { delay: 2020, duration: 540, fill: 'forwards' }
        )
      );
      trackAnim(
        topDark.animate(
          [
            { offset: 0, opacity: 0, easing: 'ease-in' },
            { offset: 0.5, opacity: 0.14, easing: 'ease-out' },
            { offset: 1, opacity: 0.24 },
          ],
          { delay: 2020, duration: 540, fill: 'forwards' }
        )
      );

      // 4. BALL DROP INTO THE BAG (2.60s to 3.90s): accelerating fall, squash impact, one bounce, settle
      const dropScale = Number((flightScale - 0.02).toFixed(3));
      trackAnim(
        dressEl.animate(
          [
            {
              offset: 0,
              transform: `translate3d(${Math.round(targetBagX)}px, ${Math.round(hoverTranslateY)}px, 0) scale(${dropScale}, ${dropScale})`,
              easing: 'ease-in',
            },
            {
              offset: 0.42,
              transform: `translate3d(${Math.round(targetBagX)}px, ${Math.round(dropTranslateY + 6)}px, 0) scale(${(dropScale + 0.05).toFixed(3)}, ${(dropScale - 0.1).toFixed(3)})`,
              easing: 'ease-out',
            },
            {
              offset: 0.65,
              transform: `translate3d(${Math.round(targetBagX)}px, ${Math.round(dropTranslateY - 14)}px, 0) scale(${(dropScale - 0.02).toFixed(3)}, ${(dropScale + 0.02).toFixed(3)})`,
              easing: 'ease-in',
            },
            {
              offset: 0.86,
              transform: `translate3d(${Math.round(targetBagX)}px, ${Math.round(dropTranslateY + 2)}px, 0) scale(${(dropScale + 0.02).toFixed(3)}, ${(dropScale - 0.03).toFixed(3)})`,
              easing: 'ease-out',
            },
            {
              offset: 1,
              transform: `translate3d(${Math.round(targetBagX)}px, ${Math.round(dropTranslateY)}px, 0) scale(${dropScale}, ${dropScale})`,
            },
          ],
          { delay: 2600, duration: 1300, fill: 'forwards' }
        )
      );

      // Dress shadow grows/darkens/sharpens on fall & settles inside bag (2.60s to 3.90s)
      trackAnim(
        dressShadow.animate(
          [
            {
              offset: 0,
              opacity: 0.22,
              transform: `translate3d(${Math.round(shadowTargetX)}px, ${Math.round(shadowBagY)}px, 0) scale(0.72)`,
              boxShadow: '0 0 14px 3px rgba(31, 41, 55, 0.14)',
              easing: 'ease-in',
            },
            {
              offset: 0.42,
              opacity: 0.36,
              transform: `translate3d(${Math.round(shadowTargetX)}px, ${Math.round(shadowBagY)}px, 0) scale(1)`,
              boxShadow: '0 0 6px 1px rgba(31, 41, 55, 0.28)',
              easing: 'ease-out',
            },
            {
              offset: 1,
              opacity: 0,
              transform: `translate3d(${Math.round(shadowTargetX)}px, ${Math.round(shadowBagY)}px, 0) scale(0.96)`,
              boxShadow: '0 0 8px 1px rgba(31, 41, 55, 0.12)',
            },
          ],
          { delay: 2600, duration: 1300, fill: 'forwards' }
        )
      );

      // Bag impact compression (scaleY 0.97) + rope handle sway at impact (~3.15s)
      const impactKeyframes: Keyframe[] = [
        { offset: 0, opacity: 1, transform: 'translate3d(0, 0px, 0) scale(1, 1)', easing: 'ease-out' },
        { offset: 0.3, opacity: 1, transform: 'translate3d(0, 2px, 0) scale(1.015, 0.97)', easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        { offset: 1, opacity: 1, transform: 'translate3d(0, 0px, 0) scale(1, 1)' },
      ];
      trackAnim(boxBack.animate(impactKeyframes, { delay: 3140, duration: 360, fill: 'forwards' }));
      trackAnim(boxFront.animate(impactKeyframes, { delay: 3140, duration: 360, fill: 'forwards' }));
      trackAnim(
        handleEl.animate(
          [
            { offset: 0, transform: 'rotate(0deg)', easing: 'ease-out' },
            { offset: 0.25, transform: 'rotate(-6deg)', easing: 'ease-in-out' },
            { offset: 0.55, transform: 'rotate(4.5deg)', easing: 'ease-in-out' },
            { offset: 0.8, transform: 'rotate(-2deg)', easing: 'ease-in-out' },
            { offset: 1, transform: 'rotate(0deg)' },
          ],
          { delay: 3140, duration: 640, fill: 'forwards' }
        )
      );

      // 5. COMPLETELY HIDDEN INSIDE at 3.90s
      const tHideDress = window.setTimeout(() => {
        dressEl.style.opacity = '0';
        dressEl.style.visibility = 'hidden';
      }, 3900);

      // 6. PACK AND FINISH (3.90s to 5.00s): top flaps close, tape fades in, tiny hop, "Packed" + WhatsApp
      trackAnim(
        backFlap.animate(
          [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }],
          { delay: 3900, duration: 400, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
        )
      );
      trackAnim(
        frontFlap.animate(
          [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }],
          { delay: 3900, duration: 400, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
        )
      );
      trackAnim(
        tape.animate(
          [{ opacity: 0 }, { opacity: 1 }],
          { delay: 4260, duration: 240, easing: 'ease-out', fill: 'forwards' }
        )
      );

      const hopKeyframes: Keyframe[] = [
        { offset: 0, opacity: 1, transform: 'translate3d(0, 0px, 0) scale(1, 1)', easing: 'ease-out' },
        { offset: 0.45, opacity: 1, transform: 'translate3d(0, -8px, 0) scale(0.99, 1.01)', easing: 'ease-in' },
        { offset: 1, opacity: 1, transform: 'translate3d(0, 0px, 0) scale(1, 1)' },
      ];
      trackAnim(boxBack.animate(hopKeyframes, { delay: 4460, duration: 380, fill: 'forwards' }));
      trackAnim(boxFront.animate(hopKeyframes, { delay: 4460, duration: 380, fill: 'forwards' }));
      trackAnim(
        bagShadow.animate(
          [
            { offset: 0, opacity: 0.85, transform: 'translate3d(0, 0, 0) scale(1)', easing: 'ease-out' },
            { offset: 0.45, opacity: 0.55, transform: 'translate3d(0, 0, 0) scale(0.88)', easing: 'ease-in' },
            { offset: 1, opacity: 0.85, transform: 'translate3d(0, 0, 0) scale(1)' },
          ],
          { delay: 4460, duration: 380, fill: 'forwards' }
        )
      );

      const tPacked = window.setTimeout(() => {
        setBuyAnimPhase('packed');
        trackAnim(
          packedBadge.animate(
            [
              { offset: 0, opacity: 0, transform: 'translate3d(0, 10px, 0) scale(0.75)', easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
              { offset: 0.65, opacity: 1, transform: 'translate3d(0, -2px, 0) scale(1.04)', easing: 'ease-out' },
              { offset: 1, opacity: 1, transform: 'translate3d(0, 0px, 0) scale(1)' },
            ],
            { duration: 340, fill: 'forwards' }
          )
        );
      }, 4840);

      const tWhatsapp = window.setTimeout(() => {
        openWhatsappTab(snap.waUrl);
      }, 5150);

      const tReset = window.setTimeout(() => {
        resetPackingAnimation();
      }, 8200);

      buyTimersRef.current = [tLeaveHanger, tHideDress, tPacked, tWhatsapp, tReset];
    });

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [buyRunId, resetPackingAnimation]);

  const handleDirectWhatsApp = () => {
    if (!activeDress) return;
    const sizeLabel = selectedSize || activeDress.sizes[0] || 'Standard';
    const waUrl = buildWhatsappUrl(activeDress, sizeLabel);
    openWhatsappTab(waUrl);
  };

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
        ref={showcaseAreaRef}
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
          ref={stageRef}
          className={`relative mx-auto max-w-[1280px] h-[372px] sm:h-[420px] lg:h-[475px] transition-transform ease-[cubic-bezier(0.22,1,0.36,1)] ${
            buyAnimPhase !== 'idle' ? 'duration-300' : 'duration-500'
          }`}
          style={{
            transform: detailsOpen
              ? viewportTier === 'desktop'
                ? 'translateX(-180px)'
                : viewportTier === 'tablet'
                ? 'translateX(-140px)'
                : undefined
              : undefined,
          }}
        >
          {/* Horizontal Pewter Rail Bar */}
          <div className="pointer-events-none absolute top-[22px] inset-x-3 sm:inset-x-8 z-10 flex items-center">
            <span className="keep-round h-2 w-2 bg-[#9CA3AF] shrink-0" />
            <div className="h-[1.5px] flex-1 bg-gradient-to-r from-[#D1D5DB] via-[#9CA3AF] to-[#D1D5DB] shadow-[0_1px_3px_rgba(31,41,55,0.1)]" />
            <span className="keep-round h-2 w-2 bg-[#9CA3AF] shrink-0" />
          </div>

          {total > 1 && (
            <>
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
            </>
          )}

          {total === 0 ? (
            <div className="flex h-full w-full items-center justify-center pt-12 text-center">
              <p className="text-xs uppercase tracking-[0.16em] text-[#6B7280]">
                {showcaseLoading ? 'Loading Atelier Rack...' : 'No showcase outfits available yet.'}
              </p>
            </div>
          ) : (
          /* Single Horizontal Line of Hanging Dresses */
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
              const opacity = isWithinViewport ? 1 : 0;
              const zIndex = isCenter && buyAnimPhase !== 'idle' ? 45 : 30 - absOffset * 7;

              const slotTranslateX = offset * stepX;

              return (
                <div
                  key={dress.id}
                  style={{
                    left: '50%',
                    top: '22px',
                    width: `${cardWidth}px`,
                    zIndex,
                    opacity,
                    transform: `translate3d(calc(-50% + ${slotTranslateX}px), 0, 0) scale(${scale})`,
                    transformOrigin: 'top center',
                    transition: isWrapped
                      ? 'none'
                      : 'transform 620ms cubic-bezier(0.22, 1, 0.36, 1), opacity 520ms ease',
                    pointerEvents: isWithinViewport ? 'auto' : 'none',
                  }}
                  className="absolute"
                >
                  {/* Hanger Connector Hook Meeting the Rail */}
                  <div className="mx-auto flex flex-col items-center pointer-events-none">
                    <span className="keep-round h-2 w-2 border border-[#9CA3AF] bg-[#FAFAF8] -mt-[3px]" />
                    <span className="h-3.5 w-[1.5px] bg-[#9CA3AF]" />
                  </div>

                  {/* Gentle 2–3 deg Sway Wrapper (empty hanger keeps swaying during packing animation) */}
                  <div
                    className={
                      !(isCenter && isFlipped) && !prefersReducedMotion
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
                          {/* Empty swaying hanger shown once the dress jumps off */}
                          {isCenter && buyAnimPhase !== 'idle' && !dressOnHanger && (
                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                              <EmptySteelHangerSvg />
                            </div>
                          )}

                          {/* FRONT FACE */}
                          <div
                            className="showcase-face showcase-face-front absolute inset-0 flex items-center justify-center"
                            style={{
                              opacity:
                                (isCenter && buyAnimPhase !== 'idle' && !dressOnHanger) ||
                                (prefersReducedMotion && isCenter && isFlipped)
                                  ? 0
                                  : 1,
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
          )}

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

          {/* Left-Side Bag Anchor (below details text on desktop/tablet, bottom-left above bottom bar on mobile) */}
          <div
            ref={bagAnchorRef}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 sm:left-5 lg:left-10 bottom-[62px] md:bottom-[62px] lg:bottom-2"
            style={{
              width: `${boxWidth}px`,
              height: `${boxHeight}px`,
            }}
          />

          {/* Elegant Shopping Bag Target at Bottom */}
          <div
            className={`flex flex-col items-center gap-2.5 transition-[padding] duration-300 ${
              buyAnimPhase !== 'idle' && viewportTier !== 'desktop' ? 'pt-[152px]' : 'pt-2'
            }`}
          >
            <div
              className="relative flex h-12 w-12 items-center justify-center rounded-xl border border-[#E8E8E8] bg-white text-[#1F2937] shadow-xs transition-colors duration-300"
              aria-label="Boutique shopping bag"
            >
              <ShoppingBag className="h-5 w-5" strokeWidth={1.5} />
              {buyAnimPhase === 'packed' && (
                <span
                  aria-label="Packed"
                  className="keep-round absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center bg-[#15803D] text-white shadow-sm"
                >
                  <Check className="h-3 w-3" strokeWidth={2.5} />
                </span>
              )}
            </div>

            {buyAnimPhase === 'packed' && bagConfirmText && (
              <div className="relative rounded-xl border border-[#E8E8E8] bg-white px-4 py-2.5 pr-8 text-xs text-[#1F2937] shadow-xs space-y-2 max-w-sm">
                <button
                  type="button"
                  onClick={resetPackingAnimation}
                  aria-label="Close packed confirmation"
                  className="absolute top-2 right-2 text-[#6B7280] hover:text-[#1F2937] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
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

        {/* Hanger-to-Bag Packing Animation Layer (direct siblings inside un-transformed area container) */}
        {buyAnimPhase !== 'idle' && activeDress && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-50">
            {/* Soft elliptical ground contact shadow under bag */}
            <div
              ref={bagShadowRef}
              style={{
                position: 'absolute',
                zIndex: 0,
                opacity: 0,
                borderRadius: '9999px',
                backgroundColor: 'rgba(31, 41, 55, 0.16)',
                boxShadow: '0 0 12px 3px rgba(31, 41, 55, 0.14)',
              }}
            />

            {/* Dynamic elliptical ground shadow tracking the flying dress height & arc */}
            <div
              ref={dressShadowRef}
              style={{
                position: 'absolute',
                zIndex: 0,
                opacity: 0,
                borderRadius: '9999px',
                backgroundColor: 'rgba(31, 41, 55, 0.12)',
                boxShadow: '0 0 12px 3px rgba(31, 41, 55, 0.14)',
              }}
            />

            {/* (a) SIBLING 1: box-back layer (darker 3D top opening, inside back wall, back flap, swaying handle) */}
            <div
              ref={boxBackRef}
              style={{
                position: 'absolute',
                width: `${boxWidth}px`,
                height: `${boxHeight + boxMouthHeight}px`,
                zIndex: 1,
                opacity: 0,
                transformOrigin: 'bottom center',
              }}
            >
              {/* Upright Rope Handle (sways slightly when dress drops inside) */}
              <svg
                ref={handleRef}
                viewBox="0 0 100 40"
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '-24px',
                  width: `${Math.round(boxWidth * 0.56)}px`,
                  height: '32px',
                  marginLeft: `-${Math.round(boxWidth * 0.28)}px`,
                  transformOrigin: 'bottom center',
                }}
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M16 36 C18 7, 82 7, 84 36"
                  stroke="#6B5A45"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
                <path
                  d="M16 36 C18 7, 82 7, 84 36"
                  stroke="#9E896D"
                  strokeWidth="1.4"
                  strokeDasharray="3 4"
                  strokeLinecap="round"
                />
                <circle cx="16" cy="35" r="2.8" fill="#4B3E2F" />
                <circle cx="84" cy="35" r="2.8" fill="#4B3E2F" />
              </svg>

              {/* 3D Right-Back Rim Lip */}
              <div
                style={{
                  position: 'absolute',
                  top: `${Math.round(boxMouthHeight * 0.18)}px`,
                  left: `${boxWidth - 1}px`,
                  width: `${boxSideWidth}px`,
                  height: `${boxMouthHeight}px`,
                  background: 'linear-gradient(180deg, #A99374 0%, #BEA887 100%)',
                  borderTop: '1px solid #968061',
                  borderRight: '1px solid #968061',
                  transformOrigin: 'bottom left',
                  transform: 'skewY(-18deg)',
                  borderRadius: '0 3px 0 0',
                }}
              />

              {/* Darker Kraft Top Opening + Interior Back Wall */}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: 'linear-gradient(180deg, #A48E6F 0%, #BFA988 38%, #CEBA9B 100%)',
                  border: '1.5px solid #A89373',
                  borderRadius: '3px',
                }}
              >
                {/* Elliptical interior mouth rim shadow */}
                <div
                  style={{
                    position: 'absolute',
                    left: '4px',
                    right: '4px',
                    top: '2px',
                    height: `${boxMouthHeight - 2}px`,
                    borderRadius: '50%',
                    background: 'linear-gradient(180deg, #8F7A5D 0%, #AD9777 100%)',
                    opacity: 0.72,
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    top: `${boxMouthHeight}px`,
                    bottom: 0,
                    left: '9px',
                    width: '1px',
                    backgroundColor: '#A99473',
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    top: `${boxMouthHeight}px`,
                    bottom: 0,
                    right: '9px',
                    width: '1px',
                    backgroundColor: '#A99473',
                  }}
                />
              </div>

              {/* Back Top Flap (closes down from top outer edge) */}
              <div
                ref={backFlapRef}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  height: `${Math.ceil(boxMouthHeight / 2) + 1}px`,
                  background: 'linear-gradient(180deg, #E8DEC9 0%, #DFD2B8 100%)',
                  border: '1.5px solid #B39E7C',
                  transformOrigin: 'top center',
                  transform: 'scaleY(0)',
                }}
              />
            </div>

            {/* (b) SIBLING 2: animated dress split into 3 horizontal bands (2D scaleY fold only, z-index 2) */}
            <div
              ref={animDressRef}
              style={{
                position: 'absolute',
                width: `${cardWidth}px`,
                height: `${cardHeight}px`,
                zIndex: 2,
                transformOrigin: 'center center',
                opacity: 0,
              }}
            >
              {/* Middle third */}
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: '33.3333%',
                  height: '33.3334%',
                  zIndex: 1,
                  backgroundImage: `url(${JSON.stringify(animDressUrl)})`,
                  backgroundSize: '100% 300%',
                  backgroundPosition: '50% 50%',
                  backgroundRepeat: 'no-repeat',
                }}
              />

              {/* Bottom third (folds up onto middle third around top hinge) */}
              <div
                ref={bottomBandRef}
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: '66.6666%',
                  height: '33.3334%',
                  zIndex: 2,
                  transformOrigin: 'top center',
                  backgroundImage: `url(${JSON.stringify(animDressUrl)})`,
                  backgroundSize: '100% 300%',
                  backgroundPosition: '50% 100%',
                  backgroundRepeat: 'no-repeat',
                }}
              >
                <div
                  ref={bottomDarkRef}
                  className="absolute inset-0 bg-black pointer-events-none"
                  style={{ opacity: 0 }}
                />
              </div>

              {/* Top third (folds down onto middle third around bottom hinge) */}
              <div
                ref={topBandRef}
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: '0%',
                  height: '33.3334%',
                  zIndex: 3,
                  transformOrigin: 'bottom center',
                  backgroundImage: `url(${JSON.stringify(animDressUrl)})`,
                  backgroundSize: '100% 300%',
                  backgroundPosition: '50% 0%',
                  backgroundRepeat: 'no-repeat',
                }}
              >
                <div
                  ref={topDarkRef}
                  className="absolute inset-0 bg-black pointer-events-none"
                  style={{ opacity: 0 }}
                />
              </div>
            </div>

            {/* (c) SIBLING 3: box-front solid opaque panel + 3D skewed right side face (z-index 3) */}
            <div
              ref={boxFrontRef}
              style={{
                position: 'absolute',
                width: `${boxWidth}px`,
                height: `${boxHeight}px`,
                zIndex: 3,
                opacity: 0,
                transformOrigin: 'bottom center',
                backgroundColor: '#F4EDE0',
                backgroundImage: 'linear-gradient(165deg, #FAF6EE 0%, #F2E9D8 56%, #E8DCC6 100%)',
                border: '1.5px solid #C2B092',
                borderRadius: '3px',
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.65), inset 0 -6px 12px rgba(139,115,82,0.08)',
              }}
            >
              {/* Narrower 3D Side Face on the Right (2D skewY + darker kraft shade) */}
              <div
                style={{
                  position: 'absolute',
                  top: '-1.5px',
                  bottom: '-1.5px',
                  left: '100%',
                  width: `${boxSideWidth}px`,
                  backgroundColor: '#D6C6AC',
                  backgroundImage: 'linear-gradient(180deg, #E2D4BC 0%, #CFC0A4 100%)',
                  border: '1.5px solid #B39E7C',
                  borderLeftWidth: '1px',
                  borderRadius: '0 3px 3px 0',
                  transformOrigin: 'bottom left',
                  transform: 'skewY(-18deg)',
                  boxShadow: 'inset 2px 0 6px rgba(107,90,69,0.12)',
                }}
              >
                {/* Vertical side gusset crease line */}
                <div
                  style={{
                    position: 'absolute',
                    top: '4px',
                    bottom: '4px',
                    left: '50%',
                    width: '1px',
                    backgroundColor: 'rgba(139,115,82,0.28)',
                  }}
                />
              </div>

              {/* Front Top Flap (closes up from front outer edge to meet back flap) */}
              <div
                ref={frontFlapRef}
                style={{
                  position: 'absolute',
                  left: '-1.5px',
                  right: '-1.5px',
                  top: `-${Math.ceil(boxMouthHeight / 2) + 1}px`,
                  height: `${Math.ceil(boxMouthHeight / 2) + 1}px`,
                  background: 'linear-gradient(180deg, #F3EBDC 0%, #E9DEC9 100%)',
                  border: '1.5px solid #C2B092',
                  transformOrigin: 'bottom center',
                  transform: 'scaleY(0)',
                }}
              />

              {/* Thin Tape Strip Across Closed Top Seam */}
              <div
                ref={tapeRef}
                style={{
                  position: 'absolute',
                  left: '22%',
                  right: '22%',
                  top: `-${Math.ceil(boxMouthHeight / 2) + 4}px`,
                  height: '6px',
                  backgroundColor: '#DDD0B5',
                  border: '1px solid #BFA988',
                  opacity: 0,
                }}
              />

              {/* Solid Opaque Box Front Branding */}
              <div className="h-full w-full flex flex-col items-center justify-center px-3 text-center select-none">
                <span
                  style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                  className="text-[28px] sm:text-[32px] lg:text-[36px] font-normal tracking-[0.06em] text-[#1F2937] leading-none"
                >
                  KD
                </span>
                <span className="mt-1 text-[8px] sm:text-[9px] font-medium uppercase tracking-[0.22em] text-[#4B5563]">
                  Outfits By KD
                </span>
              </div>
            </div>

            {/* Green Check Mark + "Packed" Badge Above Bag */}
            <div
              ref={packedBadgeRef}
              style={{
                position: 'absolute',
                transform: 'translate3d(0, 8px, 0) scale(0.85)',
                width: '116px',
                zIndex: 4,
                opacity: 0,
              }}
              className="flex items-center justify-center gap-1.5 rounded-full border border-[#BBF7D0] bg-white px-3.5 py-1.5 shadow-sm"
            >
              <span className="keep-round flex h-5 w-5 items-center justify-center bg-[#15803D] text-white shrink-0">
                <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
              </span>
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[#15803D]">
                Packed
              </span>
            </div>
          </div>
        )}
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
                  disabled={buyAnimPhase !== 'idle'}
                  onClick={handleBuyNow}
                  className="w-full min-h-[48px] rounded-lg border border-[#1F2937] bg-[#1F2937] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.16em] text-white hover:bg-[#374151] hover:border-[#374151] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {buyAnimPhase !== 'idle' ? 'Packing...' : 'Buy Now'}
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
