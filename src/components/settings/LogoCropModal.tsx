import React, { useEffect, useRef, useState } from 'react';
import { Check, Crop, Maximize2, X, ZoomIn, ZoomOut } from 'lucide-react';

interface LogoCropModalProps {
  isOpen: boolean;
  imageSrc: string;
  onCancel: () => void;
  onApply: (croppedDataUrl: string) => void;
}

export const LogoCropModal: React.FC<LogoCropModalProps> = ({
  isOpen,
  imageSrc,
  onCancel,
  onApply,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, origX: 0, origY: 0 });

  useEffect(() => {
    if (!isOpen || !imageSrc) return;
    const img = new Image();
    img.onload = () => {
      setImgEl(img);
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
    };
    img.src = imageSrc;
  }, [isOpen, imageSrc]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imgEl) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 240;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);

    const baseScale = Math.min(size / imgEl.width, size / imgEl.height);
    const drawW = imgEl.width * baseScale * zoom;
    const drawH = imgEl.height * baseScale * zoom;
    const drawX = (size - drawW) / 2 + offsetX;
    const drawY = (size - drawH) / 2 + offsetY;

    ctx.drawImage(imgEl, drawX, drawY, drawW, drawH);
  }, [imgEl, zoom, offsetX, offsetY]);

  if (!isOpen) return null;

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    onApply(canvas.toDataURL('image/png', 0.92));
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden">
        <div className="bg-neutral-950 px-5 py-3.5 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Crop className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">Crop Shop Logo</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 text-neutral-400 hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="flex justify-center">
            <canvas
              ref={canvasRef}
              width={240}
              height={240}
              onPointerDown={(e) => {
                setIsDragging(true);
                dragStartRef.current = {
                  x: e.clientX,
                  y: e.clientY,
                  origX: offsetX,
                  origY: offsetY,
                };
              }}
              onPointerMove={(e) => {
                if (!isDragging) return;
                setOffsetX(dragStartRef.current.origX + (e.clientX - dragStartRef.current.x));
                setOffsetY(dragStartRef.current.origY + (e.clientY - dragStartRef.current.y));
              }}
              onPointerUp={() => setIsDragging(false)}
              onPointerLeave={() => setIsDragging(false)}
              className="rounded-xl border border-neutral-700 cursor-grab active:cursor-grabbing touch-none"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
              className="p-2 bg-neutral-800 hover:bg-neutral-700 rounded-lg text-white cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <input
              type="range"
              min="0.5"
              max="3"
              step="0.05"
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="flex-1 accent-emerald-500"
            />
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, Number((z + 0.15).toFixed(2))))}
              className="p-2 bg-neutral-800 hover:bg-neutral-700 rounded-lg text-white cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setOffsetX(0);
                setOffsetY(0);
              }}
              className="p-2 bg-neutral-800 hover:bg-neutral-700 rounded-lg text-neutral-300 cursor-pointer"
              title="Reset fit"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 min-h-[42px] py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-semibold rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="flex-1 min-h-[42px] py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Use Logo</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
