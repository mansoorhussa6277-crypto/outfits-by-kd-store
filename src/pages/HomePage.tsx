import React, { useEffect, useState } from 'react';
import { ArrowRight, RotateCcw, ShieldCheck, Truck, Wallet } from 'lucide-react';
import { motion } from 'motion/react';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../utils/api';
import { Button, ProductCard, ProductImage, RatingStars, Skeleton, Tabs } from '../components/ui/DesignSystem';
import type { BlogPost, Product, Review } from '../types/store';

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

export function HomePage() {
  const { homepageSections, collections, navigate, showToast } = useStore();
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
      <div className="space-y-12 pb-16">
        <Skeleton className="min-h-[70svh] lg:min-h-[88svh] w-full rounded-none" />
        <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 grid grid-cols-2 lg:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="aspect-[4/3] w-full" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-16 pb-20">
      {homepageSections.map((section) => {
        if (!section.is_visible) return null;

        switch (section.type) {
          case 'hero':
            return (
              <section key={section.id} className="relative w-full overflow-hidden bg-[#18181B] min-h-[70svh] lg:min-h-[88svh] flex items-center">
                <img
                  src={section.content?.image || '/src/assets/images/hero_atelier_campaign_1796040730277.jpg'}
                  alt={section.title}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 h-full w-full object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/45 to-black/30 lg:bg-gradient-to-r lg:from-black/80 lg:via-black/45 lg:to-black/20" />
                <div className="relative z-10 mx-auto w-full max-w-[1360px] px-5 sm:px-8 lg:px-12 py-14 sm:py-20">
                  <motion.div
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, ease: 'easeOut' }}
                    className="flex flex-col items-center text-center lg:items-start lg:text-left gap-4 sm:gap-5 max-w-2xl mx-auto lg:mx-0"
                  >
                    {section.content?.eyebrow && (
                      <p className="text-[11px] sm:text-xs font-medium uppercase tracking-[0.2em] text-white/85">
                        {section.content.eyebrow}
                      </p>
                    )}
                    <h1 className="font-display text-[clamp(2.1rem,5vw,4.25rem)] font-semibold text-white leading-[1.08] tracking-tight [text-wrap:balance]">
                      {section.title}
                    </h1>
                    {section.subtitle && (
                      <p className="text-[clamp(0.95rem,1.4vw,1.125rem)] text-white/90 max-w-xl leading-relaxed">
                        {section.subtitle}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-2">
                      <Button
                        size="lg"
                        className="px-8 shadow-lg"
                        onClick={() => navigate(section.content?.ctaUrl || '/collections/all')}
                      >
                        <span>{section.content?.ctaText || 'Shop Now'}</span>
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                      {section.content?.secondaryText && (
                        <button
                          type="button"
                          onClick={() => navigate(section.content?.secondaryUrl || '/collections/new-arrivals')}
                          className="px-5 py-3 text-sm font-medium text-white border border-white/45 rounded-md bg-black/20 backdrop-blur-[2px] hover:bg-white/15 transition-colors cursor-pointer"
                        >
                          {section.content.secondaryText}
                        </button>
                      )}
                    </div>
                  </motion.div>
                </div>
              </section>
            );

          case 'collections':
            return (
              <section key={section.id} className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E4E1DA] pb-4">
                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#18181B]">{section.title}</h2>
                    <p className="text-sm text-[#52525B] mt-1">{section.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/collections/all')}
                    className="text-xs font-semibold uppercase tracking-[0.1em] text-[#14452F] hover:underline underline-offset-4 whitespace-nowrap cursor-pointer"
                  >
                    View All Collections →
                  </button>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
                  {collections
                    .filter((c) => c.slug !== 'all' && c.slug !== 'new-arrivals')
                    .slice(0, 4)
                    .map((col) => (
                      <button
                        key={col.id}
                        type="button"
                        onClick={() => navigate(`/collections/${col.slug}`)}
                        className="group relative aspect-[4/3] overflow-hidden rounded-md border border-[#E4E1DA] text-left cursor-pointer"
                      >
                        <ProductImage src={col.image} alt={col.title} className="h-full w-full transition-transform duration-300 group-hover:scale-105" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                        <div className="absolute bottom-2.5 left-2.5 right-2.5 sm:bottom-3.5 sm:left-3.5 sm:right-3.5">
                          <p className="font-display text-sm sm:text-lg font-medium text-white leading-tight">{col.title}</p>
                          <p className="text-[11px] text-white/75 mt-0.5 line-clamp-1">{col.description}</p>
                        </div>
                      </button>
                    ))}
                </div>
              </section>
            );

          case 'featured_products':
            return (
              <section key={section.id} className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E4E1DA] pb-4">
                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#18181B]">{section.title}</h2>
                    <p className="text-sm text-[#52525B] mt-1">{section.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/collections/all')}
                    className="text-xs font-semibold uppercase tracking-[0.1em] text-[#14452F] hover:underline underline-offset-4 whitespace-nowrap cursor-pointer"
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
              <section key={section.id} className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E4E1DA] pb-4">
                  <div>
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#18181B]">{section.title}</h2>
                    <p className="text-sm text-[#52525B] mt-1">{section.subtitle}</p>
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

          case 'trust_badges':
            return (
              <section key={section.id} className="border-y border-[#E4E1DA] bg-[#F2F0EB]">
                <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
                  {[
                    {
                      icon: Wallet,
                      title: 'Cash on Delivery',
                      desc: 'Pay at your doorstep in every Pakistani city via Leopards, TCS & Trax.',
                    },
                    {
                      icon: Truck,
                      title: 'Express Dispatch',
                      desc: 'Same-day dispatch from Lahore. Free nationwide delivery over Rs. 5,000.',
                    },
                    {
                      icon: RotateCcw,
                      title: '14-Day Easy Returns',
                      desc: 'Instant size exchange or IBFT / JazzCash refund via Order Tracking.',
                    },
                    {
                      icon: ShieldCheck,
                      title: 'Verified Craftsmanship',
                      desc: 'Pre-shrunk Egyptian cotton, European flax, and full-grain leather.',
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
                    <div className="border-b border-[#E4E1DA] pb-3">
                      <h2 className="font-display text-2xl font-semibold text-[#18181B]">{section.title}</h2>
                      <p className="text-sm text-[#52525B] mt-1">{section.subtitle}</p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {data.reviews.slice(0, 4).map((rev) => (
                        <div key={rev.id} className="rounded-md border border-[#E4E1DA] bg-white p-5 space-y-2.5">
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
                    <div className="flex items-end justify-between border-b border-[#E4E1DA] pb-3">
                      <div>
                        <h2 className="font-display text-2xl font-semibold text-[#18181B]">Atelier Journal</h2>
                        <p className="text-sm text-[#52525B] mt-1">Material notes & craft stories.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate('/blog')}
                        className="text-xs font-semibold text-[#14452F] hover:underline cursor-pointer"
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
                          className="group flex gap-4 rounded-md border border-[#E4E1DA] bg-white p-3 text-left hover:border-[#18181B] transition-colors w-full cursor-pointer"
                        >
                          <ProductImage src={post.cover_image} alt={post.title} className="h-20 w-24 rounded shrink-0" />
                          <div className="min-w-0 space-y-1">
                            <p className="text-[11px] uppercase tracking-wider text-[#71717A]">{post.author}</p>
                            <h3 className="text-sm font-semibold text-[#18181B] group-hover:text-[#14452F] line-clamp-2">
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
