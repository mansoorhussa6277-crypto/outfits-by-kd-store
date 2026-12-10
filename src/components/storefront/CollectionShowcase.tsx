import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  RotateCw,
  ShoppingBag,
  X,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { formatMoney } from '../../utils/format';
import type { Product, ProductVariant, ShowcaseDress } from '../../types/store';

type BuyAnimPhase = 'idle' | 'playing' | 'packed';
type DetailsView = 'front' | 'back' | 'side';

interface CollectionShowcaseProps {
  dresses?: ShowcaseDress[];
  defaultCenterIndex?: number;
  embedded?: boolean;
  previewMode?: boolean;
}

const EMPTY_WOODEN_HANGER_URL = '/src/assets/images/cutout_hanger_empty.png';
const HOVER_SCALE = 1.13;
const ROPE_Y_EDGE = 16;
const ROPE_SAG = 34; // 25–40px quadratic sag in center
const HOOK_TOP_RATIO = 14 / 800; // exact y-ratio of hook tip in 600x800 PNG cutouts
const DROP_SHADOW_STYLE = 'drop-shadow(6px 8px 6px rgba(0,0,0,0.18))';

const FALLBACK_FRONT_BY_TOKEN: Record<string, string> = {
  charcoal: '/src/assets/images/cutout_charcoal_front.png',
  espresso: '/src/assets/images/cutout_espresso_front.png',
  ivory: '/src/assets/images/cutout_ivory_front.png',
  champagne: '/src/assets/images/cutout_champagne_front.png',
  olive: '/src/assets/images/cutout_olive_front.png',
  sandstone: '/src/assets/images/cutout_champagne_front.png',
  slate: '/src/assets/images/cutout_slate_front.png',
};

function resolveCutoutUrl(src: string | undefined, fallbackSrc?: string): string {
  const s = String(src || '').trim();
  if (!s) return fallbackSrc || FALLBACK_FRONT_BY_TOKEN.charcoal;
  if (s.startsWith('svg:garment:')) {
    const key = s.replace('svg:garment:', '').split('-')[0] || 'charcoal';
    return FALLBACK_FRONT_BY_TOKEN[key] || FALLBACK_FRONT_BY_TOKEN.charcoal;
  }
  return s;
}

function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function hashDressKey(key: string): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) {
    h = (h * 31 + key.charCodeAt(i)) | 0;
  }
  return Math.max(1, Math.abs(h) % 900000);
}

interface TurnState {
  p: number;
  startP: number;
  targetP: number;
  startTime: number;
  duration: number;
}

