import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Eye,
  EyeOff,
  GripVertical,
  Monitor,
  Plus,
  RotateCcw,
  Save,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiFetch } from '../../utils/api';
import {
  compressFileToWebP,
  createDefaultHeroSlide,
  DEFAULT_HERO_IMAGE,
  DEFAULT_HERO_SLIDER,
  hexToRgba,
  normalizeHeroConfig,
} from '../../utils/themeDefaults';
import { Button, Input } from '../ui/DesignSystem';
import type { AnnouncementConfig, HeroSlide, HeroSliderSettings } from '../../types/store';

interface ThemeCustomizerProps {
  contentData: {
    sections: any[];
    pages: any[];
    posts: any[];
    menus: any[];
    menuItems: any[];
    announcementMessages?: string[];
    announcementConfig?: AnnouncementConfig;
    bgImage?: string;
  };
  setContentData: React.Dispatch<React.SetStateAction<any>>;
  settings: any;
  uploadGalleryPhoto: (file: File) => Promise<string>;
  uploadDataUrl: (dataUrl: string) => Promise<string>;
  refreshBootstrap: () => Promise<void>;
  loadTab: () => void;
  showToast: (msg: string, tone?: 'neutral' | 'success' | 'error') => void;
}

const SECTION_LABELS: Record<string, string> = {
  hero: 'Hero Banner Slider',
  collections: 'Featured Collections',
  featured_products: 'Featured Products',
  sale_banner: 'Seasonal Sale Banner',
  new_arrivals: 'New Arrivals',
  best_sellers: 'Best Sellers',
  trust_badges: 'Studio Trust Badges',
  reviews: 'Reviews & Journal',
  newsletter: 'Newsletter Dispatch',
};

