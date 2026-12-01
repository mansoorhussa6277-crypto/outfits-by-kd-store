import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, RotateCcw, ShieldCheck, Truck } from 'lucide-react';
import { motion } from 'motion/react';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../utils/api';
import { hexToRgba, normalizeHeroConfig } from '../utils/themeDefaults';
import { getReturnDays, getReturnPolicyStatement } from '../utils/returnPolicy';
import { Button, ProductCard, ProductImage, RatingStars, Skeleton, Tabs } from '../components/ui/DesignSystem';
import type { BlogPost, HeroSlide, HeroSliderSettings, HomepageSection, Product, Review } from '../types/store';

function CountdownClock({ targetIso }: { targetIso: string }) {
  const [remaining, setRemaining] = useState({ d: 2, h: 14, m: 30, s: 0 });

  useEffect(() => {
    const update = () => {
      const diff = Math.max(0, new Date(targetIso).getTime() - Date.now());
      const d = Math.floor(diff / (1000 * 60 * 60 * 24));
      const h = Math.floor((diff / (1000 * 60 * 60)) % 24);
      const m = Math.floor((diff / (1000 * 60)) % 60);
      const s = Math.floor((diff / 1000) % 60);
      setRemaining({ d, h, m, s });
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [targetIso]);

  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <div className="inline-flex items-center gap-3 font-mono tabular-nums text-sm">
      {[
        { label: 'Days', val: pad(remaining.d) },
        { label: 'Hrs', val: pad(remaining.h) },
        { label: 'Min', val: pad(remaining.m) },
        { label: 'Sec', val: pad(remaining.s) },
      ].map((unit) => (
        <div key={unit.label} className="flex flex-col items-center rounded border border-white/20 bg-white/10 px-3 py-2 min-w-[54px]">
          <span className="text-lg font-semibold text-white">{unit.val}</span>
          <span className="text-[10px] uppercase tracking-wider text-white/75">{unit.label}</span>
        </div>
      ))}
    </div>
  );
}

const HEADING_SIZE_CLASS: Record<HeroSlide['fontSize'], string> = {
  sm: 'text-[clamp(1.65rem,3.3vw,2.75rem)] md:text-[clamp(1.65rem,2.6vw,2.25rem)] lg:text-[clamp(1.9rem,2.8vw,2.5rem)]',
  md: 'text-[clamp(1.9rem,4.1vw,3.4rem)] md:text-[clamp(1.85rem,3vw,2.55rem)] lg:text-[clamp(2.15rem,3.2vw,2.9rem)]',
  lg: 'text-[clamp(2.1rem,5vw,4.25rem)] md:text-[clamp(2rem,3.3vw,2.75rem)] lg:text-[clamp(2.35rem,3.6vw,3.25rem)]',
  xl: 'text-[clamp(2.35rem,5.8vw,4.9rem)] md:text-[clamp(2.15rem,3.5vw,2.95rem)] lg:text-[clamp(2.5rem,3.9vw,3.5rem)]',
};

function HeroBannerSlider({ section, navigate }: { section: HomepageSection; navigate: (to: string) => void }) {
  const { slides, slider } = normalizeHeroConfig(section);
  const visibleSlides = slides.filter((s) => s.visible !== false);
  const activeSlides = visibleSlides.length > 0 ? visibleSlides : slides;
  const [slideIdx, setSlideIdx] = useState(0);
  const [imgLoaded, setImgLoaded] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (slideIdx >= activeSlides.length) {
      setSlideIdx(0);
    }
  }, [activeSlides.length, slideIdx]);

  useEffect(() => {
    if (!slider.autoplay || activeSlides.length <= 1) return;
    const timer = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % activeSlides.length);
    }, Math.max(2000, slider.speedMs));
    return () => clearInterval(timer);
  }, [slider.autoplay, slider.speedMs, activeSlides.length]);

  const current = activeSlides[slideIdx] || activeSlides[0];
  useEffect(() => {
    setImgLoaded(false);
  }, [current?.desktopImage, current?.mobileImage]);

  if (!current) return null;

  const verticalClass =
    current.verticalAlign === 'top'
      ? 'items-start pt-14 sm:pt-20 pb-10 md:pt-8 md:pb-8 lg:pt-10 lg:pb-10'
      : current.verticalAlign === 'bottom'
      ? 'items-end pt-10 pb-14 sm:pb-20 md:pt-8 md:pb-10 lg:pt-10 lg:pb-12'
      : 'items-center py-14 sm:py-20 md:py-8 lg:py-10';

  const alignWrapperClass =
    current.textAlign === 'center'
      ? 'items-center text-center mx-auto'
      : current.textAlign === 'right'
      ? 'items-center text-center lg:items-end lg:text-right mx-auto lg:ml-auto lg:mr-0'
      : 'items-center text-center lg:items-start lg:text-left mx-auto lg:mx-0';

  const buttonRowAlign =
    current.textAlign === 'center'
      ? 'justify-center'
      : current.textAlign === 'right'
      ? 'justify-center lg:justify-end'
      : 'justify-center lg:justify-start';

  const desktopSrc = current.desktopImage || '/src/assets/images/hero_atelier_campaign_1796040730277.jpg';
  const mobileSrc = current.mobileImage || desktopSrc;

  return (
    <div className="w-full md:mx-auto md:max-w-[1280px] md:px-[24px] md:pt-4 lg:pt-6">
      <section
        style={
          {
            ['--hero-h-mobile' as any]: `${slider.heightMobileVh}svh`,
          } as React.CSSProperties
        }
        className={`relative w-full overflow-hidden bg-[#18181B] min-h-[var(--hero-h-mobile)] md:min-h-0 md:h-[380px] lg:h-[480px] md:rounded-[14px] md:shadow-sm flex ${verticalClass} select-none`}
        onTouchStart={(e) => {
          touchStartX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null || activeSlides.length <= 1) return;
          const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
          const delta = endX - touchStartX.current;
          touchStartX.current = null;
          if (Math.abs(delta) > 40) {
            setSlideIdx((prev) => (delta < 0 ? (prev + 1) % activeSlides.length : (prev - 1 + activeSlides.length) % activeSlides.length));
          }
        }}
      >
        {!imgLoaded && <div className="absolute inset-0 bg-[#27272A] animate-pulse" aria-hidden="true" />}
        <picture className="absolute inset-0 h-full w-full">
          <source media="(max-width: 767px)" srcSet={mobileSrc} />
          <img
            ref={(el) => {
              if (el && el.complete && el.naturalWidth > 0 && !imgLoaded) {
                setImgLoaded(true);
              }
            }}
            src={desktopSrc}
            alt={current.heading || section.title}
            referrerPolicy="no-referrer"
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgLoaded(true)}
            style={current.fit === 'cover' ? { objectPosition: `${current.focalX}% ${current.focalY}%` } : undefined}
            className={`h-full w-full hero-desktop-tablet-img ${current.fit === 'contain' ? 'object-contain bg-[#18181B]' : 'object-cover'} transition-opacity duration-500 ease-out ${
              imgLoaded ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </picture>

        {/* Customizable readable dark overlay */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ backgroundColor: hexToRgba(current.overlayColor, current.overlayOpacity) }}
        />
        <div className="hidden md:block absolute inset-0 pointer-events-none bg-gradient-to-t from-black/40 via-black/15 to-black/15" />

        {/* Slide Content */}
        <div className="relative z-10 mx-auto w-full max-w-[1280px] px-5 sm:px-8 md:px-16">
          <motion.div
            key={current.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: 'easeOut' }}
            className={`flex flex-col gap-3 sm:gap-4 max-w-2xl ${alignWrapperClass}`}
            style={{ color: current.textColor || '#FFFFFF' }}
          >
            {current.eyebrow && (
              <p className="text-[11px] sm:text-xs font-medium uppercase tracking-[0.2em] opacity-85">
                {current.eyebrow}
              </p>
            )}
            <h1
              className={`font-display ${HEADING_SIZE_CLASS[current.fontSize || 'lg']} font-semibold leading-[1.08] tracking-tight [text-wrap:balance]`}
            >
              {current.heading}
            </h1>
            {current.subheading && (
              <p className="text-[clamp(0.92rem,1.35vw,1.08rem)] opacity-90 max-w-xl leading-relaxed">
                {current.subheading}
              </p>
            )}
            <div className={`flex flex-wrap items-center gap-3 pt-1.5 ${buttonRowAlign}`}>
              {current.buttonText && (
                <Button
                  size="lg"
                  className="px-8 shadow-lg transition-transform duration-200 hover:-translate-y-0.5"
                  onClick={() => navigate(current.buttonLink || '/collections/all')}
                >
                  <span>{current.buttonText}</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              )}
              {current.secondaryText && (
                <button
                  type="button"
                  onClick={() => navigate(current.secondaryLink || '/collections/new-arrivals')}
                  className="px-5 py-3 text-sm font-medium border border-white/45 rounded-md bg-black/25 backdrop-blur-[2px] hover:bg-white/15 transition-all duration-200 cursor-pointer"
                  style={{ color: current.textColor || '#FFFFFF' }}
                >
                  {current.secondaryText}
                </button>
              )}
            </div>
          </motion.div>
        </div>

        {/* Slider Arrows */}
        {slider.showArrows && activeSlides.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous banner slide"
              onClick={() => setSlideIdx((prev) => (prev - 1 + activeSlides.length) % activeSlides.length)}
              className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 h-10 w-10 items-center justify-center rounded-full bg-black/40 border border-white/25 text-white hover:bg-black/65 transition-all duration-200 cursor-pointer"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label="Next banner slide"
              onClick={() => setSlideIdx((prev) => (prev + 1) % activeSlides.length)}
              className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 h-10 w-10 items-center justify-center rounded-full bg-black/40 border border-white/25 text-white hover:bg-black/65 transition-all duration-200 cursor-pointer"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}

        {/* Slider Dots */}
        {slider.showDots && activeSlides.length > 1 && (
          <div className="absolute bottom-4 inset-x-0 z-20 flex items-center justify-center gap-2">
            {activeSlides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Go to slide ${idx + 1}`}
                onClick={() => setSlideIdx(idx)}
                className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                  idx === slideIdx ? 'w-7 bg-white' : 'w-2 bg-white/45 hover:bg-white/75'
                }`}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function HomePage() {
  const { homepageSections, collections, settings, navigate, showToast } = useStore();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{
    featuredProducts: Product[];
    newArrivals: Product[];
    bestSellers: Product[];
    reviews: Array<Review & { product_slug?: string }>;
    blogPosts: BlogPost[];
  }>({
    featuredProducts: [],
    newArrivals: [],
    bestSellers: [],
    reviews: [],
    blogPosts: [],
  });
  const [catalogTab, setCatalogTab] = useState<'new' | 'best'>('new');
  const [newsletterEmail, setNewsletterEmail] = useState('');

  useEffect(() => {
    apiFetch<any>('/api/home')
      .then((res) => setData(res))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail) return;
    try {
      const res = await apiFetch<{ message: string }>('/api/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email: newsletterEmail }),
      });
      showToast(res.message, 'success');
      setNewsletterEmail('');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  if (loading) {
    return (
      <div className="space-y-12 md:space-y-[40px] lg:space-y-[56px] pb-16">
        <div className="w-full md:mx-auto md:max-w-[1280px] md:px-[24px] md:pt-4 lg:pt-6">
          <Skeleton className="min-h-[70svh] md:min-h-0 md:h-[380px] lg:h-[480px] w-full rounded-none md:rounded-[14px]" />
        </div>
        <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 grid grid-cols-2 lg:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="aspect-[3/4] w-full" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-16 md:space-y-[40px] lg:space-y-[56px] pb-20 md:pb-[48px] lg:pb-[64px]">
      {homepageSections.map((section) => {
        if (!section.is_visible) return null;

        switch (section.type) {
          case 'hero':
            return <HeroBannerSlider key={section.id} section={section} navigate={navigate} />;

          case 'collections':
            return (
              <section key={section.id} className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 space-y-6 md:space-y-8">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E4E1DA] pb-4 md:flex-col md:items-center md:text-center md:border-b-0 md:pb-1 md:gap-3">
                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#18181B]">{section.title}</h2>
                    <span className="hidden md:block mx-auto mt-2.5 h-[2px] w-12 rounded-full bg-[#14452F]" aria-hidden="true" />
                    <p className="text-sm text-[#52525B] mt-1 md:mt-2.5">{section.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/collections/all')}
                    className="text-xs font-semibold uppercase tracking-[0.1em] text-[#14452F] hover:underline underline-offset-4 whitespace-nowrap cursor-pointer transition-colors duration-200"
                  >
                    View All Collections →
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-5 md:grid-cols-4 md:gap-[12px] md:mx-auto md:max-w-[720px] lg:gap-[16px] lg:max-w-[880px]">
                  {collections
                    .filter((c) => c.slug !== 'all' && c.slug !== 'new-arrivals')
                    .slice(0, 4)
                    .map((col) => (
                      <button
                        key={col.id}
                        type="button"
                        onClick={() => navigate(`/collections/${col.slug}`)}
                        className="group relative aspect-[3/4] w-full overflow-hidden rounded-md border border-[#E4E1DA] text-left cursor-pointer transition-all duration-300 ease-out md:hover:-translate-y-1 md:hover:shadow-md"
                      >
                        <ProductImage
                          src={col.image}
                          alt={col.title}
                          objectPosition="50% 25%"
                          className="h-full w-full"
                          imgClassName="collection-desktop-tablet-img transition-transform duration-500 ease-out group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                        <div className="absolute bottom-2.5 left-2.5 right-2.5 sm:bottom-3.5 sm:left-3.5 sm:right-3.5">
                          <p className="font-display text-sm sm:text-base lg:text-lg font-medium text-white leading-tight">{col.title}</p>
                          <p className="text-[11px] text-white/75 mt-0.5 line-clamp-1">{col.description}</p>
                        </div>
                      </button>
                    ))}
                </div>
              </section>
            );

          case 'featured_products':
            return (
              <section key={section.id} className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 space-y-6 md:space-y-8">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E4E1DA] pb-4 md:flex-col md:items-center md:text-center md:border-b-0 md:pb-1 md:gap-3">
                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#18181B]">{section.title}</h2>
                    <span className="hidden md:block mx-auto mt-2.5 h-[2px] w-12 rounded-full bg-[#14452F]" aria-hidden="true" />
                    <p className="text-sm text-[#52525B] mt-1 md:mt-2.5">{section.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/collections/all')}
                    className="text-xs font-semibold uppercase tracking-[0.1em] text-[#14452F] hover:underline underline-offset-4 whitespace-nowrap cursor-pointer transition-colors duration-200"
                  >
                    Shop All Pieces →
                  </button>
                </div>
                {data.featuredProducts.length === 0 ? (
                  <div className="rounded-lg border border-[#E4E1DA] bg-white p-8 text-center text-sm text-[#52525B]">
                    New seasonal pieces are being added soon.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-7">
                    {data.featuredProducts.slice(0, 4).map((product) => (
                      <ProductCard key={product.id} product={product} />
                    ))}
                  </div>
                )}
              </section>
            );

          case 'sale_banner':
            return (
              <section key={section.id} className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
                <div className="rounded-lg bg-[#14452F] px-6 py-10 sm:px-12 sm:py-12 text-white flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
                  <div className="space-y-2.5 max-w-xl">
                    <p className="text-xs uppercase tracking-[0.14em] text-white/75">Seasonal Archive · Code WELCOME10</p>
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold [text-wrap:balance]">{section.title}</h2>
                    <p className="text-sm text-white/85 leading-relaxed">{section.subtitle}</p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
                    {section.content?.saleEndsAt && <CountdownClock targetIso={section.content.saleEndsAt} />}
                    <Button
                      variant="secondary"
                      size="lg"
                      onClick={() => navigate(section.content?.ctaUrl || '/collections/under-8000')}
                    >
                      {section.content?.ctaText || 'Shop Seasonal Edit'}
                    </Button>
                  </div>
                </div>
              </section>
            );

          case 'new_arrivals':
            return (
              <section key={section.id} className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 space-y-6 md:space-y-8">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E4E1DA] pb-4 md:flex-col md:items-center md:text-center md:border-b-0 md:pb-1 md:gap-3">
                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#18181B]">{section.title}</h2>
                    <span className="hidden md:block mx-auto mt-2.5 h-[2px] w-12 rounded-full bg-[#14452F]" aria-hidden="true" />
                    <p className="text-sm text-[#52525B] mt-1 md:mt-2.5">{section.subtitle}</p>
                  </div>
                  <Tabs
                    tabs={[
                      { id: 'new', label: 'New Arrivals' },
                      { id: 'best', label: 'Best Sellers' },
                    ]}
                    active={catalogTab}
                    onChange={(id) => setCatalogTab(id as 'new' | 'best')}
                  />
                </div>
                {(catalogTab === 'new' ? data.newArrivals : data.bestSellers).length === 0 ? (
                  <div className="rounded-lg border border-[#E4E1DA] bg-white p-8 text-center text-sm text-[#52525B]">
                    No products available in this section yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-7">
                    {(catalogTab === 'new' ? data.newArrivals : data.bestSellers).slice(0, 4).map((product) => (
                      <ProductCard key={product.id} product={product} />
                    ))}
                  </div>
                )}
              </section>
            );

          case 'best_sellers':
            return (
              <section key={section.id} className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 space-y-6 md:space-y-8">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E4E1DA] pb-4 md:flex-col md:items-center md:text-center md:border-b-0 md:pb-1 md:gap-3">
                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#18181B]">{section.title}</h2>
                    <span className="hidden md:block mx-auto mt-2.5 h-[2px] w-12 rounded-full bg-[#14452F]" aria-hidden="true" />
                    <p className="text-sm text-[#52525B] mt-1 md:mt-2.5">{section.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/collections/all?sort=best_selling')}
                    className="text-xs font-semibold uppercase tracking-[0.1em] text-[#14452F] hover:underline underline-offset-4 whitespace-nowrap cursor-pointer transition-colors duration-200"
                  >
                    Shop Best Sellers →
                  </button>
                </div>
                {data.bestSellers.length === 0 ? (
                  <div className="rounded-lg border border-[#E4E1DA] bg-white p-8 text-center text-sm text-[#52525B]">
                    Best sellers will appear here as orders arrive.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-7">
                    {data.bestSellers.slice(0, Number(section.content?.limit || 4)).map((product) => (
                      <ProductCard key={product.id} product={product} />
                    ))}
                  </div>
                )}
              </section>
            );

          case 'trust_badges':
            return (
              <section key={section.id} className="border-y border-[#E4E1DA] bg-[#F2F0EB]">
                <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-3 gap-8">
                  {[
                    {
                      icon: Truck,
                      title: 'All Pakistan Delivery',
                      desc: 'Delivery all over Pakistan. Free nationwide delivery over Rs. 5,000.',
                    },
                    {
                      icon: RotateCcw,
                      title: `${getReturnDays(settings)}-Day Easy Returns`,
                      desc: getReturnPolicyStatement(getReturnDays(settings)),
                    },
                    {
                      icon: ShieldCheck,
                      title: 'Verified Craftsmanship',
                      desc: 'Quality fabric, careful stitching, and a comfortable fit for every day.',
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div key={item.title} className="flex items-start gap-3.5">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-[#D6D2C9] bg-[#FAF9F6] text-[#14452F]">
                          <Icon className="h-5 w-5" />
                        </div>
                        <div>
                          <h3 className="text-sm font-semibold text-[#18181B]">{item.title}</h3>
                          <p className="mt-1 text-xs leading-relaxed text-[#52525B]">{item.desc}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );

          case 'reviews':
            return (
              <section key={section.id} className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 space-y-10">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
                  <div className="lg:col-span-7 space-y-5">
                    <div className="border-b border-[#E4E1DA] pb-3 md:border-b-0 md:pb-1 md:text-center">
                      <h2 className="font-display text-2xl font-semibold text-[#18181B]">{section.title}</h2>
                      <span className="hidden md:block mx-auto mt-2.5 h-[2px] w-12 rounded-full bg-[#14452F]" aria-hidden="true" />
                      <p className="text-sm text-[#52525B] mt-1 md:mt-2.5">{section.subtitle}</p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {data.reviews.slice(0, 4).map((rev) => (
                        <div key={rev.id} className="rounded-md border border-[#E4E1DA] bg-white p-5 space-y-2.5 md:transition-all md:duration-200 md:hover:-translate-y-0.5 md:hover:shadow-sm">
                          <RatingStars rating={rev.rating} />
                          <p className="text-sm font-semibold text-[#18181B]">{rev.title || rev.product_title}</p>
                          <p className="text-xs leading-relaxed text-[#52525B]">{rev.body}</p>
                          <div className="pt-1 flex items-center justify-between text-[11px] text-[#71717A]">
                            <span>{rev.author_name}</span>
                            {rev.verified_purchase ? <span className="text-[#14452F] font-medium">Verified Buyer</span> : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Journal Highlights */}
                  <div className="lg:col-span-5 space-y-5">
                    <div className="flex items-end justify-between border-b border-[#E4E1DA] pb-3 md:flex-col md:items-center md:text-center md:border-b-0 md:pb-1 md:gap-2">
                      <div>
                        <h2 className="font-display text-2xl font-semibold text-[#18181B]">Atelier Journal</h2>
                        <span className="hidden md:block mx-auto mt-2.5 h-[2px] w-12 rounded-full bg-[#14452F]" aria-hidden="true" />
                        <p className="text-sm text-[#52525B] mt-1 md:mt-2.5">Material notes & craft stories.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate('/blog')}
                        className="text-xs font-semibold text-[#14452F] hover:underline underline-offset-4 cursor-pointer transition-colors duration-200"
                      >
                        Read All →
                      </button>
                    </div>
                    <div className="space-y-4">
                      {data.blogPosts.slice(0, 2).map((post) => (
                        <button
                          key={post.id}
                          type="button"
                          onClick={() => navigate(`/blog/${post.slug}`)}
                          className="group flex gap-4 rounded-md border border-[#E4E1DA] bg-white p-3 text-left hover:border-[#18181B] md:transition-all md:duration-200 md:hover:-translate-y-0.5 md:hover:shadow-sm w-full cursor-pointer"
                        >
                          <ProductImage src={post.cover_image} alt={post.title} className="h-20 w-24 rounded shrink-0" />
                          <div className="min-w-0 space-y-1">
                            <p className="text-[11px] uppercase tracking-wider text-[#71717A]">{post.author}</p>
                            <h3 className="text-sm font-semibold text-[#18181B] group-hover:text-[#14452F] line-clamp-2 transition-colors duration-200">
                              {post.title}
                            </h3>
                            <p className="text-xs text-[#52525B] line-clamp-1">{post.excerpt}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            );

          case 'newsletter':
            return (
              <section key={section.id} className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8">
                <div className="rounded-lg border border-[#E4E1DA] bg-[#F2F0EB] px-6 py-10 sm:px-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                  <div className="max-w-lg space-y-1.5">
                    <h2 className="font-display text-2xl font-semibold text-[#18181B]">{section.title}</h2>
                    <p className="text-sm text-[#52525B]">{section.subtitle}</p>
                  </div>
                  <form onSubmit={handleNewsletter} className="flex flex-col sm:flex-row w-full md:w-auto gap-2">
                    <input
                      type="email"
                      required
                      value={newsletterEmail}
                      onChange={(e) => setNewsletterEmail(e.target.value)}
                      placeholder="Enter your email"
                      className="flex-1 md:w-72 rounded-md border border-[#D6D2C9] bg-white px-4 py-2.5 text-sm focus:border-[#14452F] focus:outline-none"
                    />
                    <Button type="submit">Join Dispatch</Button>
                  </form>
                </div>
              </section>
            );

          default:
            return null;
        }
      })}
    </div>
  );
}