export function CollectionShowcase({
  dresses: dressesProp,
  defaultCenterIndex,
  embedded = false,
  previewMode = false,
}: CollectionShowcaseProps) {
  const { settings, currency, navigate, addToCart, cartCount } = useStore();
  const [liveDresses, setLiveDresses] = useState<ShowcaseDress[]>(() => dressesProp ?? []);
  const [showcaseLoading, setShowcaseLoading] = useState<boolean>(() => dressesProp === undefined);
  const dresses = dressesProp ?? liveDresses;
  const total = dresses.length;

  const initialIdx =
    defaultCenterIndex !== undefined
      ? Math.max(0, Math.min(defaultCenterIndex, Math.max(0, total - 1)))
      : Math.min(3, Math.max(0, total - 1));

  const [selectedIndex, setSelectedIndex] = useState<number>(initialIdx);
  const [touchActiveId, setTouchActiveId] = useState<string | null>(null);
  const [hasInteracted, setHasInteracted] = useState(false);

  const [detailsOpen, setDetailsOpen] = useState(false);
  const [detailsView, setDetailsView] = useState<DetailsView>('front');
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [sizePrompt, setSizePrompt] = useState(false);
  const [buyAnimPhase, setBuyAnimPhase] = useState<BuyAnimPhase>('idle');
  const [buyRunId, setBuyRunId] = useState(0);
  const [bagConfirmText, setBagConfirmText] = useState('');
  const [pendingWaUrl, setPendingWaUrl] = useState('');
  const [animDressUrl, setAnimDressUrl] = useState('');
  const [buyingDressId, setBuyingDressId] = useState<string | null>(null);
  const [dressOnHanger, setDressOnHanger] = useState(true);

  const [stageWidth, setStageWidth] = useState<number>(() =>
    typeof window === 'undefined' ? 1280 : window.innerWidth
  );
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
  const [supportsHover, setSupportsHover] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  });

  useEffect(() => {
    const updateTier = () => {
      const w = window.innerWidth;
      setViewportTier(w < 768 ? 'mobile' : w < 1024 ? 'tablet' : 'desktop');
    };
    const mqReduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mqHover = window.matchMedia('(hover: hover) and (pointer: fine)');
    const onReduced = () => setPrefersReducedMotion(mqReduced.matches);
    const onHover = () => setSupportsHover(mqHover.matches);

    window.addEventListener('resize', updateTier, { passive: true });
    mqReduced.addEventListener?.('change', onReduced);
    mqHover.addEventListener?.('change', onHover);
    return () => {
      window.removeEventListener('resize', updateTier);
      mqReduced.removeEventListener?.('change', onReduced);
      mqHover.removeEventListener?.('change', onHover);
    };
  }, []);

  // Preload AND decode side, front, back cutouts + empty wooden hanger on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const urls = new Set<string>([EMPTY_WOODEN_HANGER_URL]);
    for (const dress of dresses) {
      urls.add(resolveCutoutUrl(dress.sideImage, dress.frontImage));
      urls.add(resolveCutoutUrl(dress.frontImage));
      urls.add(resolveCutoutUrl(dress.backImage, dress.frontImage));
    }
    const imgs: HTMLImageElement[] = [];
    urls.forEach((src) => {
      if (!src) return;
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.decoding = 'async';
      img.src = src;
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {});
      }
      imgs.push(img);
    });
    return () => {
      imgs.length = 0;
    };
  }, [dresses]);

  // Silent product catalog prefetch so Buy Now resolves DB Product + Variant for live cartCount
  const catalogCacheRef = useRef<Product[] | null>(null);
  useEffect(() => {
    if (previewMode) return;
    let cancelled = false;
    fetch('/api/collections/all?limit=48')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && Array.isArray(data.products)) {
          catalogCacheRef.current = data.products;
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [previewMode]);

  // Tight luxury rack spacing: garments sit close at rest without touching, and part cleanly on hover/tap (min >= 25px clearance)
  const cardWidth = viewportTier === 'mobile' ? 152 : viewportTier === 'tablet' ? 176 : 196;
  const cardHeight = Math.round(cardWidth * (4 / 3));
  const stepX = viewportTier === 'mobile' ? 120 : viewportTier === 'tablet' ? 136 : 150;
  const hookOffsetY = Math.round(cardHeight * HOOK_TOP_RATIO);

  const rowContentWidth = total * stepX;
  const sidePadding = viewportTier === 'mobile' ? 16 : 28;
  const isScrollable = rowContentWidth > Math.max(300, stageWidth - sidePadding * 2);

  const minScroll = useMemo(() => {
    if (total === 0) return 0;
    if (!isScrollable) {
      return -Math.max(0, (stageWidth - rowContentWidth) / 2);
    }
    return -sidePadding;
  }, [total, isScrollable, stageWidth, rowContentWidth, sidePadding]);

  const maxScroll = useMemo(() => {
    if (total === 0) return 0;
    if (!isScrollable) {
      return -Math.max(0, (stageWidth - rowContentWidth) / 2);
    }
    return Math.max(minScroll, rowContentWidth - stageWidth + sidePadding);
  }, [total, isScrollable, stageWidth, rowContentWidth, minScroll, sidePadding]);

  const boxWidth = viewportTier === 'mobile' ? 116 : 148;
  const boxHeight = viewportTier === 'mobile' ? 82 : 102;
  const boxSideWidth = viewportTier === 'mobile' ? 15 : 20;
  const boxMouthHeight = viewportTier === 'mobile' ? 14 : 18;

  const showcaseRootRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  // Measure actual full width of the showcase stage for curved rope & overflow
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      if (w > 0) setStageWidth(w);
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure, { passive: true });
    return () => window.removeEventListener('resize', measure);
  }, []);

  // Per-dress DOM refs (strict 3D hierarchy without opacity/filter/overflow on rotating ancestors)
  const slotRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const outerRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const innerRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const sideFaceRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const frontFaceRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Buy animation refs
  const buyTimersRef = useRef<number[]>([]);
  const activeAnimationsRef = useRef<Animation[]>([]);
  const bagAnchorRef = useRef<HTMLDivElement | null>(null);
  const bagShadowRef = useRef<HTMLDivElement | null>(null);
  const dressShadowRef = useRef<HTMLDivElement | null>(null);
  const boxBackRef = useRef<HTMLDivElement | null>(null);
  const boxFrontRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<SVGSVGElement | null>(null);
  const animDressRef = useRef<HTMLDivElement | null>(null);
  const foldHalfYRef = useRef<HTMLDivElement | null>(null);
  const foldQuarterXRef = useRef<HTMLDivElement | null>(null);
  const animClipPocketRef = useRef<HTMLDivElement | null>(null);
  const backFlapRef = useRef<HTMLDivElement | null>(null);
  const frontFlapRef = useRef<HTMLDivElement | null>(null);
  const tapeRef = useRef<HTMLDivElement | null>(null);
  const packedBadgeRef = useRef<HTMLDivElement | null>(null);

  // Details 3D drag-to-rotate refs
  const detailsRotatorRef = useRef<HTMLDivElement | null>(null);
  const detailsDragRef = useRef<{
    active: boolean;
    dragging: boolean;
    pointerId: number | null;
    startX: number;
    startAngle: number;
    currentAngle: number;
  }>({
    active: false,
    dragging: false,
    pointerId: null,
    startX: 0,
    startAngle: 0,
    currentAngle: 0,
  });

  const buySnapshotRef = useRef<{
    dress: ShowcaseDress;
    size: string;
    waUrl: string;
    tier: 'mobile' | 'tablet' | 'desktop';
    startRect: { left: number; top: number; width: number; height: number };
    boxWidth: number;
    boxHeight: number;
    mouthHeight: number;
    reducedMotion: boolean;
  } | null>(null);

  // Physics state for 180-FPS horizontal scroll + smooth turntable p ∈ [0, 1]
  const turnStatesRef = useRef<Record<string, TurnState>>({});
  const activeHoveredIdRef = useRef<string | null>(null);
  const scrollPhysRef = useRef<{
    x: number;
    targetX: number;
    vel: number;
    mode: 'idle' | 'drag' | 'inertia' | 'target';
    rafId: number | null;
    lastTime: number;
    initialized: boolean;
    samples: Array<{ t: number; x: number }>;
  }>({
    x: 0,
    targetX: 0,
    vel: 0,
    mode: 'idle',
    rafId: null,
    lastTime: 0,
    initialized: false,
    samples: [],
  });

  const dragPointerRef = useRef<{
    active: boolean;
    dragging: boolean;
    pointerId: number | null;
    startClientX: number;
    startClientY: number;
    startScrollX: number;
    captured: boolean;
  }>({
    active: false,
    dragging: false,
    pointerId: null,
    startClientX: 0,
    startClientY: 0,
    startScrollX: 0,
    captured: false,
  });
  const didDragRef = useRef(false);

  const layoutRef = useRef({
    dresses,
    total,
    stageWidth,
    cardWidth,
    cardHeight,
    stepX,
    hookOffsetY,
    minScroll,
    maxScroll,
    isScrollable,
    prefersReducedMotion,
    supportsHover,
    touchActiveId,
    buyAnimPhase,
    buyingDressId,
  });
  layoutRef.current = {
    dresses,
    total,
    stageWidth,
    cardWidth,
    cardHeight,
    stepX,
    hookOffsetY,
    minScroll,
    maxScroll,
    isScrollable,
    prefersReducedMotion,
    supportsHover,
    touchActiveId,
    buyAnimPhase,
    buyingDressId,
  };

  // Initialize horizontal scroll cleanly whenever list / viewport settles
  useEffect(() => {
    const sp = scrollPhysRef.current;
    if (!sp.initialized && total > 0 && stageWidth > 0) {
      if (!isScrollable) {
        sp.x = minScroll;
        sp.targetX = minScroll;
      } else {
        const focusCenter = initialIdx * stepX + stepX / 2;
        const centeredX = Math.max(minScroll, Math.min(maxScroll, focusCenter - stageWidth / 2));
        sp.x = centeredX;
        sp.targetX = centeredX;
      }
      sp.initialized = true;
    } else if (sp.mode === 'idle') {
      sp.x = Math.max(minScroll, Math.min(maxScroll, sp.x));
      sp.targetX = Math.max(minScroll, Math.min(maxScroll, sp.targetX));
    }
  }, [total, stageWidth, isScrollable, minScroll, maxScroll, initialIdx, stepX]);

  const getTurnState = useCallback((id: string): TurnState => {
    if (!turnStatesRef.current[id]) {
      turnStatesRef.current[id] = { p: 0, startP: 0, targetP: 0, startTime: 0, duration: 560 };
    }
    return turnStatesRef.current[id];
  }, []);

  // Apply direct DOM transforms for EVERY item: rope y(x), slope rotateZ, scale, neighbor nudge, and p-driven rotateY
  const applyShowcaseFrame = useCallback((now: number): boolean => {
    const {
      dresses: list,
      total: count,
      stageWidth: W,
      cardWidth: cw,
      stepX: sx,
      hookOffsetY: hOffY,
      prefersReducedMotion: reduced,
      supportsHover: canHover,
      touchActiveId: tId,
      buyingDressId: buyId,
      buyAnimPhase: phase,
    } = layoutRef.current;

    if (count === 0 || W <= 0) return false;

    const sp = scrollPhysRef.current;
    const activeTurnId = canHover ? activeHoveredIdRef.current : tId;
    const activeIdx = activeTurnId ? list.findIndex((d) => d.id === activeTurnId) : -1;
    const activeBoost =
      activeIdx >= 0 ? easeInOutCubic(turnStatesRef.current[activeTurnId!]?.p ?? 0) : 0;

    let anyAnimating = false;

    for (let i = 0; i < count; i++) {
      const dress = list[i];
      const st = turnStatesRef.current[dress.id] || {
        p: 0,
        startP: 0,
        targetP: 0,
        startTime: 0,
        duration: 560,
      };
      turnStatesRef.current[dress.id] = st;

      // Advance single-progress turntable p ∈ [0, 1] smoothly
      if (st.p !== st.targetP) {
        if (reduced || st.duration <= 1) {
          st.p = st.targetP;
        } else {
          const t = Math.min(1, Math.max(0, (now - st.startTime) / st.duration));
          const e = easeInOutCubic(t);
          st.p = st.startP + (st.targetP - st.startP) * e;
          if (t >= 1) {
            st.p = st.targetP;
          } else {
            anyAnimating = true;
          }
        }
      }

      // Smooth symmetrical rail parting aside when an item turns frontward & scales up so neighbors never compress or overlap
      let nudgeX = 0;
      if (activeIdx >= 0 && i !== activeIdx && activeBoost > 0.001) {
        const partPx = cw <= 156 ? 15 : cw <= 180 ? 16 : 17;
        const sign = i < activeIdx ? -1 : 1;
        nudgeX = sign * partPx * activeBoost;
      }

      const centerX = i * sx + sx / 2 - sp.x + nudgeX;
      const u = Math.max(0, Math.min(1, centerX / W));
      // Quadratic curve height & exact slope along rope
      const ropeY = ROPE_Y_EDGE + 4 * ROPE_SAG * u * (1 - u);
      const slopeRad = Math.atan(((4 * ROPE_SAG) / W) * (1 - 2 * u));
      const slopeDeg = slopeRad * (180 / Math.PI);

      const scaleFactor = 1 + (HOVER_SCALE - 1) * easeInOutCubic(st.p);
      // When tilted on rope, keep subtle slope at rest, level gently as it comes forward
      const tiltDeg = slopeDeg * (1 - 0.65 * easeInOutCubic(st.p));

      const slotEl = slotRefs.current[dress.id];
      if (slotEl) {
        const tx = centerX - cw / 2;
        const ty = ropeY - hOffY;
        slotEl.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${scaleFactor.toFixed(4)}) rotate(${tiltDeg.toFixed(2)}deg)`;

        const isTop =
          (phase !== 'idle' && dress.id === buyId) ||
          dress.id === activeTurnId ||
          st.p > 0.05;
        slotEl.style.zIndex = dress.id === buyId && phase !== 'idle' ? '55' : isTop ? '40' : '10';
      }

      // Apply single-progress turntable rotateY to INNER rotating element (only SIDE & FRONT faces)
      const innerEl = innerRefs.current[dress.id];
      const sideFaceEl = sideFaceRefs.current[dress.id];
      const frontFaceEl = frontFaceRefs.current[dress.id];
      if (innerEl && sideFaceEl && frontFaceEl) {
        if (reduced) {
          innerEl.style.transform = 'rotateY(0deg)';
          if (st.p < 0.5) {
            sideFaceEl.style.visibility = 'visible';
            frontFaceEl.style.visibility = 'hidden';
          } else {
            sideFaceEl.style.visibility = 'hidden';
            frontFaceEl.style.visibility = 'visible';
          }
        } else if (st.p < 0.5) {
          const deg = st.p * 180;
          innerEl.style.transform = `rotateY(${deg.toFixed(3)}deg)`;
          sideFaceEl.style.visibility = 'visible';
          frontFaceEl.style.visibility = 'hidden';
        } else {
          const deg = -(1 - st.p) * 180;
          innerEl.style.transform = `rotateY(${deg.toFixed(3)}deg)`;
          sideFaceEl.style.visibility = 'hidden';
          frontFaceEl.style.visibility = 'visible';
        }
      }
    }

    return anyAnimating;
  }, []);

  const ensureRafRunning = useCallback(() => {
    const sp = scrollPhysRef.current;
    if (sp.rafId !== null) return;
    sp.lastTime = performance.now();

    const tick = (now: number) => {
      const p = scrollPhysRef.current;
      const { minScroll: minS, maxScroll: maxS, prefersReducedMotion: reduced } = layoutRef.current;
      const dt = Math.min(0.05, Math.max(0.001, (now - p.lastTime) / 1000));
      p.lastTime = now;

      if (p.mode === 'drag') {
        const clampedTarget =
          p.targetX < minS
            ? minS + (p.targetX - minS) * 0.25
            : p.targetX > maxS
            ? maxS + (p.targetX - maxS) * 0.25
            : p.targetX;
        const follow = reduced ? 1 : 1 - Math.exp(-36 * dt);
        p.x += (clampedTarget - p.x) * follow;
      } else if (p.mode === 'inertia') {
        p.x += p.vel * dt;
        // Stronger damping if outside bounds
        if (p.x < minS || p.x > maxS) {
          p.vel *= Math.exp(-16 * dt);
        } else {
          p.vel *= Math.exp(-5.2 * dt);
        }
        if (Math.abs(p.vel) < 28 || p.x < minS - 45 || p.x > maxS + 45) {
          p.targetX = Math.max(minS, Math.min(maxS, p.x));
          p.mode = 'target';
        }
      } else if (p.mode === 'target') {
        p.targetX = Math.max(minS, Math.min(maxS, p.targetX));
        if (reduced) {
          p.x = p.targetX;
          p.vel = 0;
          p.mode = 'idle';
        } else {
          const diff = p.targetX - p.x;
          const stiffness = 140;
          const damping = 24;
          const accel = diff * stiffness - p.vel * damping;
          p.vel += accel * dt;
          p.x += p.vel * dt;
          if (Math.abs(p.targetX - p.x) < 0.35 && Math.abs(p.vel) < 4) {
            p.x = p.targetX;
            p.vel = 0;
            p.mode = 'idle';
          }
        }
      }

      const turnsStillMoving = applyShowcaseFrame(now);
      if (p.mode !== 'idle' || turnsStillMoving) {
        p.rafId = window.requestAnimationFrame(tick);
      } else {
        p.rafId = null;
      }
    };

    sp.rafId = window.requestAnimationFrame(tick);
  }, [applyShowcaseFrame]);

  const setItemTurnTarget = useCallback(
    (dressId: string, nextTargetP: number) => {
      const st = getTurnState(dressId);
      if (st.targetP === nextTargetP) return;
      const dist = Math.abs(nextTargetP - st.p);
      st.startP = st.p;
      st.targetP = nextTargetP;
      st.startTime = performance.now();
      st.duration = layoutRef.current.prefersReducedMotion
        ? 1
        : Math.max(120, Math.round(dist * 580));
      ensureRafRunning();
    },
    [getTurnState, ensureRafRunning]
  );

  // Load showcase feed from API when uncontrolled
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
            const idx = Math.max(0, Math.min(data.defaultCenterIndex, data.dresses.length - 1));
            setSelectedIndex(idx);
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setShowcaseLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [dressesProp]);

  // Apply static frame layout whenever items or viewport geometry changes
  useEffect(() => {
    applyShowcaseFrame(performance.now());
  }, [dresses, stageWidth, cardWidth, stepX, hookOffsetY, minScroll, maxScroll, buyAnimPhase, dressOnHanger, applyShowcaseFrame]);

  const clearBuyTimers = useCallback(() => {
    buyTimersRef.current.forEach((id) => window.clearTimeout(id));
    buyTimersRef.current = [];
  }, []);

  const cancelActiveAnimations = useCallback(() => {
    activeAnimationsRef.current.forEach((anim) => {
      try {
        anim.cancel();
      } catch {
        // ignore
      }
    });
    activeAnimationsRef.current = [];
  }, []);

  const resetPackingAnimation = useCallback(() => {
    clearBuyTimers();
    cancelActiveAnimations();
    buySnapshotRef.current = null;
    setBuyingDressId(null);
    setDressOnHanger(true);
    setBuyAnimPhase('idle');
    setBagConfirmText('');
    setPendingWaUrl('');
    setAnimDressUrl('');
  }, [clearBuyTimers, cancelActiveAnimations]);

  useEffect(() => {
    return () => {
      clearBuyTimers();
      cancelActiveAnimations();
      if (scrollPhysRef.current.rafId !== null) {
        window.cancelAnimationFrame(scrollPhysRef.current.rafId);
        scrollPhysRef.current.rafId = null;
      }
    };
  }, [clearBuyTimers, cancelActiveAnimations]);

  const activeDress = useMemo(() => {
    return dresses[selectedIndex] || dresses[0];
  }, [dresses, selectedIndex]);

  const slideByPx = useCallback(
    (deltaPx: number) => {
      if (!isScrollable || buyAnimPhase !== 'idle') return;
      setHasInteracted(true);
      const sp = scrollPhysRef.current;
      sp.targetX = Math.max(minScroll, Math.min(maxScroll, sp.targetX + deltaPx));
      sp.mode = 'target';
      ensureRafRunning();
    },
    [isScrollable, buyAnimPhase, minScroll, maxScroll, ensureRafRunning]
  );

  // Sync Details panel 3D viewer angle whenever view mode or open dress changes
  useEffect(() => {
    if (!detailsOpen) return;
    const angle = detailsView === 'back' ? 180 : 0;
    detailsDragRef.current.currentAngle = angle;
    const el = detailsRotatorRef.current;
    if (el) {
      el.style.transition = prefersReducedMotion
        ? 'none'
        : 'transform 550ms cubic-bezier(0.42, 0, 0.58, 1)';
      el.style.transform = `rotateY(${angle}deg)`;
    }
  }, [detailsOpen, detailsView, activeDress?.id, prefersReducedMotion]);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      if (e.key === 'Escape' && detailsOpen) {
        e.preventDefault();
        if (buyAnimPhase === 'idle') setDetailsOpen(false);
        return;
      }

      const isRelevant =
        !embedded ||
        detailsOpen ||
        (showcaseRootRef.current && showcaseRootRef.current.contains(document.activeElement));
      if (!isRelevant && embedded) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        slideByPx(stepX);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        slideByPx(-stepX);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [detailsOpen, embedded, buyAnimPhase, slideByPx, stepX]);

  // Outer wrapper hover handlers (desktop/mouse only — never attached to rotating element)
  const handleOuterPointerEnter = (dress: ShowcaseDress, e: React.PointerEvent) => {
    if (!supportsHover || e.pointerType !== 'mouse' || buyAnimPhase !== 'idle') return;
    if (dragPointerRef.current.dragging || scrollPhysRef.current.mode === 'inertia') return;

    setHasInteracted(true);
    const prevId = activeHoveredIdRef.current;
    if (prevId && prevId !== dress.id) {
      setItemTurnTarget(prevId, 0);
    }
    activeHoveredIdRef.current = dress.id;
    setItemTurnTarget(dress.id, 1);
  };

  const handleOuterPointerLeave = (dress: ShowcaseDress, e: React.PointerEvent) => {
    if (!supportsHover || e.pointerType !== 'mouse') return;
    if (activeHoveredIdRef.current === dress.id) {
      activeHoveredIdRef.current = null;
    }
    setItemTurnTarget(dress.id, 0);
  };

  // Click / Tap handling:
  // - Desktop: single click immediately opens Details panel (never triggers hover rotation twice)
  // - Touch (!supportsHover): 1st tap scales up & turns smoothly to Front (p -> 1); 2nd tap on same active piece opens Details; tapping another item switches smoothly
  const handleItemClick = (dress: ShowcaseDress, idx: number) => {
    if (buyAnimPhase !== 'idle') return;
    if (didDragRef.current) {
      didDragRef.current = false;
      return;
    }

    setHasInteracted(true);

    if (!supportsHover) {
      if (touchActiveId !== dress.id) {
        if (touchActiveId) {
          setItemTurnTarget(touchActiveId, 0);
        }
        setTouchActiveId(dress.id);
        setSelectedIndex(idx);
        setItemTurnTarget(dress.id, 1);
        return;
      }
    }

    setSelectedIndex(idx);
    setSelectedSize('');
    setSizePrompt(false);
    setDetailsView('front');
    setDetailsOpen(true);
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

  const commitDressToCart = useCallback(
    async (dress: ShowcaseDress, sizeLabel: string) => {
      try {
        let products = catalogCacheRef.current;
        if (!products && !previewMode) {
          const res = await fetch('/api/collections/all?limit=48');
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data?.products)) {
              products = data.products;
              catalogCacheRef.current = products;
            }
          }
        }

        const matchedProduct =
          products?.find((p) => dress.productId && Number(p.id) === Number(dress.productId)) ||
          products?.find((p) => p.title.toLowerCase() === dress.name.toLowerCase()) ||
          null;

        if (matchedProduct && matchedProduct.variants.length > 0) {
          const matchedVariant =
            matchedProduct.variants.find(
              (v) =>
                (v.option1 && v.option1.toLowerCase() === sizeLabel.toLowerCase()) ||
                (v.option2 && v.option2.toLowerCase() === sizeLabel.toLowerCase())
            ) || matchedProduct.variants[0];
          await addToCart(matchedProduct, matchedVariant, 1, false);
          return;
        }

        const syntheticId = -hashDressKey(dress.id);
        const activePrice = dress.salePrice ?? dress.price;
        const syntheticProduct: Product = {
          id: syntheticId,
          title: dress.name,
          slug: dress.id,
          description: dress.description,
          vendor: 'Outfits By KD',
          product_type: 'Showcase',
          tags: [],
          status: 'active',
          is_featured: 1,
          is_new: 0,
          fabric: dress.fabric,
          back_image: resolveCutoutUrl(dress.backImage, dress.frontImage),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          images: [
            {
              id: syntheticId,
              product_id: syntheticId,
              url: resolveCutoutUrl(dress.frontImage),
              alt_text: dress.name,
              position: 0,
            },
          ],
          options: [
            {
              id: syntheticId,
              product_id: syntheticId,
              name: 'Size',
              position: 0,
              values: dress.sizes,
            },
          ],
          variants: [],
        };
        const syntheticVariant: ProductVariant = {
          id: syntheticId,
          product_id: syntheticId,
          sku: `KD-${Math.abs(syntheticId)}-${sizeLabel}`,
          price: activePrice,
          compare_at_price: dress.salePrice != null && dress.salePrice < dress.price ? dress.price : null,
          stock_quantity: 10,
          weight: 0.6,
          option1: sizeLabel,
          allow_backorder: 1,
          track_inventory: 0,
        };
        await addToCart(syntheticProduct, syntheticVariant, 1, false);
      } catch {
        // non-blocking
      }
    },
    [addToCart, previewMode]
  );

  const handleBuyNow = () => {
    if (!activeDress || buyAnimPhase !== 'idle') return;
    if (!selectedSize) {
      setSizePrompt(true);
      return;
    }

    clearBuyTimers();
    cancelActiveAnimations();

    // Snap the bought dress frontward & ensure it is visible inside stage viewport
    const idx = dresses.findIndex((d) => d.id === activeDress.id);
    if (idx >= 0 && isScrollable) {
      const sp = scrollPhysRef.current;
      const desiredCenter = idx * stepX + stepX / 2;
      const clampedX = Math.max(minScroll, Math.min(maxScroll, desiredCenter - stageWidth / 2));
      sp.x = clampedX;
      sp.targetX = clampedX;
      sp.vel = 0;
      sp.mode = 'idle';
    }

    const st = getTurnState(activeDress.id);
    st.p = 1;
    st.startP = 1;
    st.targetP = 1;
    applyShowcaseFrame(performance.now());

    const outerEl = outerRefs.current[activeDress.id];
    const cardRect = outerEl?.getBoundingClientRect();
    const startRect = cardRect
      ? { left: cardRect.left, top: cardRect.top, width: cardRect.width, height: cardRect.height }
      : {
          left: window.innerWidth / 2 - cardWidth / 2,
          top: 160,
          width: cardWidth,
          height: cardHeight,
        };

    setSizePrompt(false);
    setHasInteracted(true);
    setBuyingDressId(activeDress.id);
    setDressOnHanger(true);

    const waUrl = buildWhatsappUrl(activeDress, selectedSize);
    setPendingWaUrl(waUrl);
    setBagConfirmText(`${activeDress.name} (Size ${selectedSize}) packed`);
    setAnimDressUrl(resolveCutoutUrl(activeDress.frontImage));

    buySnapshotRef.current = {
      dress: activeDress,
      size: selectedSize,
      waUrl,
      tier: viewportTier,
      startRect,
      boxWidth,
      boxHeight,
      mouthHeight: boxMouthHeight,
      reducedMotion: prefersReducedMotion,
    };

    setBuyAnimPhase('playing');
    setBuyRunId((n) => n + 1);
  };

  useEffect(() => {
    if (buyRunId === 0 || !buySnapshotRef.current) return;
    const snap = buySnapshotRef.current;

    const bagAnchor = bagAnchorRef.current;
    const bagShadow = bagShadowRef.current;
    const dressShadow = dressShadowRef.current;
    const boxBack = boxBackRef.current;
    const boxFront = boxFrontRef.current;
    const handleEl = handleRef.current;
    const dressEl = animDressRef.current;
    const foldHalfY = foldHalfYRef.current;
    const foldQuarterX = foldQuarterXRef.current;
    const clipPocket = animClipPocketRef.current;
    const backFlap = backFlapRef.current;
    const frontFlap = frontFlapRef.current;
    const tape = tapeRef.current;
    const packedBadge = packedBadgeRef.current;

    if (
      !bagAnchor ||
      !bagShadow ||
      !dressShadow ||
      !boxBack ||
      !boxFront ||
      !handleEl ||
      !dressEl ||
      !foldHalfY ||
      !foldQuarterX ||
      !clipPocket ||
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
      const bagRect = bagAnchor.getBoundingClientRect();
      const bagLeft = bagRect.left;
      const bagTop = bagRect.top;
      const bagCenterX = bagLeft + snap.boxWidth / 2;

      const startLeft = snap.startRect.left;
      const startTop = snap.startRect.top;
      const startW = snap.startRect.width;
      const startH = snap.startRect.height;
      const startCenterX = startLeft + startW / 2;
      const startCenterY = startTop + startH / 2;

      boxBack.style.left = `${bagLeft}px`;
      boxBack.style.top = `${bagTop - snap.mouthHeight}px`;
      boxFront.style.left = `${bagLeft}px`;
      boxFront.style.top = `${bagTop}px`;

      clipPocket.style.left = '0px';
      clipPocket.style.top = '0px';
      clipPocket.style.width = '100vw';
      clipPocket.style.height = `${Math.round(bagTop + snap.boxHeight - 2)}px`;
      clipPocket.style.overflow = 'hidden';

      bagShadow.style.left = `${bagLeft - 8}px`;
      bagShadow.style.top = `${bagTop + snap.boxHeight - 9}px`;
      bagShadow.style.width = `${snap.boxWidth + 26}px`;
      bagShadow.style.height = '18px';

      const dressShadowW = Math.round(snap.boxWidth * 0.85);
      const dressShadowBaseX = startCenterX - dressShadowW / 2;
      const dressShadowBaseY = startTop + startH - 8;
      dressShadow.style.left = `${dressShadowBaseX}px`;
      dressShadow.style.top = `${dressShadowBaseY}px`;
      dressShadow.style.width = `${dressShadowW}px`;
      dressShadow.style.height = '14px';

      dressEl.style.left = `${startLeft}px`;
      dressEl.style.top = `${startTop}px`;
      dressEl.style.width = `${startW}px`;
      dressEl.style.height = `${startH}px`;
      dressEl.style.visibility = 'visible';
      dressEl.style.opacity = '0';
      dressEl.style.transform = 'translate3d(0px, 0px, 0) scale(1, 1)';

      foldHalfY.style.transform = 'scaleY(1)';
      foldQuarterX.style.transform = 'scaleX(1)';

      packedBadge.style.left = `${Math.max(8, bagCenterX - 58)}px`;
      packedBadge.style.top = `${Math.max(8, bagTop - snap.mouthHeight - 44)}px`;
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
          commitDressToCart(snap.dress, snap.size);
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
        }, 950);

        const tReset = window.setTimeout(() => {
          resetPackingAnimation();
        }, 3600);

        buyTimersRef.current = [tHide, tWa, tReset];
        return;
      }

      const flightScale = snap.tier === 'mobile' ? 0.44 : 0.48;
      const foldedHalfH = (startH * 0.5 * flightScale) / 2;

      const targetBagX = bagCenterX - startCenterX;
      const hoverCenterY = bagTop - snap.mouthHeight - foldedHalfH - 20;
      const hoverTranslateY = hoverCenterY - startCenterY;
      const dropCenterY = bagTop + snap.boxHeight * 0.56;
      const dropTranslateY = dropCenterY - startCenterY;

      const arcPeakY = Math.min(-42, hoverTranslateY * 0.35 - 42);
      const arcPeakX = targetBagX * 0.46;

      boxBack.style.opacity = '1';
      boxBack.style.transform = 'translate3d(0px, 0px, 0)';
      boxFront.style.opacity = '1';
      boxFront.style.transform = 'translate3d(0px, 0px, 0)';
      bagShadow.style.opacity = '0.8';
      dressShadow.style.opacity = '0';
      backFlap.style.transform = 'scaleY(0)';
      frontFlap.style.transform = 'scaleY(0)';
      tape.style.opacity = '0';
      handleEl.style.transform = 'rotate(0deg)';

      // 1. Lift garment off wooden hanger at 120ms (empty wooden hanger stays hanging on rope!)
      const tLeaveHanger = window.setTimeout(() => {
        setDressOnHanger(false);
        dressEl.style.opacity = '1';
      }, 120);

      // 2. Travel along smooth curve toward bag while shrinking (0.12s to 1.42s)
      trackAnim(
        dressEl.animate(
          [
            { offset: 0, transform: 'translate3d(0px, 0px, 0) scale(1, 1)', easing: 'ease-in-out' },
            { offset: 0.14, transform: 'translate3d(0px, -18px, 0) scale(0.95, 0.95)', easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
            {
              offset: 0.48,
              transform: `translate3d(${Math.round(arcPeakX)}px, ${Math.round(arcPeakY)}px, 0) scale(0.76, 0.76)`,
              easing: 'ease-in-out',
            },
            {
              offset: 0.84,
              transform: `translate3d(${Math.round(targetBagX * 0.92)}px, ${Math.round(hoverTranslateY * 0.88)}px, 0) scale(0.56, 0.56)`,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            },
            {
              offset: 1,
              transform: `translate3d(${Math.round(targetBagX)}px, ${Math.round(hoverTranslateY)}px, 0) scale(${flightScale}, ${flightScale})`,
            },
          ],
          { delay: 120, duration: 1300, fill: 'forwards' }
        )
      );

      trackAnim(
        dressShadow.animate(
          [
            { offset: 0, opacity: 0.2, transform: 'translate3d(0px, 0px, 0) scale(0.9)', easing: 'ease-out' },
            {
              offset: 0.5,
              opacity: 0.1,
              transform: `translate3d(${Math.round(arcPeakX)}px, ${Math.round((bagTop + snap.boxHeight - dressShadowBaseY) * 0.45)}px, 0) scale(0.55)`,
              easing: 'ease-in-out',
            },
            {
              offset: 1,
              opacity: 0.18,
              transform: `translate3d(${Math.round(targetBagX)}px, ${Math.round(bagTop + snap.boxHeight - dressShadowBaseY)}px, 0) scale(0.68)`,
            },
          ],
          { delay: 120, duration: 1300, fill: 'forwards' }
        )
      );

      // 3. Fold in half (1.42s-1.88s), then in half again (1.88s-2.34s) into a small folded cloth
      trackAnim(
        foldHalfY.animate(
          [
            { offset: 0, transform: 'scaleY(1)', easing: 'ease-in' },
            { offset: 0.55, transform: 'scaleY(0.18)', easing: 'ease-out' },
            { offset: 1, transform: 'scaleY(0.52)' },
          ],
          { delay: 1420, duration: 460, fill: 'forwards' }
        )
      );

      trackAnim(
        foldQuarterX.animate(
          [
            { offset: 0, transform: 'scaleX(1)', easing: 'ease-in' },
            { offset: 0.55, transform: 'scaleX(0.18)', easing: 'ease-out' },
            { offset: 1, transform: 'scaleX(0.48)' },
          ],
          { delay: 1880, duration: 460, fill: 'forwards' }
        )
      );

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
              transform: `translate3d(${Math.round(targetBagX)}px, ${Math.round(hoverTranslateY - 6)}px, 0) scale(${flightScale}, ${flightScale})`,
              easing: 'ease-in-out',
            },
            {
              offset: 1,
              transform: `translate3d(${Math.round(targetBagX)}px, ${Math.round(hoverTranslateY)}px, 0) scale(${(flightScale * 0.94).toFixed(3)}, ${(flightScale * 0.94).toFixed(3)})`,
            },
          ],
          { delay: 1420, duration: 940, fill: 'forwards' }
        )
      );

      // 4. Drop into open bag behind solid opaque boxFront (z-index 3 covers z-index 2 cleanly)
      const dropScale = Number((flightScale * 0.86).toFixed(3));
      trackAnim(
        dressEl.animate(
          [
            {
              offset: 0,
              opacity: 1,
              transform: `translate3d(${Math.round(targetBagX)}px, ${Math.round(hoverTranslateY)}px, 0) scale(${(flightScale * 0.94).toFixed(3)}, ${(flightScale * 0.94).toFixed(3)})`,
              easing: 'cubic-bezier(0.32, 0, 0.67, 0)',
            },
            {
              offset: 0.55,
              opacity: 1,
              transform: `translate3d(${Math.round(targetBagX)}px, ${Math.round(dropTranslateY + 4)}px, 0) scale(${dropScale}, ${(dropScale * 0.9).toFixed(3)})`,
              easing: 'ease-out',
            },
            {
              offset: 0.8,
              opacity: 0.92,
              transform: `translate3d(${Math.round(targetBagX)}px, ${Math.round(dropTranslateY - 5)}px, 0) scale(${dropScale}, ${dropScale})`,
              easing: 'ease-in',
            },
            {
              offset: 1,
              opacity: 0,
              transform: `translate3d(${Math.round(targetBagX)}px, ${Math.round(dropTranslateY)}px, 0) scale(${dropScale}, ${dropScale})`,
            },
          ],
          { delay: 2360, duration: 800, fill: 'forwards' }
        )
      );

      trackAnim(
        dressShadow.animate(
          [
            { offset: 0, opacity: 0.18, easing: 'ease-in' },
            { offset: 0.5, opacity: 0.28, easing: 'ease-out' },
            { offset: 1, opacity: 0 },
          ],
          { delay: 2360, duration: 520, fill: 'forwards' }
        )
      );

      const impactKeyframes: Keyframe[] = [
        { offset: 0, transform: 'translate3d(0, 0px, 0) scale(1, 1)', easing: 'ease-out' },
        { offset: 0.35, transform: 'translate3d(0, 2px, 0) scale(1.02, 0.97)', easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        { offset: 1, transform: 'translate3d(0, 0px, 0) scale(1, 1)' },
      ];
      trackAnim(boxBack.animate(impactKeyframes, { delay: 2780, duration: 340, fill: 'forwards' }));
      trackAnim(boxFront.animate(impactKeyframes, { delay: 2780, duration: 340, fill: 'forwards' }));
      trackAnim(
        handleEl.animate(
          [
            { offset: 0, transform: 'rotate(0deg)', easing: 'ease-out' },
            { offset: 0.3, transform: 'rotate(-5deg)', easing: 'ease-in-out' },
            { offset: 0.65, transform: 'rotate(3.5deg)', easing: 'ease-in-out' },
            { offset: 1, transform: 'rotate(0deg)' },
          ],
          { delay: 2780, duration: 520, fill: 'forwards' }
        )
      );

      const tHideDress = window.setTimeout(() => {
        dressEl.style.opacity = '0';
        dressEl.style.visibility = 'hidden';
      }, 3160);

      // 5. Bag flaps close + small bounce + live cartCount update
      trackAnim(
        backFlap.animate(
          [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }],
          { delay: 3160, duration: 360, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
        )
      );
      trackAnim(
        frontFlap.animate(
          [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }],
          { delay: 3160, duration: 360, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }
        )
      );
      trackAnim(
        tape.animate(
          [{ opacity: 0 }, { opacity: 1 }],
          { delay: 3460, duration: 220, easing: 'ease-out', fill: 'forwards' }
        )
      );

      const bounceKeyframes: Keyframe[] = [
        { offset: 0, transform: 'translate3d(0, 0px, 0) scale(1, 1)', easing: 'ease-out' },
        { offset: 0.4, transform: 'translate3d(0, -8px, 0) scale(0.98, 1.03)', easing: 'ease-in' },
        { offset: 0.72, transform: 'translate3d(0, 2px, 0) scale(1.02, 0.98)', easing: 'ease-out' },
        { offset: 1, transform: 'translate3d(0, 0px, 0) scale(1, 1)' },
      ];
      trackAnim(boxBack.animate(bounceKeyframes, { delay: 3620, duration: 420, fill: 'forwards' }));
      trackAnim(boxFront.animate(bounceKeyframes, { delay: 3620, duration: 420, fill: 'forwards' }));
      trackAnim(
        bagShadow.animate(
          [
            { offset: 0, opacity: 0.8, transform: 'scale(1)', easing: 'ease-out' },
            { offset: 0.4, opacity: 0.52, transform: 'scale(0.86)', easing: 'ease-in' },
            { offset: 1, opacity: 0.8, transform: 'scale(1)' },
          ],
          { delay: 3620, duration: 420, fill: 'forwards' }
        )
      );

      const tPacked = window.setTimeout(() => {
        setBuyAnimPhase('packed');
        commitDressToCart(snap.dress, snap.size);
        trackAnim(
          packedBadge.animate(
            [
              { offset: 0, opacity: 0, transform: 'translate3d(0, 8px, 0) scale(0.75)', easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
              { offset: 0.65, opacity: 1, transform: 'translate3d(0, -2px, 0) scale(1.04)', easing: 'ease-out' },
              { offset: 1, opacity: 1, transform: 'translate3d(0, 0px, 0) scale(1)' },
            ],
            { duration: 320, fill: 'forwards' }
          )
        );
      }, 3980);

      const tWhatsapp = window.setTimeout(() => {
        openWhatsappTab(snap.waUrl);
      }, 4450);

      const tReset = window.setTimeout(() => {
        resetPackingAnimation();
      }, 7600);

      buyTimersRef.current = [tLeaveHanger, tHideDress, tPacked, tWhatsapp, tReset];
    });

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [buyRunId, commitDressToCart, resetPackingAnimation]);

  const handleDirectWhatsApp = () => {
    if (!activeDress) return;
    const sizeLabel = selectedSize || activeDress.sizes[0] || 'Standard';
    openWhatsappTab(buildWhatsappUrl(activeDress, sizeLabel));
  };

  const effectivePrice = activeDress ? activeDress.salePrice ?? activeDress.price : 0;
  const stageHeight = cardHeight + 115;

  return (
    <section
      ref={showcaseRootRef}
      tabIndex={0}
      aria-label="Collection Showcase"
      className="relative w-full overflow-x-clip bg-white text-[#1F2937] border-y border-[#E8E8E8] py-10 sm:py-14 lg:py-16 focus:outline-none"
    >
      {/* Header matching storefront editorial voice */}
      <div className="mx-auto max-w-[1440px] px-4 md:px-[24px] lg:px-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#6B7280]">
              Outfits By KD · Atelier Lineup
            </p>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#1F2937] mt-1.5 [text-wrap:balance]">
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

      {/* FULL-WIDTH CURVED ROPE & HANGING ROW */}
      <div className="relative w-full select-none mt-2 sm:mt-4">
        <div
          ref={stageRef}
          className="showcase-rack-stage relative w-full"
          style={{ height: `${stageHeight}px` }}
          onWheel={(e) => {
            if (!isScrollable || buyAnimPhase !== 'idle') return;
            if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 2) {
              setHasInteracted(true);
              const sp = scrollPhysRef.current;
              sp.targetX = Math.max(minScroll, Math.min(maxScroll, sp.x + e.deltaX));
              sp.x = sp.targetX;
              sp.mode = 'idle';
              ensureRafRunning();
            }
          }}
          onPointerDown={(e) => {
            if (buyAnimPhase !== 'idle' || !isScrollable) return;
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            const target = e.target as HTMLElement | null;
            if (target?.closest('[data-no-drag="true"]')) return;

            dragPointerRef.current = {
              active: true,
              dragging: false,
              pointerId: e.pointerId,
              startClientX: e.clientX,
              startClientY: e.clientY,
              startScrollX: scrollPhysRef.current.x,
              captured: false,
            };
          }}
          onPointerMove={(e) => {
            const drag = dragPointerRef.current;
            if (!drag.active || drag.pointerId !== e.pointerId) return;

            const dx = e.clientX - drag.startClientX;
            const dy = e.clientY - drag.startClientY;

            if (!drag.dragging) {
              if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx) * 1.1) {
                drag.active = false;
                return;
              }
              if (Math.abs(dx) < 6) return;

              drag.dragging = true;
              didDragRef.current = true;
              setHasInteracted(true);
              if (activeHoveredIdRef.current) {
                setItemTurnTarget(activeHoveredIdRef.current, 0);
                activeHoveredIdRef.current = null;
              }
              stageRef.current?.classList.add('is-dragging');
              if (!drag.captured) {
                try {
                  stageRef.current?.setPointerCapture(e.pointerId);
                  drag.captured = true;
                } catch {
                  // ignore
                }
              }
              scrollPhysRef.current.mode = 'drag';
              scrollPhysRef.current.vel = 0;
              scrollPhysRef.current.samples = [{ t: performance.now(), x: scrollPhysRef.current.x }];
            }

            const nextX = drag.startScrollX - dx;
            const now = performance.now();
            const sp = scrollPhysRef.current;
            sp.targetX = nextX;
            sp.samples.push({ t: now, x: nextX });
            while (sp.samples.length > 2 && now - sp.samples[0].t > 90) {
              sp.samples.shift();
            }
            ensureRafRunning();
          }}
          onPointerUp={(e) => {
            const drag = dragPointerRef.current;
            if (!drag.active || drag.pointerId !== e.pointerId) return;
            drag.active = false;

            if (drag.captured) {
              try {
                stageRef.current?.releasePointerCapture(e.pointerId);
              } catch {
                // ignore
              }
              drag.captured = false;
            }
            stageRef.current?.classList.remove('is-dragging');

            if (!drag.dragging) return;
            drag.dragging = false;

            const sp = scrollPhysRef.current;
            const now = performance.now();
            const recent = sp.samples.filter((s) => now - s.t <= 85);
            let vel = 0;
            if (recent.length >= 2) {
              const first = recent[0];
              const last = recent[recent.length - 1];
              const dtSec = (last.t - first.t) / 1000;
              if (dtSec > 0.005) {
                vel = Math.max(-2200, Math.min(2200, (last.x - first.x) / dtSec));
              }
            }
            sp.samples = [];
            sp.vel = vel;

            if (prefersReducedMotion) {
              const clamped = Math.max(minScroll, Math.min(maxScroll, sp.x));
              sp.x = clamped;
              sp.targetX = clamped;
              sp.vel = 0;
              sp.mode = 'idle';
              applyShowcaseFrame(now);
            } else if (Math.abs(vel) >= 65) {
              sp.mode = 'inertia';
              ensureRafRunning();
            } else {
              sp.targetX = Math.max(minScroll, Math.min(maxScroll, sp.x));
              sp.mode = 'target';
              ensureRafRunning();
            }

            window.setTimeout(() => {
              didDragRef.current = false;
            }, 60);
          }}
          onPointerCancel={(e) => {
            const drag = dragPointerRef.current;
            if (!drag.active || drag.pointerId !== e.pointerId) return;
            drag.active = false;
            drag.dragging = false;
            if (drag.captured) {
              try {
                stageRef.current?.releasePointerCapture(e.pointerId);
              } catch {
                // ignore
              }
              drag.captured = false;
            }
            stageRef.current?.classList.remove('is-dragging');
            const sp = scrollPhysRef.current;
            sp.samples = [];
            sp.targetX = Math.max(minScroll, Math.min(maxScroll, sp.x));
            sp.mode = 'target';
            ensureRafRunning();
            window.setTimeout(() => {
              didDragRef.current = false;
            }, 60);
          }}
        >
          {/* Thin Dark-Grey Quadratic Sagging Rope Spanning 100% Width */}
          <svg
            aria-hidden="true"
            viewBox={`0 0 ${Math.max(100, stageWidth)} ${ROPE_Y_EDGE + ROPE_SAG + 14}`}
            preserveAspectRatio="none"
            className="pointer-events-none absolute top-0 left-0 right-0 z-[2] w-full overflow-visible"
            style={{ height: `${ROPE_Y_EDGE + ROPE_SAG + 14}px` }}
          >
            <path
              d={`M 0 ${ROPE_Y_EDGE} Q ${Math.max(50, stageWidth / 2)} ${ROPE_Y_EDGE + 2 * ROPE_SAG} ${Math.max(100, stageWidth)} ${ROPE_Y_EDGE}`}
              stroke="#4B5563"
              strokeWidth="1.75"
              fill="none"
              strokeLinecap="round"
            />
          </svg>

          {/* Horizontal Slide Arrows when total width overflows viewport */}
          {isScrollable && (
            <>
              <button
                type="button"
                data-no-drag="true"
                aria-label="Scroll showcase left"
                onClick={() => slideByPx(-stepX)}
                className="keep-round absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 z-[50] flex h-10 w-10 items-center justify-center border border-[#E8E8E8] bg-white/95 text-[#1F2937] hover:border-[#1F2937] hover:bg-[#F7F7F8] shadow-xs transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                data-no-drag="true"
                aria-label="Scroll showcase right"
                onClick={() => slideByPx(stepX)}
                className="keep-round absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 z-[50] flex h-10 w-10 items-center justify-center border border-[#E8E8E8] bg-white/95 text-[#1F2937] hover:border-[#1F2937] hover:bg-[#F7F7F8] shadow-xs transition-colors cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </>
          )}

          {total === 0 ? (
            <div className="flex h-full w-full items-center justify-center pt-10 text-center">
              <p className="text-xs uppercase tracking-[0.16em] text-[#6B7280]">
                {showcaseLoading ? 'Loading Atelier Lineup...' : 'No showcase outfits available yet.'}
              </p>
            </div>
          ) : (
            <div className="relative h-full w-full">
              {dresses.map((dress, idx) => {
                const sideSrc = resolveCutoutUrl(dress.sideImage, dress.frontImage);
                const frontSrc = resolveCutoutUrl(dress.frontImage);
                const isOffHanger = buyAnimPhase !== 'idle' && buyingDressId === dress.id && !dressOnHanger;

                return (
                  <div
                    key={dress.id}
                    ref={(el) => {
                      slotRefs.current[dress.id] = el;
                    }}
                    style={{
                      left: '0px',
                      top: '0px',
                      width: `${cardWidth}px`,
                      height: `${cardHeight}px`,
                      transformOrigin: `50% ${hookOffsetY}px`,
                    }}
                    className="showcase-slot absolute"
                  >
                    {/* OUTER WRAPPER: receives hover + click, perspective: 1000px, NEVER rotates */}
                    <div
                      ref={(el) => {
                        outerRefs.current[dress.id] = el;
                      }}
                      role="button"
                      tabIndex={0}
                      onPointerEnter={(e) => handleOuterPointerEnter(dress, e)}
                      onPointerLeave={(e) => handleOuterPointerLeave(dress, e)}
                      onClick={() => handleItemClick(dress, idx)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleItemClick(dress, idx);
                        }
                      }}
                      aria-label={`${dress.name} — view details`}
                      className="showcase-outer-3d relative h-full w-full cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1F2937]"
                    >
                      {/* INNER ELEMENT: transform-style: preserve-3d, ONLY this rotates via rAF */}
                      <div
                        ref={(el) => {
                          innerRefs.current[dress.id] = el;
                        }}
                        className="showcase-inner-3d relative h-full w-full"
                      >
                        {isOffHanger ? (
                          /* Empty realistic wooden hanger remains hanging on rope after Buy lifts garment */
                          <div className="showcase-face flex items-center justify-center pointer-events-none">
                            <img
                              src={EMPTY_WOODEN_HANGER_URL}
                              alt="Empty wooden hanger"
                              draggable={false}
                              style={{ filter: DROP_SHADOW_STYLE }}
                              className="h-full w-full object-contain select-none pointer-events-none"
                            />
                          </div>
                        ) : (
                          <>
                            {/* SIDE VIEW FACE (resting on rope; active when p < 0.5) */}
                            <div
                              ref={(el) => {
                                sideFaceRefs.current[dress.id] = el;
                              }}
                              className="showcase-face flex items-center justify-center pointer-events-none"
                            >
                              <img
                                src={sideSrc}
                                alt={`${dress.name} side view`}
                                loading="eager"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                draggable={false}
                                style={{ filter: DROP_SHADOW_STYLE }}
                                className="h-full w-full object-contain select-none pointer-events-none"
                              />
                            </div>

                            {/* FRONT VIEW FACE (active when p >= 0.5) */}
                            <div
                              ref={(el) => {
                                frontFaceRefs.current[dress.id] = el;
                              }}
                              style={{ visibility: 'hidden' }}
                              className="showcase-face flex items-center justify-center pointer-events-none"
                            >
                              <img
                                src={frontSrc}
                                alt={`${dress.name} front view`}
                                loading="eager"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                draggable={false}
                                style={{ filter: DROP_SHADOW_STYLE }}
                                className="h-full w-full object-contain select-none pointer-events-none"
                              />
                            </div>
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

        {/* Clean Minimal Prompt + Quick Selected Label */}
        <div className="mt-2 flex flex-col items-center text-center space-y-1.5 px-4">
          {activeDress && (
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs">
              <span className="font-semibold text-[#1F2937]">{activeDress.name}</span>
              <span className="tabular-nums font-semibold text-[#1F2937]">
                {formatMoney(effectivePrice, currency)}
              </span>
              {activeDress.salePrice != null && activeDress.salePrice < activeDress.price && (
                <span className="tabular-nums text-[#6B7280] line-through">
                  {formatMoney(activeDress.price, currency)}
                </span>
              )}
            </div>
          )}

          <p
            aria-hidden={hasInteracted}
            className={`text-[11px] tracking-[0.06em] text-[#6B7280] transition-opacity duration-500 ${
              hasInteracted ? 'opacity-0 pointer-events-none select-none' : 'opacity-100'
            }`}
          >
            {supportsHover
              ? 'Hover any piece to turn front · Click to view details'
              : 'Tap once to preview front · Tap again for details'}
          </p>
        </div>
      </div>

      {/* Slide-In Details Panel (Side / Front / Back rotatable viewer, sizes, pricing, kraft bag & Buy) */}
      {detailsOpen && activeDress && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={`${activeDress.name} details`}
        >
          <div
            className="fixed inset-0 bg-black/25 transition-opacity"
            onClick={() => {
              if (buyAnimPhase === 'idle') setDetailsOpen(false);
            }}
          />

          <div
            className={`relative z-10 w-full md:max-w-md bg-white text-[#1F2937] border-t md:border-t-0 md:border-l border-[#E8E8E8] shadow-2xl flex flex-col overflow-y-auto ${
              buyAnimPhase !== 'idle' ? 'max-h-[58dvh] md:max-h-full' : 'max-h-[82dvh] md:max-h-full'
            }`}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#E8E8E8] px-5 sm:px-6 py-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#6B7280]">Atelier Piece Details</p>
                <h3 className="text-xl sm:text-2xl font-semibold text-[#1F2937] mt-1 leading-snug">
                  {activeDress.name}
                </h3>
              </div>
              <button
                type="button"
                disabled={buyAnimPhase !== 'idle'}
                onClick={() => setDetailsOpen(false)}
                aria-label="Close details panel"
                className="keep-round flex h-10 w-10 shrink-0 items-center justify-center border border-[#E8E8E8] text-[#1F2937] hover:border-[#1F2937] hover:bg-[#F7F7F8] disabled:opacity-40 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 p-5 sm:p-6 space-y-5">
              {/* Interactive 3D Viewer inside Details Panel (Drag rotateY or switch Front / Back / Side) */}
              <div className="space-y-2.5">
                <div
                  className="showcase-outer-3d relative mx-auto h-[230px] sm:h-[260px] w-full max-w-[230px] cursor-grab active:cursor-grabbing select-none"
                  style={{ touchAction: 'pan-y' }}
                  onPointerDown={(e) => {
                    detailsDragRef.current = {
                      active: true,
                      dragging: false,
                      pointerId: e.pointerId,
                      startX: e.clientX,
                      startAngle: detailsDragRef.current.currentAngle,
                      currentAngle: detailsDragRef.current.currentAngle,
                    };
                    if (detailsRotatorRef.current) {
                      detailsRotatorRef.current.style.transition = 'none';
                    }
                    try {
                      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                    } catch {
                      // ignore
                    }
                  }}
                  onPointerMove={(e) => {
                    const dd = detailsDragRef.current;
                    if (!dd.active || dd.pointerId !== e.pointerId) return;
                    const dx = e.clientX - dd.startX;
                    if (!dd.dragging && Math.abs(dx) < 4) return;
                    dd.dragging = true;
                    const nextAngle = dd.startAngle + dx * 0.9;
                    dd.currentAngle = nextAngle;
                    if (detailsRotatorRef.current) {
                      detailsRotatorRef.current.style.transform = `rotateY(${nextAngle.toFixed(2)}deg)`;
                    }
                  }}
                  onPointerUp={(e) => {
                    const dd = detailsDragRef.current;
                    if (!dd.active || dd.pointerId !== e.pointerId) return;
                    dd.active = false;
                    try {
                      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
                    } catch {
                      // ignore
                    }
                    if (!dd.dragging) {
                      setDetailsView((v) => (v === 'front' ? 'back' : v === 'back' ? 'side' : 'front'));
                      return;
                    }
                    dd.dragging = false;
                    const normalized = ((dd.currentAngle % 360) + 360) % 360;
                    const showBack = normalized > 90 && normalized < 270;
                    const snapAngle = showBack ? 180 : 0;
                    dd.currentAngle = snapAngle;
                    if (detailsRotatorRef.current) {
                      detailsRotatorRef.current.style.transition = prefersReducedMotion
                        ? 'none'
                        : 'transform 500ms cubic-bezier(0.42, 0, 0.58, 1)';
                      detailsRotatorRef.current.style.transform = `rotateY(${snapAngle}deg)`;
                    }
                    setDetailsView(showBack ? 'back' : detailsView === 'side' ? 'side' : 'front');
                  }}
                >
                  <div ref={detailsRotatorRef} className="showcase-details-inner-3d relative h-full w-full">
                    <div className="showcase-face showcase-face-front flex items-center justify-center">
                      <img
                        src={
                          detailsView === 'side'
                            ? resolveCutoutUrl(activeDress.sideImage, activeDress.frontImage)
                            : resolveCutoutUrl(activeDress.frontImage)
                        }
                        alt={`${activeDress.name} ${detailsView === 'side' ? 'side' : 'front'}`}
                        draggable={false}
                        style={{ filter: DROP_SHADOW_STYLE }}
                        className="h-full w-full object-contain select-none pointer-events-none"
                      />
                    </div>
                    <div className="showcase-face showcase-face-back flex items-center justify-center">
                      <img
                        src={resolveCutoutUrl(activeDress.backImage, activeDress.frontImage)}
                        alt={`${activeDress.name} back`}
                        draggable={false}
                        style={{ filter: DROP_SHADOW_STYLE }}
                        className="h-full w-full object-contain select-none pointer-events-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Front / Back / Side Rotate Toggle Buttons */}
                <div className="flex items-center justify-center gap-2">
                  {(['front', 'back', 'side'] as DetailsView[]).map((view) => (
                    <button
                      key={view}
                      type="button"
                      onClick={() => setDetailsView(view)}
                      className={`min-h-[36px] rounded-md px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] border transition-colors cursor-pointer ${
                        detailsView === view
                          ? 'border-[#1F2937] bg-[#1F2937] text-white'
                          : 'border-[#E8E8E8] bg-white text-[#1F2937] hover:border-[#1F2937]'
                      }`}
                    >
                      {view}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setDetailsView((v) => (v === 'front' ? 'back' : v === 'back' ? 'side' : 'front'))
                    }
                    aria-label="Cycle garment angle"
                    className="min-h-[36px] rounded-md px-2.5 py-1.5 border border-[#E8E8E8] bg-white text-[#1F2937] hover:border-[#1F2937] transition-colors cursor-pointer"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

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

              {/* Fabric */}
              <div className="border-y border-[#E8E8E8] py-3 flex items-center justify-between text-xs">
                <span className="uppercase tracking-[0.14em] text-[#6B7280]">Fabric</span>
                <span className="font-medium text-[#1F2937]">{activeDress.fabric}</span>
              </div>

              {/* Sizes */}
              <div className="space-y-2">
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
                        className={`min-w-[46px] min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold uppercase tracking-wider border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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

              {/* Description */}
              <p className="text-sm leading-relaxed text-[#4B5563]">{activeDress.description}</p>

              {/* Bag Box Inside Details Panel + Buy CTA */}
              <div className="border-t border-[#E8E8E8] pt-4 space-y-4">
                <div className="flex items-center justify-between gap-4 rounded-xl border border-[#E8E8E8] bg-[#FAFAF8] px-4 py-4">
                  <div className="relative flex items-center justify-center pl-2 pt-5 pb-1">
                    <div
                      ref={bagAnchorRef}
                      style={{ width: `${boxWidth}px`, height: `${boxHeight}px` }}
                      className="relative"
                    >
                      <div
                        className="absolute inset-0 transition-opacity duration-150"
                        style={{ opacity: buyAnimPhase === 'playing' || buyAnimPhase === 'packed' ? 0 : 1 }}
                      >
                        <div
                          style={{
                            position: 'absolute',
                            left: 0,
                            top: `-${boxMouthHeight}px`,
                            width: `${boxWidth}px`,
                            height: `${boxHeight + boxMouthHeight}px`,
                            background: 'linear-gradient(180deg, #A48E6F 0%, #BFA988 38%, #CEBA9B 100%)',
                            border: '1.5px solid #A89373',
                            borderRadius: '3px',
                          }}
                        >
                          <svg
                            viewBox="0 0 100 40"
                            style={{
                              position: 'absolute',
                              left: '50%',
                              top: '-22px',
                              width: `${Math.round(boxWidth * 0.56)}px`,
                              height: '30px',
                              marginLeft: `-${Math.round(boxWidth * 0.28)}px`,
                            }}
                            fill="none"
                          >
                            <path d="M16 36 C18 7, 82 7, 84 36" stroke="#6B5A45" strokeWidth="4" strokeLinecap="round" />
                            <circle cx="16" cy="35" r="2.8" fill="#4B3E2F" />
                            <circle cx="84" cy="35" r="2.8" fill="#4B3E2F" />
                          </svg>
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
                        </div>

                        <div
                          style={{
                            position: 'absolute',
                            inset: 0,
                            backgroundColor: '#F4EDE0',
                            backgroundImage: 'linear-gradient(165deg, #FAF6EE 0%, #F2E9D8 56%, #E8DCC6 100%)',
                            border: '1.5px solid #C2B092',
                            borderRadius: '3px',
                          }}
                        >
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
                            }}
                          />
                          <div className="h-full w-full flex flex-col items-center justify-center px-2 text-center select-none">
                            <span
                              style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                              className="text-[26px] sm:text-[30px] font-normal tracking-[0.06em] text-[#1F2937] leading-none"
                            >
                              KD
                            </span>
                            <span className="mt-1 text-[8px] font-medium uppercase tracking-[0.2em] text-[#4B5563]">
                              Outfits By KD
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex-1 min-w-0 space-y-1.5 text-right">
                    <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1F2937]">
                      <ShoppingBag className="h-4 w-4 text-[#1F2937]" />
                      <span className="tabular-nums">Bag ({cartCount})</span>
                    </div>
                    {buyAnimPhase === 'packed' && bagConfirmText ? (
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-[#15803D] inline-flex items-center justify-end gap-1">
                          <Check className="h-3.5 w-3.5 shrink-0" />
                          <span>{bagConfirmText}</span>
                        </p>
                        {pendingWaUrl && (
                          <div>
                            <a
                              href={pendingWaUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#15803D] hover:underline"
                            >
                              Continue on WhatsApp →
                            </a>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#6B7280] leading-snug">
                        {buyAnimPhase === 'playing'
                          ? 'Folding & packing your outfit...'
                          : 'Ready to pack into your boutique bag.'}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-2.5">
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
                    className="w-full min-h-[46px] rounded-lg inline-flex items-center justify-center gap-2 border border-[#E8E8E8] bg-white px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#1F2937] hover:bg-[#F7F7F8] hover:border-[#D1D5DB] transition-colors cursor-pointer"
                  >
                    <MessageCircle className="h-4 w-4 text-[#15803D]" />
                    <span>Order on WhatsApp</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Viewport-Fixed Packing Animation Overlay (Sibling 1 Bag Back z:1 -> Sibling 2 Garment z:2 -> Sibling 3 Opaque Bag Front z:3) */}
      {buyAnimPhase !== 'idle' && activeDress && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[70]">
          <div
            ref={bagShadowRef}
            style={{
              position: 'absolute',
              zIndex: 0,
              opacity: 0,
              borderRadius: '9999px',
              backgroundColor: 'rgba(31, 41, 55, 0.16)',
            }}
          />
          <div
            ref={dressShadowRef}
            style={{
              position: 'absolute',
              zIndex: 0,
              opacity: 0,
              borderRadius: '9999px',
              backgroundColor: 'rgba(31, 41, 55, 0.14)',
            }}
          />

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
            <svg
              ref={handleRef}
              viewBox="0 0 100 40"
              style={{
                position: 'absolute',
                left: '50%',
                top: '-22px',
                width: `${Math.round(boxWidth * 0.56)}px`,
                height: '30px',
                marginLeft: `-${Math.round(boxWidth * 0.28)}px`,
                transformOrigin: 'bottom center',
              }}
              fill="none"
            >
              <path d="M16 36 C18 7, 82 7, 84 36" stroke="#6B5A45" strokeWidth="4" strokeLinecap="round" />
              <path d="M16 36 C18 7, 82 7, 84 36" stroke="#9E896D" strokeWidth="1.4" strokeDasharray="3 4" strokeLinecap="round" />
              <circle cx="16" cy="35" r="2.8" fill="#4B3E2F" />
              <circle cx="84" cy="35" r="2.8" fill="#4B3E2F" />
            </svg>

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

            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'linear-gradient(180deg, #A48E6F 0%, #BFA988 38%, #CEBA9B 100%)',
                border: '1.5px solid #A89373',
                borderRadius: '3px',
              }}
            >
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
            </div>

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

          <div ref={animClipPocketRef} style={{ position: 'absolute', zIndex: 2 }}>
            <div
              ref={animDressRef}
              style={{
                position: 'absolute',
                transformOrigin: 'center center',
                opacity: 0,
              }}
            >
              <div
                ref={foldHalfYRef}
                style={{
                  position: 'relative',
                  width: '100%',
                  height: '100%',
                  transformOrigin: 'center center',
                }}
              >
                <div
                  ref={foldQuarterXRef}
                  style={{
                    position: 'relative',
                    width: '100%',
                    height: '100%',
                    transformOrigin: 'center center',
                  }}
                >
                  <img
                    src={animDressUrl}
                    alt=""
                    draggable={false}
                    style={{ filter: DROP_SHADOW_STYLE }}
                    className="h-full w-full object-contain select-none"
                  />
                </div>
              </div>
            </div>
          </div>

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
            }}
          >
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
              }}
            />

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

            <div className="h-full w-full flex flex-col items-center justify-center px-3 text-center select-none">
              <span
                style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                className="text-[26px] sm:text-[30px] font-normal tracking-[0.06em] text-[#1F2937] leading-none"
              >
                KD
              </span>
              <span className="mt-1 text-[8px] font-medium uppercase tracking-[0.2em] text-[#4B5563]">
                Outfits By KD
              </span>
            </div>
          </div>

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
    </section>
  );
}
