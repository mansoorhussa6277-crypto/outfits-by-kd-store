import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Crop,
  Crosshair,
  GripVertical,
  Image as ImageIcon,
  Star,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import { Button, ProductImage } from '../ui/DesignSystem';
import { canvasToCompressedWebP, compressFileToWebP } from '../../utils/themeDefaults';

export interface EditableProductImage {
  id?: number;
  url: string;
  alt_text?: string;
  focal_x?: number;
  focal_y?: number;
}

interface ProductImageManagerProps {
  productTitle: string;
  images: EditableProductImage[];
  imageFit: 'cover' | 'contain';
  onChangeImages: (next: EditableProductImage[]) => void;
  onChangeImageFit: (fit: 'cover' | 'contain') => void;
  uploadDataUrl: (dataUrl: string) => Promise<string>;
  showToast: (msg: string, tone?: 'neutral' | 'success' | 'error') => void;
}

interface CropSession {
  src: string;
  replaceIdx: number | null;
  aspectMode: '3:4' | 'free';
  zoom: number;
  offsetX: number;
  offsetY: number;
  freeWidthPct: number;
  freeHeightPct: number;
  naturalWidth: number;
  naturalHeight: number;
}

export function ProductImageManager({
  productTitle,
  images,
  imageFit,
  onChangeImages,
  onChangeImageFit,
  uploadDataUrl,
  showToast,
}: ProductImageManagerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [cropSession, setCropSession] = useState<CropSession | null>(null);
  const cropDragRef = useRef<{ startX: number; startY: number; baseX: number; baseY: number } | null>(null);
  const cropViewportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedIdx >= images.length && images.length > 0) {
      setSelectedIdx(images.length - 1);
    }
  }, [images.length, selectedIdx]);

  const activeImg = images[selectedIdx] || images[0] || null;
  const focalX = activeImg?.focal_x ?? 50;
  const focalY = activeImg?.focal_y ?? 0;

  const openCropForSrc = (src: string, replaceIdx: number | null) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => {
      setCropSession({
        src,
        replaceIdx,
        aspectMode: '3:4',
        zoom: 1,
        offsetX: 0,
        offsetY: 0,
        freeWidthPct: 90,
        freeHeightPct: 90,
        naturalWidth: el.naturalWidth || 1200,
        naturalHeight: el.naturalHeight || 1600,
      });
    };
    el.onerror = () => {
      showToast('Could not load image into cropper.', 'error');
    };
    el.src = src;
  };

  const handleFilesSelected = async (files: File[]) => {
    if (files.length === 0) return;

    // Single file opens the interactive cropper right away
    if (files.length === 1 && files[0].type !== 'image/gif') {
      const file = files[0];
      const reader = new FileReader();
      reader.onload = () => {
        const rawUrl = String(reader.result || '');
        if (rawUrl) openCropForSrc(rawUrl, null);
      };
      reader.readAsDataURL(file);
      return;
    }

    // Multiple files: auto-compress each to WebP <= 480KB and upload
    setUploading(true);
    try {
      const added: EditableProductImage[] = [];
      for (const file of files) {
        if (!file.type.startsWith('image/')) continue;
        const compressed = await compressFileToWebP(file, {
          maxWidth: 1200,
          maxHeight: 1600,
          maxBytes: 480 * 1024,
        });
        const uploadedUrl = await uploadDataUrl(compressed.dataUrl);
        added.push({
          url: uploadedUrl,
          alt_text: productTitle || 'Product photo',
          focal_x: 50,
          focal_y: 0,
        });
      }
      if (added.length > 0) {
        const next = [...images, ...added];
        onChangeImages(next);
        setSelectedIdx(images.length);
        showToast(`Uploaded ${added.length} WebP image(s) (under 500KB each)`, 'success');
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to upload images', 'error');
    } finally {
      setUploading(false);
    }
  };

  const applyCropAndUpload = async () => {
    if (!cropSession || !cropViewportRef.current) return;
    setUploading(true);
    try {
      const imgEl = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Could not decode image for cropping.'));
        img.src = cropSession.src;
      });

      const viewportRect = cropViewportRef.current.getBoundingClientRect();
      const vpW = Math.max(1, viewportRect.width);
      const vpH = Math.max(1, viewportRect.height);

      // Compute rendered size of image inside viewport (contained at base zoom = 1)
      const imgAspect = imgEl.naturalWidth / Math.max(1, imgEl.naturalHeight);
      const vpAspect = vpW / vpH;
      let baseW = vpW;
      let baseH = vpH;
      if (cropSession.aspectMode === '3:4') {
        // Cover the 3:4 frame cleanly at zoom=1
        if (imgAspect > vpAspect) {
          baseH = vpH;
          baseW = vpH * imgAspect;
        } else {
          baseW = vpW;
          baseH = vpW / imgAspect;
        }
      } else {
        // Free crop: fit full image in viewport
        if (imgAspect > vpAspect) {
          baseW = vpW;
          baseH = vpW / imgAspect;
        } else {
          baseH = vpH;
          baseW = vpH * imgAspect;
        }
      }

      const drawnW = baseW * cropSession.zoom;
      const drawnH = baseH * cropSession.zoom;

      // Center of viewport minus offset -> map crop rectangle to natural pixels
      const cropRectW = cropSession.aspectMode === 'free' ? vpW * (cropSession.freeWidthPct / 100) : vpW;
      const cropRectH = cropSession.aspectMode === 'free' ? vpH * (cropSession.freeHeightPct / 100) : vpH;
      const cropLeft = (vpW - cropRectW) / 2;
      const cropTop = (vpH - cropRectH) / 2;

      const imgLeft = (vpW - drawnW) / 2 + cropSession.offsetX;
      const imgTop = (vpH - drawnH) / 2 + cropSession.offsetY;

      const scaleX = imgEl.naturalWidth / drawnW;
      const scaleY = imgEl.naturalHeight / drawnH;

      const sx = Math.max(0, (cropLeft - imgLeft) * scaleX);
      const sy = Math.max(0, (cropTop - imgTop) * scaleY);
      const sw = Math.min(imgEl.naturalWidth - sx, cropRectW * scaleX);
      const sh = Math.min(imgEl.naturalHeight - sy, cropRectH * scaleY);

      const outW = cropSession.aspectMode === '3:4' ? 1200 : Math.min(1600, Math.max(400, Math.round(sw)));
      const outH = cropSession.aspectMode === '3:4' ? 1600 : Math.min(1600, Math.max(400, Math.round(sh)));

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas not supported.');

      ctx.fillStyle = '#F2F0EB';
      ctx.fillRect(0, 0, outW, outH);
      if (sw > 2 && sh > 2) {
        ctx.drawImage(imgEl, sx, sy, sw, sh, 0, 0, outW, outH);
      } else {
        ctx.drawImage(imgEl, 0, 0, outW, outH);
      }

      const compressed = await canvasToCompressedWebP(canvas, 480 * 1024);
      const uploadedUrl = await uploadDataUrl(compressed.dataUrl);

      if (cropSession.replaceIdx !== null && images[cropSession.replaceIdx]) {
        const next = [...images];
        next[cropSession.replaceIdx] = {
          ...next[cropSession.replaceIdx],
          url: uploadedUrl,
        };
        onChangeImages(next);
        setSelectedIdx(cropSession.replaceIdx);
      } else {
        const next = [
          ...images,
          {
            url: uploadedUrl,
            alt_text: productTitle || 'Product photo',
            focal_x: 50,
            focal_y: 0,
          },
        ];
        onChangeImages(next);
        setSelectedIdx(next.length - 1);
      }
      setCropSession(null);
      showToast(`Cropped & optimized to WebP (${Math.round(compressed.byteSize / 1024)}KB)`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Failed to crop & upload image', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSetMain = (idx: number) => {
    if (idx <= 0 || idx >= images.length) return;
    const copy = [...images];
    const [picked] = copy.splice(idx, 1);
    copy.unshift(picked);
    onChangeImages(copy);
    setSelectedIdx(0);
  };

  const moveImage = (from: number, to: number) => {
    if (to < 0 || to >= images.length || from === to) return;
    const copy = [...images];
    const [moved] = copy.splice(from, 1);
    copy.splice(to, 0, moved);
    onChangeImages(copy);
    setSelectedIdx(to);
  };

  const handleFocalPick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!activeImg) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
    const y = Math.max(0, Math.min(100, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
    const next = [...images];
    const targetIdx = images[selectedIdx] ? selectedIdx : 0;
    next[targetIdx] = { ...next[targetIdx], focal_x: x, focal_y: y };
    onChangeImages(next);
  };

  return (
    <div className="rounded-md border border-[#E4E1DA] bg-[#FAF9F6] p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="text-xs font-semibold text-[#18181B] block">
            Product Gallery Photos ({images.length})
          </span>
          <p className="text-[11px] text-[#71717A] mt-0.5">
            Recommended: <strong>1200×1600 px (3:4)</strong>, JPG/WebP, under <strong>500KB</strong>. Auto-compressed to WebP on upload.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            disabled={uploading}
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files || []);
              e.target.value = '';
              handleFilesSelected(files);
            }}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{uploading ? 'Processing WebP...' : 'Upload Photo(s)'}</span>
          </Button>
        </div>
      </div>

      {/* Card Fit Mode Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E4E1DA] bg-white px-3 py-2.5">
        <div>
          <p className="text-xs font-medium text-[#18181B]">Storefront Card Fit Mode (3:4)</p>
          <p className="text-[11px] text-[#71717A]">
            {imageFit === 'contain'
              ? 'Fit mode shows 100% of the photo inside a soft studio frame (zero cropping).'
              : 'Fill mode fills the 3:4 card edge-to-edge centered on your chosen focal point.'}
          </p>
        </div>
        <div className="inline-flex rounded border border-[#D6D2C9] bg-[#F2F0EB] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => onChangeImageFit('cover')}
            className={`px-3 py-1 rounded-sm cursor-pointer ${
              imageFit === 'cover' ? 'bg-[#18181B] text-white font-medium' : 'text-[#52525B]'
            }`}
          >
            Fill (Cover)
          </button>
          <button
            type="button"
            onClick={() => onChangeImageFit('contain')}
            className={`px-3 py-1 rounded-sm cursor-pointer ${
              imageFit === 'contain' ? 'bg-[#18181B] text-white font-medium' : 'text-[#52525B]'
            }`}
          >
            Fit (Full Image)
          </button>
        </div>
      </div>

      {/* Interactive Cropper Panel */}
      {cropSession && (
        <div className="rounded-md border-2 border-[#14452F] bg-white p-4 space-y-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E1DA] pb-2.5">
            <div className="flex items-center gap-2">
              <Crop className="h-4 w-4 text-[#14452F]" />
              <span className="text-xs font-semibold text-[#18181B]">Crop & Convert to WebP</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCropSession((prev) => (prev ? { ...prev, aspectMode: '3:4', offsetX: 0, offsetY: 0 } : prev))}
                className={`px-2.5 py-1 rounded text-[11px] font-medium border cursor-pointer ${
                  cropSession.aspectMode === '3:4'
                    ? 'border-[#14452F] bg-[#14452F] text-white'
                    : 'border-[#D6D2C9] bg-[#FAF9F6] text-[#3F3F46]'
                }`}
              >
                3:4 Portrait
              </button>
              <button
                type="button"
                onClick={() => setCropSession((prev) => (prev ? { ...prev, aspectMode: 'free', offsetX: 0, offsetY: 0 } : prev))}
                className={`px-2.5 py-1 rounded text-[11px] font-medium border cursor-pointer ${
                  cropSession.aspectMode === 'free'
                    ? 'border-[#14452F] bg-[#14452F] text-white'
                    : 'border-[#D6D2C9] bg-[#FAF9F6] text-[#3F3F46]'
                }`}
              >
                Free Crop
              </button>
              <button
                type="button"
                onClick={() => setCropSession(null)}
                className="p-1 text-[#71717A] hover:text-[#18181B] cursor-pointer"
                aria-label="Cancel crop"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            <div className="md:col-span-7 flex justify-center bg-[#18181B] rounded p-3">
              <div
                ref={cropViewportRef}
                onMouseDown={(e) => {
                  cropDragRef.current = {
                    startX: e.clientX,
                    startY: e.clientY,
                    baseX: cropSession.offsetX,
                    baseY: cropSession.offsetY,
                  };
                }}
                onMouseMove={(e) => {
                  if (!cropDragRef.current) return;
                  const dx = e.clientX - cropDragRef.current.startX;
                  const dy = e.clientY - cropDragRef.current.startY;
                  setCropSession((prev) =>
                    prev ? { ...prev, offsetX: cropDragRef.current!.baseX + dx, offsetY: cropDragRef.current!.baseY + dy } : prev
                  );
                }}
                onMouseUp={() => {
                  cropDragRef.current = null;
                }}
                onMouseLeave={() => {
                  cropDragRef.current = null;
                }}
                onTouchStart={(e) => {
                  const t = e.touches[0];
                  if (!t) return;
                  cropDragRef.current = {
                    startX: t.clientX,
                    startY: t.clientY,
                    baseX: cropSession.offsetX,
                    baseY: cropSession.offsetY,
                  };
                }}
                onTouchMove={(e) => {
                  const t = e.touches[0];
                  if (!cropDragRef.current || !t) return;
                  const dx = t.clientX - cropDragRef.current.startX;
                  const dy = t.clientY - cropDragRef.current.startY;
                  setCropSession((prev) =>
                    prev ? { ...prev, offsetX: cropDragRef.current!.baseX + dx, offsetY: cropDragRef.current!.baseY + dy } : prev
                  );
                }}
                onTouchEnd={() => {
                  cropDragRef.current = null;
                }}
                className="relative w-full max-w-[260px] aspect-[3/4] overflow-hidden bg-[#27272A] border border-white/30 cursor-grab active:cursor-grabbing select-none touch-none flex items-center justify-center"
              >
                <img
                  src={cropSession.src}
                  alt="Crop preview"
                  draggable={false}
                  style={{
                    transform: `translate(${cropSession.offsetX}px, ${cropSession.offsetY}px) scale(${cropSession.zoom})`,
                  }}
                  className={`pointer-events-none select-none ${
                    cropSession.aspectMode === '3:4' ? 'h-full w-full object-cover' : 'max-h-full max-w-full object-contain'
                  }`}
                />
                {cropSession.aspectMode === 'free' && (
                  <div
                    className="pointer-events-none absolute border-2 border-dashed border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
                    style={{
                      width: `${cropSession.freeWidthPct}%`,
                      height: `${cropSession.freeHeightPct}%`,
                    }}
                  />
                )}
              </div>
            </div>

            <div className="md:col-span-5 space-y-3 text-xs">
              <p className="text-[11px] text-[#52525B]">
                Drag the photo inside the frame to reposition. Use zoom to frame the garment cleanly.
              </p>
              <div className="space-y-1">
                <div className="flex justify-between font-medium">
                  <span className="inline-flex items-center gap-1">
                    <ZoomIn className="h-3.5 w-3.5" /> Zoom
                  </span>
                  <span className="font-mono">{cropSession.zoom.toFixed(2)}×</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={cropSession.zoom}
                  onChange={(e) => setCropSession({ ...cropSession, zoom: Number(e.target.value) })}
                  className="w-full accent-[#14452F]"
                />
              </div>

              {cropSession.aspectMode === 'free' && (
                <>
                  <div className="space-y-1">
                    <div className="flex justify-between font-medium">
                      <span>Crop Width</span>
                      <span className="font-mono">{cropSession.freeWidthPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={35}
                      max={100}
                      value={cropSession.freeWidthPct}
                      onChange={(e) => setCropSession({ ...cropSession, freeWidthPct: Number(e.target.value) })}
                      className="w-full accent-[#14452F]"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between font-medium">
                      <span>Crop Height</span>
                      <span className="font-mono">{cropSession.freeHeightPct}%</span>
                    </div>
                    <input
                      type="range"
                      min={35}
                      max={100}
                      value={cropSession.freeHeightPct}
                      onChange={(e) => setCropSession({ ...cropSession, freeHeightPct: Number(e.target.value) })}
                      className="w-full accent-[#14452F]"
                    />
                  </div>
                </>
              )}

              <div className="flex flex-wrap gap-2 pt-2">
                <Button type="button" size="sm" disabled={uploading} onClick={applyCropAndUpload} className="flex-1">
                  <Check className="h-3.5 w-3.5" />
                  <span>{uploading ? 'Optimizing...' : 'Apply & Save WebP'}</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={uploading}
                  onClick={() => setCropSession({ ...cropSession, zoom: 1, offsetX: 0, offsetY: 0 })}
                >
                  Reset
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Multi-Image Thumbnails (Drag to reorder + Set Main + Crop + Remove) */}
      {images.length > 0 ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2.5">
            {images.map((im, i) => (
              <div
                key={`${im.url}-${i}`}
                draggable
                onDragStart={() => setDragIdx(i)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIdx !== null && dragIdx !== i) {
                    moveImage(dragIdx, i);
                  }
                  setDragIdx(null);
                }}
                onClick={() => setSelectedIdx(i)}
                className={`group relative w-24 rounded-md border bg-white p-1 transition-all cursor-pointer ${
                  selectedIdx === i ? 'border-[#14452F] ring-2 ring-[#14452F]/25' : 'border-[#E4E1DA] hover:border-[#71717A]'
                }`}
              >
                <div className="relative aspect-[3/4] w-full overflow-hidden rounded bg-[#F2F0EB]">
                  <ProductImage
                    src={im.url}
                    alt={im.alt_text || 'Product'}
                    fit={imageFit}
                    objectPosition={`${im.focal_x ?? 50}% ${im.focal_y ?? 0}%`}
                    className="h-full w-full"
                  />
                  <span className="absolute top-1 left-1 rounded bg-black/60 p-0.5 text-white" title="Drag to reorder">
                    <GripVertical className="h-3 w-3" />
                  </span>
                  {i === 0 && (
                    <span className="absolute bottom-1 left-1 rounded bg-[#14452F] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white">
                      Main
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label="Remove image"
                    onClick={(e) => {
                      e.stopPropagation();
                      const next = images.filter((_, idx) => idx !== i);
                      onChangeImages(next);
                    }}
                    className="absolute top-1 right-1 rounded bg-black/75 p-0.5 text-white hover:bg-[#B91C1C] cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>

                <div className="mt-1.5 flex items-center justify-between gap-1">
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={i === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        moveImage(i, i - 1);
                      }}
                      className="rounded border border-[#E4E1DA] p-0.5 text-[#52525B] disabled:opacity-30 cursor-pointer"
                      title="Move left"
                    >
                      <ArrowLeft className="h-2.5 w-2.5" />
                    </button>
                    <button
                      type="button"
                      disabled={i === images.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        moveImage(i, i + 1);
                      }}
                      className="rounded border border-[#E4E1DA] p-0.5 text-[#52525B] disabled:opacity-30 cursor-pointer"
                      title="Move right"
                    >
                      <ArrowRight className="h-2.5 w-2.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-1">
                    {i !== 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSetMain(i);
                        }}
                        className="rounded border border-[#D6D2C9] px-1 py-0.5 text-[9px] font-medium text-[#14452F] hover:bg-[#14452F] hover:text-white cursor-pointer"
                        title="Set as Main Image"
                      >
                        <Star className="h-2.5 w-2.5 inline" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openCropForSrc(im.url, i);
                      }}
                      className="rounded border border-[#D6D2C9] px-1 py-0.5 text-[9px] font-medium text-[#3F3F46] hover:bg-[#F2F0EB] cursor-pointer"
                      title="Crop this photo"
                    >
                      <Crop className="h-2.5 w-2.5 inline" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Focal Point Selector + Live Card & Detail Page Previews */}
          {activeImg && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 rounded-md border border-[#E4E1DA] bg-white p-3.5">
              {/* Focal Point Click Picker */}
              <div className="lg:col-span-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[#18181B] inline-flex items-center gap-1">
                    <Crosshair className="h-3.5 w-3.5 text-[#14452F]" />
                    Focal Point Picker
                  </span>
                  <span className="text-[10px] font-mono text-[#71717A]">{focalX}% {focalY}%</span>
                </div>
                <div
                  onClick={handleFocalPick}
                  className="relative aspect-[3/4] max-h-56 w-full overflow-hidden rounded border border-[#D6D2C9] bg-[#F2F0EB] cursor-crosshair select-none"
                  title="Click anywhere on image to set focal point"
                >
                  <img
                    src={activeImg.url}
                    alt="Focal point target"
                    className="h-full w-full object-contain"
                  />
                  <span
                    className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#14452F]/80 shadow-md ring-2 ring-[#14452F]"
                    style={{ left: `${focalX}%`, top: `${focalY}%` }}
                  />
                </div>
                <div className="flex flex-wrap gap-1">
                  {[
                    { label: 'Top (Default)', x: 50, y: 0 },
                    { label: 'Upper', x: 50, y: 25 },
                    { label: 'Center', x: 50, y: 50 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        const next = [...images];
                        const targetIdx = images[selectedIdx] ? selectedIdx : 0;
                        next[targetIdx] = { ...next[targetIdx], focal_x: preset.x, focal_y: preset.y };
                        onChangeImages(next);
                      }}
                      className="rounded border border-[#E4E1DA] bg-[#FAF9F6] px-2 py-0.5 text-[10px] text-[#3F3F46] hover:bg-[#F2F0EB] cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Live Card Preview (3:4) */}
              <div className="lg:col-span-4 space-y-2">
                <p className="text-[11px] font-semibold text-[#18181B]">Live Card Preview (3:4 Grid)</p>
                <div className="max-w-[175px] rounded-md border border-[#E4E1DA] bg-[#FAF9F6] p-2 space-y-1.5">
                  <div className="aspect-[3/4] w-full overflow-hidden rounded border border-[#E4E1DA] bg-[#F2F0EB]">
                    <ProductImage
                      src={activeImg.url}
                      alt={productTitle || 'Card preview'}
                      fit={imageFit}
                      objectPosition={`${focalX}% ${focalY}%`}
                      className="h-full w-full"
                    />
                  </div>
                  <p className="text-[11px] font-semibold text-[#18181B] truncate">{productTitle || 'Product Title'}</p>
                  <p className="text-[10px] text-[#71717A]">
                    Mode: {imageFit === 'contain' ? 'Fit (Full)' : `Cover (${focalX}% ${focalY}%)`}
                  </p>
                </div>
              </div>

              {/* Live Detail Page Preview (Uncropped Contain) */}
              <div className="lg:col-span-4 space-y-2">
                <p className="text-[11px] font-semibold text-[#18181B]">Live Detail Page Preview (Full)</p>
                <div className="max-w-[175px] rounded-md border border-[#E4E1DA] bg-[#FAF9F6] p-2 space-y-1.5">
                  <div className="aspect-[3/4] w-full overflow-hidden rounded border border-[#E4E1DA] bg-[#F2F0EB]">
                    <ProductImage
                      src={activeImg.url}
                      alt={productTitle || 'Detail preview'}
                      fit="contain"
                      className="h-full w-full"
                    />
                  </div>
                  <p className="text-[10px] text-[#52525B]">Detail page always displays full uncropped image.</p>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div
          onClick={() => fileInputRef.current?.click()}
          className="flex flex-col items-center justify-center rounded-md border border-dashed border-[#D6D2C9] bg-white py-8 text-center cursor-pointer hover:border-[#14452F]"
        >
          <ImageIcon className="h-7 w-7 text-[#A1A1AA] mb-2" />
          <p className="text-xs font-medium text-[#18181B]">Click to upload & crop your product photos</p>
          <p className="text-[11px] text-[#71717A] mt-0.5">Recommended: 1200×1600 px (3:4), JPG/WebP under 500KB</p>
        </div>
      )}
    </div>
  );
}
