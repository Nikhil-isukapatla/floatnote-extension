import React, { useEffect, useRef, useState } from 'react';
import { Check, Crop, RotateCcw } from 'lucide-react';

interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface ScreenshotCropperProps {
  imageDataUrl: string;
  onApplyCrop: (croppedDataUrl: string) => void;
  onCancel: () => void;
}

export const ScreenshotCropper: React.FC<ScreenshotCropperProps> = ({
  imageDataUrl,
  onApplyCrop,
  onCancel,
}) => {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [cropRect, setCropRect] = useState<CropRect | null>(null);

  useEffect(() => {
    setCropRect(null);
  }, [imageDataUrl]);

  const toLocalPoint = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: Math.min(Math.max(clientX - rect.left, 0), rect.width),
      y: Math.min(Math.max(clientY - rect.top, 0), rect.height),
    };
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    const pt = toLocalPoint(e.clientX, e.clientY);
    setDragStart(pt);
    setCropRect({ x: pt.x, y: pt.y, w: 0, h: 0 });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragStart) return;
    const pt = toLocalPoint(e.clientX, e.clientY);
    setCropRect({
      x: Math.min(dragStart.x, pt.x),
      y: Math.min(dragStart.y, pt.y),
      w: Math.abs(pt.x - dragStart.x),
      h: Math.abs(pt.y - dragStart.y),
    });
  };

  const handlePointerUp = () => {
    setDragStart(null);
    if (cropRect && (cropRect.w < 12 || cropRect.h < 12)) {
      setCropRect(null);
    }
  };

  const applyCrop = () => {
    const img = imgRef.current;
    const container = containerRef.current;
    if (!img || !container || !cropRect || cropRect.w < 12 || cropRect.h < 12) {
      onApplyCrop(imageDataUrl);
      return;
    }

    const displayRect = container.getBoundingClientRect();
    const scaleX = img.naturalWidth / Math.max(1, displayRect.width);
    const scaleY = img.naturalHeight / Math.max(1, displayRect.height);

    const sx = Math.round(cropRect.x * scaleX);
    const sy = Math.round(cropRect.y * scaleY);
    const sw = Math.max(1, Math.round(cropRect.w * scaleX));
    const sh = Math.max(1, Math.round(cropRect.h * scaleY));

    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      onApplyCrop(imageDataUrl);
      return;
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    onApplyCrop(canvas.toDataURL('image/png'));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[11px] text-fn-textSecondary">
        <span className="inline-flex items-center gap-1">
          <Crop className="h-3.5 w-3.5 text-fn-accent" />
          Drag on image to select crop region
        </span>
        {cropRect && (
          <button
            type="button"
            onClick={() => setCropRect(null)}
            className="inline-flex items-center gap-1 text-fn-text hover:underline"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        )}
      </div>

      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className="relative select-none overflow-hidden rounded-lg border border-fn-border bg-black/10 cursor-crosshair"
      >
        <img
          ref={imgRef}
          src={imageDataUrl}
          alt="Screenshot preview for cropping"
          draggable={false}
          className="block max-h-56 w-full object-contain"
        />
        {cropRect && cropRect.w > 4 && cropRect.h > 4 && (
          <div
            className="pointer-events-none absolute border-2 border-fn-accent bg-fn-accent/15 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
            style={{
              left: cropRect.x,
              top: cropRect.y,
              width: cropRect.w,
              height: cropRect.h,
            }}
          />
        )}
      </div>

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-fn-border px-2.5 py-1 text-xs text-fn-textSecondary hover:text-fn-text"
        >
          Keep Full
        </button>
        <button
          type="button"
          onClick={applyCrop}
          disabled={!cropRect}
          className="inline-flex items-center gap-1 rounded-lg bg-fn-accent px-2.5 py-1 text-xs font-semibold text-[#18181B] disabled:opacity-40"
        >
          <Check className="h-3.5 w-3.5" />
          Apply Crop
        </button>
      </div>
    </div>
  );
};