export function ThemeCustomizer({
  contentData,
  setContentData,
  settings,
  uploadGalleryPhoto,
  uploadDataUrl,
  refreshBootstrap,
  loadTab,
  showToast,
}: ThemeCustomizerProps) {
  const heroIdx = contentData.sections.findIndex((s: any) => s.type === 'hero');
  const heroSec = heroIdx >= 0 ? contentData.sections[heroIdx] : null;
  const normalizedHero = normalizeHeroConfig(heroSec);

  const [slides, setSlides] = useState<HeroSlide[]>(normalizedHero.slides);
  const [sliderSettings, setSliderSettings] = useState<HeroSliderSettings>(normalizedHero.slider);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [previewSlideIdx, setPreviewSlideIdx] = useState(0);
  const [activePanel, setActivePanel] = useState<'banner' | 'sections' | 'announcement' | 'footer'>('banner');

  const [annMessages, setAnnMessages] = useState<string[]>(
    contentData.announcementMessages?.length
      ? contentData.announcementMessages
      : settings?.announcement_messages || ['Complimentary express delivery across Pakistan on orders above Rs. 5,000']
  );
  const [annConfig, setAnnConfig] = useState<AnnouncementConfig>(
    contentData.announcementConfig ||
      settings?.announcement_config || { enabled: true, bg_color: '#18181B', text_color: '#FAF9F6' }
  );

  const [menuItemsLocal, setMenuItemsLocal] = useState<any[]>(contentData.menuItems || []);
  const [selectedFooterHandle, setSelectedFooterHandle] = useState<'footer_shop' | 'footer_help'>('footer_shop');
  const [newPost, setNewPost] = useState({ title: '', excerpt: '', content: '' });

  const [savingAll, setSavingAll] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState<'desktop' | 'mobile' | 'bg' | null>(null);
  const [dragSlideIdx, setDragSlideIdx] = useState<number | null>(null);
  const [dragSectionIdx, setDragSectionIdx] = useState<number | null>(null);
  const [dragMenuIdx, setDragMenuIdx] = useState<number | null>(null);

  const desktopInputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  // Sync local copies when server contentData reloads
  useEffect(() => {
    const hero = contentData.sections.find((s: any) => s.type === 'hero');
    const norm = normalizeHeroConfig(hero);
    setSlides(norm.slides);
    setSliderSettings(norm.slider);
    setMenuItemsLocal(contentData.menuItems || []);
    if (contentData.announcementMessages) setAnnMessages(contentData.announcementMessages);
    if (contentData.announcementConfig) setAnnConfig(contentData.announcementConfig);
  }, [contentData]);

  useEffect(() => {
    if (activeSlideIdx >= slides.length && slides.length > 0) {
      setActiveSlideIdx(slides.length - 1);
    }
  }, [slides.length, activeSlideIdx]);

  const currentSlide = slides[activeSlideIdx] || slides[0];

  const syncHeroIntoSections = (nextSlides: HeroSlide[], nextSlider: HeroSliderSettings) => {
    if (heroIdx < 0) return contentData.sections;
    const primary = nextSlides.find((s) => s.visible) || nextSlides[0];
    const copy = [...contentData.sections];
    copy[heroIdx] = {
      ...copy[heroIdx],
      title: primary?.heading || copy[heroIdx].title,
      subtitle: primary?.subheading || copy[heroIdx].subtitle,
      content: {
        ...(copy[heroIdx].content || {}),
        image: primary?.desktopImage || DEFAULT_HERO_IMAGE,
        eyebrow: primary?.eyebrow || '',
        ctaText: primary?.buttonText || 'Shop Now',
        ctaUrl: primary?.buttonLink || '/collections/all',
        secondaryText: primary?.secondaryText || '',
        secondaryUrl: primary?.secondaryLink || '/collections/new-arrivals',
        slides: nextSlides,
        slider: nextSlider,
      },
    };
    setContentData((prev: any) => ({ ...prev, sections: copy }));
    return copy;
  };

  const updateSlide = (patch: Partial<HeroSlide>) => {
    const next = slides.map((s, idx) => (idx === activeSlideIdx ? { ...s, ...patch } : s));
    setSlides(next);
    syncHeroIntoSections(next, sliderSettings);
  };

  const updateSliderSettings = (patch: Partial<HeroSliderSettings>) => {
    const next = { ...sliderSettings, ...patch };
    setSliderSettings(next);
    syncHeroIntoSections(slides, next);
  };

  const handleSlideImageUpload = async (file: File, target: 'desktop' | 'mobile') => {
    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file.', 'error');
      return;
    }
    setUploadingTarget(target);
    try {
      const compressed = await compressFileToWebP(file, {
        maxWidth: target === 'desktop' ? 1920 : 1000,
        maxHeight: target === 'desktop' ? 1200 : 1400,
        maxBytes: target === 'desktop' ? 1100 * 1024 : 550 * 1024,
      });
      const url = await uploadDataUrl(compressed.dataUrl);
      if (target === 'desktop') {
        updateSlide({
          desktopImage: url,
          mobileImage: currentSlide.mobileImage === currentSlide.desktopImage ? url : currentSlide.mobileImage,
        });
      } else {
        updateSlide({ mobileImage: url });
      }
      setPreviewSlideIdx(activeSlideIdx);
      showToast(`${target === 'desktop' ? 'Desktop' : 'Mobile'} banner image uploaded (WebP)`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Failed to upload banner image', 'error');
    } finally {
      setUploadingTarget(null);
    }
  };

  const handleSaveAll = async (sectionsOverride?: any[]) => {
    setSavingAll(true);
    try {
      const sectionsToSave = sectionsOverride || syncHeroIntoSections(slides, sliderSettings);
      await apiFetch('/api/admin/homepage-sections', {
        method: 'PUT',
        authScope: 'admin',
        body: JSON.stringify({ sections: sectionsToSave }),
      });

      await apiFetch('/api/admin/announcement-bar', {
        method: 'PATCH',
        authScope: 'admin',
        body: JSON.stringify({
          messages: annMessages.map((m) => m.trim()).filter(Boolean),
          config: annConfig,
        }),
      });

      const footerShopMenu = contentData.menus.find((m: any) => m.handle === 'footer_shop');
      const footerHelpMenu = contentData.menus.find((m: any) => m.handle === 'footer_help');
      for (const m of [footerShopMenu, footerHelpMenu].filter(Boolean)) {
        const items = menuItemsLocal
          .filter((it) => it.menu_id === m.id)
          .map((it) => ({
            label: it.label,
            url: it.url,
            is_visible: it.is_visible === 0 ? 0 : 1,
          }));
        await apiFetch(`/api/admin/menus/${m.id}/items`, {
          method: 'PUT',
          authScope: 'admin',
          body: JSON.stringify({ items }),
        });
      }

      await refreshBootstrap();
      showToast('Theme customizer saved & published live!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Failed to save theme changes', 'error');
    } finally {
      setSavingAll(false);
    }
  };

  const handleResetDefaults = async () => {
    const defaultSlides = [createDefaultHeroSlide({ id: 'slide-1' })];
    const defaultSlider = { ...DEFAULT_HERO_SLIDER };
    setSlides(defaultSlides);
    setSliderSettings(defaultSlider);
    setActiveSlideIdx(0);
    setPreviewSlideIdx(0);
    setAnnConfig({ enabled: true, bg_color: '#18181B', text_color: '#FAF9F6' });
    const updated = syncHeroIntoSections(defaultSlides, defaultSlider);
    setResetConfirmOpen(false);
    await handleSaveAll(updated);
  };

  const activeFooterMenu = contentData.menus.find((m: any) => m.handle === selectedFooterHandle);
  const footerMenuItems = activeFooterMenu ? menuItemsLocal.filter((it) => it.menu_id === activeFooterMenu.id) : [];

  const updateFooterItemsForMenu = (menuId: number, nextMenuItems: any[]) => {
    const others = menuItemsLocal.filter((it) => it.menu_id !== menuId);
    setMenuItemsLocal([...others, ...nextMenuItems]);
  };

  // Live Preview computations
  const visiblePreviewSlides = slides.filter((s) => s.visible !== false);
  const previewSlides = visiblePreviewSlides.length > 0 ? visiblePreviewSlides : slides;
  const previewSlide = previewSlides[previewSlideIdx % Math.max(1, previewSlides.length)] || currentSlide;
  const previewImg =
    previewDevice === 'mobile'
      ? previewSlide?.mobileImage || previewSlide?.desktopImage || DEFAULT_HERO_IMAGE
      : previewSlide?.desktopImage || DEFAULT_HERO_IMAGE;
  const previewHeightPx =
    previewDevice === 'mobile'
      ? Math.round((sliderSettings.heightMobileVh / 100) * 440)
      : Math.round((sliderSettings.heightDesktopVh / 100) * 340);

  return (
    <div className="space-y-6">
      {/* Sticky Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E4E1DA] bg-white p-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#18181B]">Theme Customizer</h1>
          <p className="text-xs text-[#71717A]">
            Customize hero banner slides, responsive heights, announcement bar, homepage sections, and footer links with live preview.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setResetConfirmOpen((v) => !v)}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset to Default</span>
          </Button>
          <Button type="button" size="sm" disabled={savingAll} onClick={() => handleSaveAll()}>
            <Save className="h-3.5 w-3.5" />
            <span>{savingAll ? 'Saving...' : 'Save & Publish Theme'}</span>
          </Button>
        </div>
      </div>

      {resetConfirmOpen && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#F59E0B] bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E]">
          <span>Reset hero banner slides, heights, and announcement bar colors back to studio defaults?</span>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setResetConfirmOpen(false)}>
              Cancel
            </Button>
            <Button type="button" size="sm" variant="danger" onClick={handleResetDefaults}>
              Confirm Reset
            </Button>
          </div>
        </div>
      )}

      {/* LIVE STOREFRONT PREVIEW */}
      <div className="rounded-lg border border-[#E4E1DA] bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#18181B]">Live Storefront Preview</h2>
            <p className="text-[11px] text-[#71717A]">
              Toggle Desktop or Mobile to verify framing, overlay readability, height, and text placement before saving.
            </p>
          </div>
          <div className="inline-flex rounded-md border border-[#D6D2C9] bg-[#F2F0EB] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setPreviewDevice('desktop')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 cursor-pointer ${
                previewDevice === 'desktop' ? 'bg-[#18181B] text-white font-medium' : 'text-[#52525B]'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              <span>Desktop</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewDevice('mobile')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 cursor-pointer ${
                previewDevice === 'mobile' ? 'bg-[#18181B] text-white font-medium' : 'text-[#52525B]'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              <span>Mobile</span>
            </button>
          </div>
        </div>

        <div className="flex justify-center bg-[#F2F0EB] rounded-md border border-[#E4E1DA] p-3 sm:p-5 overflow-hidden">
          <div
            className={`w-full overflow-hidden rounded-md border border-[#D6D2C9] bg-[#FAF9F6] shadow-sm transition-all ${
              previewDevice === 'mobile' ? 'max-w-[375px]' : 'max-w-full'
            }`}
          >
            {/* Preview Announcement Bar */}
            {annConfig.enabled && (
              <div
                className="px-4 py-1.5 text-center text-[10px] tracking-wide truncate"
                style={{ backgroundColor: annConfig.bg_color, color: annConfig.text_color }}
              >
                {annMessages[0] || 'Complimentary express delivery across Pakistan'}
              </div>
            )}

            {/* Preview Header strip */}
            <div className="flex items-center justify-between border-b border-[#E4E1DA] bg-[#FAF9F6] px-4 py-2 text-[10px]">
              <span className="font-display font-semibold tracking-wider text-[#18181B]">
                {settings?.logo_text || 'OUTFITS BY KD'}
              </span>
              {previewDevice === 'desktop' ? (
                <div className="flex gap-3 text-[#52525B]">
                  <span className="underline underline-offset-4 text-[#18181B]">Home</span>
                  <span>New In</span>
                  <span>Collections</span>
                  <span>Journal</span>
                  <span>Track Order</span>
                </div>
              ) : (
                <span className="text-[#52525B]">☰ Menu</span>
              )}
            </div>

            {/* Preview Hero Banner */}
            {previewSlide && (
              <div
                style={{ minHeight: `${previewHeightPx}px` }}
                className={`relative w-full overflow-hidden bg-[#18181B] flex ${
                  previewSlide.verticalAlign === 'top'
                    ? 'items-start pt-6'
                    : previewSlide.verticalAlign === 'bottom'
                    ? 'items-end pb-7'
                    : 'items-center py-6'
                }`}
              >
                <img
                  src={previewImg}
                  alt="Hero preview"
                  style={
                    previewSlide.fit === 'cover'
                      ? { objectPosition: `${previewSlide.focalX}% ${previewSlide.focalY}%` }
                      : undefined
                  }
                  className={`absolute inset-0 h-full w-full ${
                    previewSlide.fit === 'contain' ? 'object-contain bg-[#18181B]' : 'object-cover'
                  }`}
                />
                <div
                  className="absolute inset-0"
                  style={{ backgroundColor: hexToRgba(previewSlide.overlayColor, previewSlide.overlayOpacity) }}
                />
                <div
                  className={`relative z-10 w-full px-6 flex flex-col gap-2 ${
                    previewSlide.textAlign === 'center'
                      ? 'items-center text-center'
                      : previewSlide.textAlign === 'right'
                      ? 'items-end text-right'
                      : 'items-start text-left'
                  }`}
                  style={{ color: previewSlide.textColor }}
                >
                  {previewSlide.eyebrow && (
                    <span className="text-[9px] uppercase tracking-[0.18em] opacity-85">{previewSlide.eyebrow}</span>
                  )}
                  <p
                    className={`font-display font-semibold leading-tight max-w-md ${
                      previewSlide.fontSize === 'sm'
                        ? 'text-lg sm:text-xl'
                        : previewSlide.fontSize === 'md'
                        ? 'text-xl sm:text-2xl'
                        : previewSlide.fontSize === 'xl'
                        ? 'text-2xl sm:text-4xl'
                        : 'text-xl sm:text-3xl'
                    }`}
                  >
                    {previewSlide.heading}
                  </p>
                  {previewSlide.subheading && (
                    <p className="text-[11px] opacity-90 max-w-sm line-clamp-2">{previewSlide.subheading}</p>
                  )}
                  {previewSlide.buttonText && (
                    <span className="mt-1 inline-flex items-center gap-1 rounded bg-[#14452F] px-3.5 py-1.5 text-[11px] font-medium text-white shadow">
                      {previewSlide.buttonText} <ArrowRight className="h-3 w-3" />
                    </span>
                  )}
                </div>

                {sliderSettings.showArrows && previewSlides.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setPreviewSlideIdx((i) => (i - 1 + previewSlides.length) % previewSlides.length)}
                      className="absolute left-2 top-1/2 -translate-y-1/2 z-20 rounded-full bg-black/45 p-1 text-white cursor-pointer"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewSlideIdx((i) => (i + 1) % previewSlides.length)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 z-20 rounded-full bg-black/45 p-1 text-white cursor-pointer"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </>
                )}

                {sliderSettings.showDots && previewSlides.length > 1 && (
                  <div className="absolute bottom-2 inset-x-0 z-20 flex justify-center gap-1.5">
                    {previewSlides.map((s, idx) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setPreviewSlideIdx(idx)}
                        className={`h-1.5 rounded-full cursor-pointer ${
                          idx === previewSlideIdx % previewSlides.length ? 'w-5 bg-white' : 'w-1.5 bg-white/45'
                        }`}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sub-navigation tabs inside Theme Customizer */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'banner', label: `Hero / Banner Slides (${slides.length})` },
          { id: 'announcement', label: 'Announcement Bar & Theme BG' },
          { id: 'sections', label: 'Homepage Sections Order' },
          { id: 'footer', label: 'Footer Links' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActivePanel(item.id as any)}
            className={`rounded-md border px-3.5 py-2 text-xs font-medium cursor-pointer transition-colors ${
              activePanel === item.id
                ? 'border-[#18181B] bg-[#18181B] text-white'
                : 'border-[#E4E1DA] bg-white text-[#3F3F46] hover:bg-[#F2F0EB]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* PANEL 1: HERO / BANNER SLIDER CONTROLS */}
      {activePanel === 'banner' && currentSlide && (
        <div className="space-y-6">
          {/* Slide Selector & Reorder Strip */}
          <div className="rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#18181B]">Hero Slides (Drag to Reorder, Show/Hide)</h2>
                <p className="text-xs text-[#71717A]">Click a slide to customize its desktop/mobile images, focal point, overlay, and copy.</p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  const next = [
                    ...slides,
                    createDefaultHeroSlide({
                      id: `slide-${Date.now()}`,
                      heading: `New Seasonal Slide ${slides.length + 1}`,
                    }),
                  ];
                  setSlides(next);
                  setActiveSlideIdx(next.length - 1);
                  setPreviewSlideIdx(next.length - 1);
                  syncHeroIntoSections(next, sliderSettings);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Slide</span>
              </Button>
            </div>

            <div className="flex flex-wrap gap-3">
              {slides.map((sl, idx) => (
                <div
                  key={sl.id}
                  draggable
                  onDragStart={() => setDragSlideIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragSlideIdx !== null && dragSlideIdx !== idx) {
                      const copy = [...slides];
                      const [moved] = copy.splice(dragSlideIdx, 1);
                      copy.splice(idx, 0, moved);
                      setSlides(copy);
                      setActiveSlideIdx(idx);
                      syncHeroIntoSections(copy, sliderSettings);
                    }
                    setDragSlideIdx(null);
                  }}
                  onClick={() => {
                    setActiveSlideIdx(idx);
                    setPreviewSlideIdx(idx);
                  }}
                  className={`flex items-center gap-2.5 rounded-md border p-2 cursor-pointer transition-all ${
                    activeSlideIdx === idx
                      ? 'border-[#14452F] bg-[#14452F]/5 ring-1 ring-[#14452F]'
                      : 'border-[#E4E1DA] bg-[#FAF9F6] hover:border-[#71717A]'
                  } ${sl.visible === false ? 'opacity-60' : ''}`}
                >
                  <GripVertical className="h-3.5 w-3.5 text-[#71717A] shrink-0" />
                  <img src={sl.desktopImage} alt={sl.heading} className="h-10 w-16 rounded object-cover border border-[#E4E1DA]" />
                  <div className="min-w-0 max-w-[140px]">
                    <p className="text-xs font-semibold text-[#18181B] truncate">Slide {idx + 1}</p>
                    <p className="text-[10px] text-[#71717A] truncate">{sl.heading || 'Untitled'}</p>
                  </div>
                  <button
                    type="button"
                    title={sl.visible === false ? 'Show slide' : 'Hide slide'}
                    onClick={(e) => {
                      e.stopPropagation();
                      const next = slides.map((s, i) => (i === idx ? { ...s, visible: s.visible === false } : s));
                      setSlides(next);
                      syncHeroIntoSections(next, sliderSettings);
                    }}
                    className="p-1 text-[#52525B] hover:text-[#18181B] cursor-pointer"
                  >
                    {sl.visible === false ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                  {slides.length > 1 && (
                    <button
                      type="button"
                      title="Delete slide"
                      onClick={(e) => {
                        e.stopPropagation();
                        const next = slides.filter((_, i) => i !== idx);
                        setSlides(next);
                        setActiveSlideIdx(Math.max(0, idx - 1));
                        syncHeroIntoSections(next, sliderSettings);
                      }}
                      className="p-1 text-[#B91C1C] hover:opacity-80 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Active Slide Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Images + Focal Point + Overlay */}
            <div className="lg:col-span-6 rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-5">
              <h3 className="text-sm font-semibold text-[#18181B]">Slide {activeSlideIdx + 1} Images & Framing</h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Desktop Image */}
                <div className="rounded border border-[#E4E1DA] bg-[#FAF9F6] p-3 space-y-2">
                  <p className="text-xs font-semibold text-[#18181B]">Desktop Image</p>
                  <p className="text-[10px] text-[#71717A]">Recommended: 1920×700 px (landscape)</p>
                  <div className="aspect-[16/9] w-full overflow-hidden rounded border border-[#E4E1DA] bg-[#18181B]">
                    <img
                      src={currentSlide.desktopImage}
                      alt="Desktop banner"
                      style={{ objectPosition: `${currentSlide.focalX}% ${currentSlide.focalY}%` }}
                      className={`h-full w-full ${currentSlide.fit === 'contain' ? 'object-contain' : 'object-cover'}`}
                    />
                  </div>
                  <input
                    ref={desktopInputRef}
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) handleSlideImageUpload(f, 'desktop');
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="w-full"
                    disabled={uploadingTarget !== null}
                    onClick={() => desktopInputRef.current?.click()}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{uploadingTarget === 'desktop' ? 'Uploading...' : 'Upload Desktop'}</span>
                  </Button>
                </div>

                {/* Mobile Image */}
                <div className="rounded border border-[#E4E1DA] bg-[#FAF9F6] p-3 space-y-2">
                  <p className="text-xs font-semibold text-[#18181B]">Mobile Image</p>
                  <p className="text-[10px] text-[#71717A]">Recommended: 800×1000 px (portrait)</p>
                  <div className="aspect-[4/5] max-h-36 mx-auto overflow-hidden rounded border border-[#E4E1DA] bg-[#18181B]">
                    <img
                      src={currentSlide.mobileImage || currentSlide.desktopImage}
                      alt="Mobile banner"
                      style={{ objectPosition: `${currentSlide.focalX}% ${currentSlide.focalY}%` }}
                      className={`h-full w-full ${currentSlide.fit === 'contain' ? 'object-contain' : 'object-cover'}`}
                    />
                  </div>
                  <input
                    ref={mobileInputRef}
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) handleSlideImageUpload(f, 'mobile');
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="w-full"
                    disabled={uploadingTarget !== null}
                    onClick={() => mobileInputRef.current?.click()}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{uploadingTarget === 'mobile' ? 'Uploading...' : 'Upload Mobile'}</span>
                  </Button>
                </div>
              </div>

              {/* Image Fit & Focal Point Picker */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-[#3F3F46]">Image Fit</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['cover', 'contain'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => updateSlide({ fit: mode })}
                        className={`rounded border px-3 py-2 text-xs font-medium capitalize cursor-pointer ${
                          currentSlide.fit === mode
                            ? 'border-[#14452F] bg-[#14452F] text-white'
                            : 'border-[#D6D2C9] bg-[#FAF9F6] text-[#3F3F46]'
                        }`}
                      >
                        {mode === 'cover' ? 'Cover (Fill)' : 'Contain (Full)'}
                      </button>
                    ))}
                  </div>
                  <div className="pt-2 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#3F3F46]">Overlay Color & Opacity</span>
                      <span className="font-mono text-[#71717A]">{currentSlide.overlayOpacity}%</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={currentSlide.overlayColor}
                        onChange={(e) => updateSlide({ overlayColor: e.target.value })}
                        className="h-8 w-10 rounded border border-[#D6D2C9] cursor-pointer"
                      />
                      <input
                        type="range"
                        min={0}
                        max={85}
                        value={currentSlide.overlayOpacity}
                        onChange={(e) => updateSlide({ overlayOpacity: Number(e.target.value) })}
                        className="flex-1 accent-[#14452F]"
                      />
                    </div>
                  </div>
                </div>

                {/* Click Focal Point Picker */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#3F3F46] inline-flex items-center gap-1">
                      <Crosshair className="h-3.5 w-3.5 text-[#14452F]" /> Click Focal Point
                    </span>
                    <span className="font-mono text-[11px] text-[#71717A]">
                      {currentSlide.focalX}% {currentSlide.focalY}%
                    </span>
                  </div>
                  <div
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const fx = Math.max(0, Math.min(100, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
                      const fy = Math.max(0, Math.min(100, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
                      updateSlide({ focalX: fx, focalY: fy });
                    }}
                    className="relative aspect-[16/10] w-full overflow-hidden rounded border border-[#D6D2C9] bg-[#18181B] cursor-crosshair"
                  >
                    <img src={currentSlide.desktopImage} alt="Focal target" className="h-full w-full object-contain" />
                    <span
                      className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#14452F] shadow"
                      style={{ left: `${currentSlide.focalX}%`, top: `${currentSlide.focalY}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Text Content, Typography & Positioning */}
            <div className="lg:col-span-6 rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-4">
              <h3 className="text-sm font-semibold text-[#18181B]">Slide {activeSlideIdx + 1} Text & Placement</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Eyebrow Label"
                  value={currentSlide.eyebrow}
                  onChange={(e) => updateSlide({ eyebrow: e.target.value })}
                  placeholder="Autumn / Summer Atelier Edit"
                />
                <Input
                  label="Heading"
                  value={currentSlide.heading}
                  onChange={(e) => updateSlide({ heading: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3F3F46] mb-1">Sub-heading</label>
                <textarea
                  rows={2}
                  value={currentSlide.subheading}
                  onChange={(e) => updateSlide({ subheading: e.target.value })}
                  className="w-full rounded-md border border-[#D6D2C9] bg-[#FAF9F6] px-3 py-2 text-xs text-[#18181B] focus:border-[#14452F] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Button Text"
                  value={currentSlide.buttonText}
                  onChange={(e) => updateSlide({ buttonText: e.target.value })}
                  placeholder="Shop Now"
                />
                <Input
                  label="Button Link"
                  value={currentSlide.buttonLink}
                  onChange={(e) => updateSlide({ buttonLink: e.target.value })}
                  placeholder="/collections/all"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Secondary Button Text (optional)"
                  value={currentSlide.secondaryText || ''}
                  onChange={(e) => updateSlide({ secondaryText: e.target.value })}
                  placeholder="New Arrivals"
                />
                <Input
                  label="Secondary Button Link"
                  value={currentSlide.secondaryLink || ''}
                  onChange={(e) => updateSlide({ secondaryLink: e.target.value })}
                  placeholder="/collections/new-arrivals"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-medium text-[#3F3F46] mb-1">Horizontal Align</label>
                  <select
                    value={currentSlide.textAlign}
                    onChange={(e) => updateSlide({ textAlign: e.target.value as any })}
                    className="w-full rounded border border-[#D6D2C9] bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#3F3F46] mb-1">Vertical Align</label>
                  <select
                    value={currentSlide.verticalAlign}
                    onChange={(e) => updateSlide({ verticalAlign: e.target.value as any })}
                    className="w-full rounded border border-[#D6D2C9] bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="top">Top</option>
                    <option value="middle">Middle</option>
                    <option value="bottom">Bottom</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#3F3F46] mb-1">Font Size</label>
                  <select
                    value={currentSlide.fontSize}
                    onChange={(e) => updateSlide({ fontSize: e.target.value as any })}
                    className="w-full rounded border border-[#D6D2C9] bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="sm">Small</option>
                    <option value="md">Medium</option>
                    <option value="lg">Large</option>
                    <option value="xl">Extra Large</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#3F3F46] mb-1">Text Color</label>
                  <input
                    type="color"
                    value={currentSlide.textColor}
                    onChange={(e) => updateSlide({ textColor: e.target.value })}
                    className="h-8 w-full rounded border border-[#D6D2C9] cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Global Hero Height Sliders & Slider Controls */}
          <div className="rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[#18181B]">Banner Height & Slider Playback Settings</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium">Desktop Height</span>
                  <span className="font-mono">{sliderSettings.heightDesktopVh}vh</span>
                </div>
                <input
                  type="range"
                  min={40}
                  max={100}
                  value={sliderSettings.heightDesktopVh}
                  onChange={(e) => updateSliderSettings({ heightDesktopVh: Number(e.target.value) })}
                  className="w-full accent-[#14452F]"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium">Tablet Height</span>
                  <span className="font-mono">{sliderSettings.heightTabletVh}vh</span>
                </div>
                <input
                  type="range"
                  min={35}
                  max={95}
                  value={sliderSettings.heightTabletVh}
                  onChange={(e) => updateSliderSettings({ heightTabletVh: Number(e.target.value) })}
                  className="w-full accent-[#14452F]"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium">Mobile Height</span>
                  <span className="font-mono">{sliderSettings.heightMobileVh}svh</span>
                </div>
                <input
                  type="range"
                  min={35}
                  max={95}
                  value={sliderSettings.heightMobileVh}
                  onChange={(e) => updateSliderSettings({ heightMobileVh: Number(e.target.value) })}
                  className="w-full accent-[#14452F]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 border-t border-[#E4E1DA] pt-4 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sliderSettings.autoplay}
                  onChange={(e) => updateSliderSettings({ autoplay: e.target.checked })}
                  className="accent-[#14452F]"
                />
                <span>Autoplay Slides</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sliderSettings.showArrows}
                  onChange={(e) => updateSliderSettings({ showArrows: e.target.checked })}
                  className="accent-[#14452F]"
                />
                <span>Show Arrows</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sliderSettings.showDots}
                  onChange={(e) => updateSliderSettings({ showDots: e.target.checked })}
                  className="accent-[#14452F]"
                />
                <span>Show Dots</span>
              </label>
              <div className="flex items-center gap-2">
                <span>Speed:</span>
                <input
                  type="range"
                  min={2000}
                  max={10000}
                  step={500}
                  value={sliderSettings.speedMs}
                  onChange={(e) => updateSliderSettings({ speedMs: Number(e.target.value) })}
                  className="w-28 accent-[#14452F]"
                />
                <span className="font-mono">{(sliderSettings.speedMs / 1000).toFixed(1)}s</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PANEL 2: ANNOUNCEMENT BAR & THEME BACKGROUND */}
      {activePanel === 'announcement' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[#18181B]">Announcement Bar</h2>
                <p className="text-xs text-[#71717A]">Customize rotating top bar messages, colors, and visibility.</p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={annConfig.enabled}
                  onChange={(e) => setAnnConfig({ ...annConfig, enabled: e.target.checked })}
                  className="accent-[#14452F]"
                />
                <span>Visible</span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#3F3F46] mb-1">Bar Background Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={annConfig.bg_color}
                    onChange={(e) => setAnnConfig({ ...annConfig, bg_color: e.target.value })}
                    className="h-9 w-12 rounded border border-[#D6D2C9] cursor-pointer"
                  />
                  <span className="font-mono text-xs text-[#52525B]">{annConfig.bg_color}</span>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3F3F46] mb-1">Text Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={annConfig.text_color}
                    onChange={(e) => setAnnConfig({ ...annConfig, text_color: e.target.value })}
                    className="h-9 w-12 rounded border border-[#D6D2C9] cursor-pointer"
                  />
                  <span className="font-mono text-xs text-[#52525B]">{annConfig.text_color}</span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#3F3F46]">Announcement Messages</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setAnnMessages([...annMessages, 'New seasonal offer available across Pakistan'])}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Message</span>
                </Button>
              </div>
              <div className="space-y-2">
                {annMessages.map((msg, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={msg}
                      onChange={(e) => {
                        const next = [...annMessages];
                        next[idx] = e.target.value;
                        setAnnMessages(next);
                      }}
                      className="flex-1 rounded border border-[#D6D2C9] bg-[#FAF9F6] px-3 py-1.5 text-xs focus:border-[#14452F] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={annMessages.length <= 1}
                      onClick={() => setAnnMessages(annMessages.filter((_, i) => i !== idx))}
                      className="p-1.5 text-[#B91C1C] disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Storefront Background Theme Photo */}
          <div className="rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[#18181B]">Storefront Theme Background Photo</h2>
                <p className="text-xs text-[#71717A]">Optional texture or backdrop photo behind the storefront canvas.</p>
              </div>
              {settings?.bg_image && (
                <button
                  type="button"
                  onClick={async () => {
                    await apiFetch('/api/admin/theme-background', {
                      method: 'PATCH',
                      authScope: 'admin',
                      body: JSON.stringify({ bg_image: '' }),
                    });
                    await refreshBootstrap();
                    showToast('Storefront background reset to default studio canvas', 'success');
                  }}
                  className="text-xs text-[#B91C1C] hover:underline cursor-pointer"
                >
                  Remove Photo
                </button>
              )}
            </div>
            <div className="h-44 w-full overflow-hidden rounded border border-[#E4E1DA] bg-[#FAF9F6] flex items-center justify-center">
              {settings?.bg_image ? (
                <img src={settings.bg_image} alt="Storefront background preview" className="h-full w-full object-cover" />
              ) : (
                <span className="text-xs text-[#71717A]">Default Studio Ivory (#FAF9F6)</span>
              )}
            </div>
            <label className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#14452F] px-3.5 py-2.5 text-xs font-medium text-white hover:bg-[#0F3624] cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              <span>{uploadingTarget === 'bg' ? 'Uploading photo...' : 'Upload Background Photo'}</span>
              <input
                type="file"
                accept="image/*"
                disabled={uploadingTarget !== null}
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  setUploadingTarget('bg');
                  try {
                    const url = await uploadGalleryPhoto(file);
                    await apiFetch('/api/admin/theme-background', {
                      method: 'PATCH',
                      authScope: 'admin',
                      body: JSON.stringify({ bg_image: url }),
                    });
                    await refreshBootstrap();
                    showToast('Theme background photo updated', 'success');
                  } catch (err: any) {
                    showToast(err.message || 'Failed to upload background photo', 'error');
                  } finally {
                    setUploadingTarget(null);
                  }
                }}
              />
            </label>
          </div>
        </div>
      )}

      {/* PANEL 3: HOMEPAGE SECTIONS (DRAG/REORDER, SHOW/HIDE, EDIT TITLES) */}
      {activePanel === 'sections' && (
        <div className="space-y-6">
          <div className="rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-[#18181B]">Homepage Sections (Featured Collections, New Arrivals, Best Sellers & More)</h2>
              <p className="text-xs text-[#71717A]">Drag rows or use arrows to reorder homepage sections, toggle visibility, or edit section headings.</p>
            </div>
            <div className="space-y-2.5">
              {contentData.sections.map((sec: any, idx: number) => (
                <div
                  key={sec.id}
                  draggable
                  onDragStart={() => setDragSectionIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragSectionIdx !== null && dragSectionIdx !== idx) {
                      const copy = [...contentData.sections];
                      const [moved] = copy.splice(dragSectionIdx, 1);
                      copy.splice(idx, 0, moved);
                      setContentData({ ...contentData, sections: copy });
                    }
                    setDragSectionIdx(null);
                  }}
                  className={`rounded-md border border-[#E4E1DA] p-3.5 flex flex-col sm:flex-row sm:items-center gap-3 ${
                    sec.is_visible ? 'bg-[#FAF9F6]' : 'bg-[#F4F4F5] opacity-70'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <GripVertical className="h-4 w-4 text-[#71717A] cursor-grab" />
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => {
                        const copy = [...contentData.sections];
                        [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                        setContentData({ ...contentData, sections: copy });
                      }}
                      className="p-1 rounded border border-[#D6D2C9] bg-white disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === contentData.sections.length - 1}
                      onClick={() => {
                        const copy = [...contentData.sections];
                        [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
                        setContentData({ ...contentData, sections: copy });
                      }}
                      className="p-1 rounded border border-[#D6D2C9] bg-white disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <span className="ml-1 rounded bg-white border border-[#E4E1DA] px-2 py-0.5 text-[10px] font-mono text-[#52525B] whitespace-nowrap">
                      {SECTION_LABELS[sec.type] || sec.type}
                    </span>
                  </div>
                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={sec.title}
                      onChange={(e) => {
                        const copy = [...contentData.sections];
                        copy[idx].title = e.target.value;
                        setContentData({ ...contentData, sections: copy });
                      }}
                      className="rounded border border-[#D6D2C9] bg-white px-2.5 py-1.5 text-xs font-medium"
                    />
                    <input
                      type="text"
                      value={sec.subtitle}
                      onChange={(e) => {
                        const copy = [...contentData.sections];
                        copy[idx].subtitle = e.target.value;
                        setContentData({ ...contentData, sections: copy });
                      }}
                      className="rounded border border-[#D6D2C9] bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={Boolean(sec.is_visible)}
                      onChange={(e) => {
                        const copy = [...contentData.sections];
                        copy[idx].is_visible = e.target.checked ? 1 : 0;
                        setContentData({ ...contentData, sections: copy });
                      }}
                      className="accent-[#14452F]"
                    />
                    <span>Visible</span>
                  </label>
                </div>
              ))}
            </div>
          </div>

          {/* Journal Article Publisher */}
          <div className="rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold">Publish Journal Article</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiFetch('/api/admin/blog', { method: 'POST', authScope: 'admin', body: JSON.stringify(newPost) });
                setNewPost({ title: '', excerpt: '', content: '' });
                loadTab();
                showToast('Journal article published', 'success');
              }}
              className="space-y-3"
            >
              <Input label="Article Title" required value={newPost.title} onChange={(e) => setNewPost({ ...newPost, title: e.target.value })} />
              <Input label="Excerpt" value={newPost.excerpt} onChange={(e) => setNewPost({ ...newPost, excerpt: e.target.value })} />
              <textarea
                required
                rows={3}
                value={newPost.content}
                onChange={(e) => setNewPost({ ...newPost, content: e.target.value })}
                placeholder="Article body..."
                className="w-full rounded border border-[#D6D2C9] px-3 py-2 text-xs"
              />
              <Button type="submit" size="sm">
                Publish Article
              </Button>
            </form>
          </div>
        </div>
      )}

      {/* PANEL 4: FOOTER LINKS CUSTOMIZER */}
      {activePanel === 'footer' && (
        <div className="rounded-lg border border-[#E4E1DA] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#18181B]">Footer Links (Show/Hide, Reorder & Edit)</h2>
              <p className="text-xs text-[#71717A]">Customize the links shown under Shop and Help & Company columns in the store footer.</p>
            </div>
            <div className="inline-flex rounded border border-[#D6D2C9] bg-[#F2F0EB] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setSelectedFooterHandle('footer_shop')}
                className={`px-3 py-1.5 rounded-sm cursor-pointer ${
                  selectedFooterHandle === 'footer_shop' ? 'bg-[#18181B] text-white font-medium' : 'text-[#52525B]'
                }`}
              >
                Shop Links
              </button>
              <button
                type="button"
                onClick={() => setSelectedFooterHandle('footer_help')}
                className={`px-3 py-1.5 rounded-sm cursor-pointer ${
                  selectedFooterHandle === 'footer_help' ? 'bg-[#18181B] text-white font-medium' : 'text-[#52525B]'
                }`}
              >
                Help & Company Links
              </button>
            </div>
          </div>

          {activeFooterMenu && (
            <div className="space-y-2.5">
              {footerMenuItems.map((item, idx) => (
                <div
                  key={`${item.id}-${idx}`}
                  draggable
                  onDragStart={() => setDragMenuIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragMenuIdx !== null && dragMenuIdx !== idx) {
                      const copy = [...footerMenuItems];
                      const [moved] = copy.splice(dragMenuIdx, 1);
                      copy.splice(idx, 0, moved);
                      updateFooterItemsForMenu(activeFooterMenu.id, copy);
                    }
                    setDragMenuIdx(null);
                  }}
                  className={`flex flex-wrap sm:flex-nowrap items-center gap-2 rounded border border-[#E4E1DA] p-2.5 ${
                    item.is_visible === 0 ? 'bg-[#F4F4F5] opacity-70' : 'bg-[#FAF9F6]'
                  }`}
                >
                  <GripVertical className="h-4 w-4 text-[#71717A] cursor-grab shrink-0" />
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => {
                      const copy = [...footerMenuItems];
                      [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                      updateFooterItemsForMenu(activeFooterMenu.id, copy);
                    }}
                    className="p-1 rounded border border-[#D6D2C9] bg-white disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === footerMenuItems.length - 1}
                    onClick={() => {
                      const copy = [...footerMenuItems];
                      [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
                      updateFooterItemsForMenu(activeFooterMenu.id, copy);
                    }}
                    className="p-1 rounded border border-[#D6D2C9] bg-white disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <input
                    type="text"
                    value={item.label}
                    placeholder="Link label"
                    onChange={(e) => {
                      const copy = [...footerMenuItems];
                      copy[idx] = { ...copy[idx], label: e.target.value };
                      updateFooterItemsForMenu(activeFooterMenu.id, copy);
                    }}
                    className="flex-1 min-w-[120px] rounded border border-[#D6D2C9] bg-white px-2.5 py-1.5 text-xs font-medium"
                  />
                  <input
                    type="text"
                    value={item.url}
                    placeholder="/collections/all"
                    onChange={(e) => {
                      const copy = [...footerMenuItems];
                      copy[idx] = { ...copy[idx], url: e.target.value };
                      updateFooterItemsForMenu(activeFooterMenu.id, copy);
                    }}
                    className="flex-1 min-w-[140px] rounded border border-[#D6D2C9] bg-white px-2.5 py-1.5 text-xs font-mono"
                  />
                  <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={item.is_visible !== 0}
                      onChange={(e) => {
                        const copy = [...footerMenuItems];
                        copy[idx] = { ...copy[idx], is_visible: e.target.checked ? 1 : 0 };
                        updateFooterItemsForMenu(activeFooterMenu.id, copy);
                      }}
                      className="accent-[#14452F]"
                    />
                    <span>Show</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const copy = footerMenuItems.filter((_, i) => i !== idx);
                      updateFooterItemsForMenu(activeFooterMenu.id, copy);
                    }}
                    className="p-1.5 text-[#B91C1C] cursor-pointer"
                    title="Delete link"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  const next = [
                    ...footerMenuItems,
                    {
                      id: -Date.now(),
                      menu_id: activeFooterMenu.id,
                      parent_id: null,
                      label: 'New Link',
                      url: '/collections/all',
                      position: footerMenuItems.length + 1,
                      is_visible: 1,
                    },
                  ];
                  updateFooterItemsForMenu(activeFooterMenu.id, next);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Footer Link</span>
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
