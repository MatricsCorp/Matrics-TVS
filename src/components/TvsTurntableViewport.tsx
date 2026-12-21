import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Image as ImageIcon,
  Pause,
  Play,
  RotateCw,
  Sun,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getTvsBikeArtwork, TurntableFrame } from '../data/tvsBikeMedia';

export interface TvsTurntableViewportProps {
  selectedModel: string;
  onSelectModel: (modelName: string) => void;
  availableModels: Array<{
    model: string;
    variant: string;
    price: number;
    inStockCount: number;
    category: string;
  }>;
  dockCollapsed: boolean;
  onToggleDock: () => void;
  onSwitchToCartoon: () => void;
}

type StudioMood = 'studio' | 'contrast' | 'warm';

const STUDIO_MOODS: Array<{ id: StudioMood; label: string; filter: string }> = [
  { id: 'studio', label: 'Studio', filter: 'none' },
  { id: 'contrast', label: 'Crisp', filter: 'contrast(1.07) saturate(1.1)' },
  { id: 'warm', label: 'Showroom', filter: 'contrast(1.04) saturate(1.06) sepia(0.06)' },
];

const DRAG_STEP_PX = 48;

export function TvsTurntableViewport({
  selectedModel,
  onSelectModel,
  availableModels,
  dockCollapsed,
  onToggleDock,
  onSwitchToCartoon,
}: TvsTurntableViewportProps) {
  const artwork = getTvsBikeArtwork(selectedModel);
  const frames: TurntableFrame[] = artwork.turntableFrames;
  const totalFrames = frames.length;

  // Start on Hero 3/4 Front (index 1 for 8-angle rings, index 0 otherwise)
  const defaultIdx = totalFrames >= 8 ? 1 : 0;
  const [frameIdx, setFrameIdx] = useState<number>(defaultIdx);
  const [autoSpin, setAutoSpin] = useState<boolean>(false);
  const [zoomed, setZoomed] = useState<boolean>(false);
  const [mood, setMood] = useState<StudioMood>('studio');
  const [dragging, setDragging] = useState<boolean>(false);
  const [dragTiltDeg, setDragTiltDeg] = useState<number>(0);

  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startIdx: number;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startIdx: defaultIdx,
  });

  // Reset cleanly on model change and preload sibling angle images after active frame paints
  useEffect(() => {
    const nextArtwork = getTvsBikeArtwork(selectedModel);
    const nextFrames = nextArtwork.turntableFrames;
    const heroIdx = nextFrames.length >= 8 ? 1 : 0;
    setFrameIdx(heroIdx);
    setZoomed(false);
    setAutoSpin(false);

    const activeSrc = nextFrames[heroIdx]?.src;
    const timer = window.setTimeout(() => {
      const uniqueUrls = Array.from(new Set(nextFrames.map((f) => f.src))).filter(
        (url) => url !== activeSrc
      );
      uniqueUrls.forEach((url) => {
        const img = new Image();
        img.decoding = 'async';
        img.referrerPolicy = 'no-referrer';
        img.src = url;
      });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [selectedModel]);

  // Smooth auto-spin turntable timer
  useEffect(() => {
    if (!autoSpin || totalFrames <= 1) return;
    const id = window.setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % totalFrames);
    }, 1150);
    return () => window.clearInterval(id);
  }, [autoSpin, totalFrames]);

  // Keyboard left/right arrows to rotate the turntable
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'ArrowRight') {
        setAutoSpin(false);
        setFrameIdx((prev) => (prev + 1) % totalFrames);
      } else if (e.key === 'ArrowLeft') {
        setAutoSpin(false);
        setFrameIdx((prev) => (prev - 1 + totalFrames) % totalFrames);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [totalFrames]);

  const stepAngle = (delta: number) => {
    setAutoSpin(false);
    setFrameIdx((prev) => (prev + delta + totalFrames) % totalFrames);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setAutoSpin(false);
    setDragging(true);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startIdx: frameIdx,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const dr = dragRef.current;
    if (!dr.active) return;
    const dx = e.clientX - dr.startX;
    // Dragging right spins bike clockwise (decrements angle); dragging left spins counterclockwise
    const steps = Math.round(-dx / DRAG_STEP_PX);
    const nextIdx = ((dr.startIdx + steps) % totalFrames + totalFrames) % totalFrames;
    if (nextIdx !== frameIdx) {
      setFrameIdx(nextIdx);
    }
    const residual = ((dx % DRAG_STEP_PX) / DRAG_STEP_PX) * 5;
    setDragTiltDeg(Number(Math.max(-6, Math.min(6, residual)).toFixed(2)));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    setDragging(false);
    setDragTiltDeg(0);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if capture already released
    }
  };

  const activeFrame = frames[frameIdx] || frames[0];
  const activeMood = STUDIO_MOODS.find((m) => m.id === mood) || STUDIO_MOODS[0];

  // Primary angle quick-jump buttons (5 signature views for 8-angle rings, or all frames for smaller sets)
  const quickAngles =
    totalFrames >= 8
      ? [
          { idx: 0, label: 'Front 0°' },
          { idx: 1, label: '3/4 45°' },
          { idx: 2, label: 'Side 90°' },
          { idx: 3, label: 'Rear 3/4' },
          { idx: 4, label: 'Rear 180°' },
        ]
      : frames.map((f, idx) => ({ idx, label: f.shortLabel }));

  return (
    <div
      data-disable-edge-back="true"
      className="absolute inset-0 select-none"
      style={{ backgroundColor: artwork.studioBg }}
    >
      {/* Interactive Drag-to-Rotate Turntable Stage */}
      <div
        role="region"
        aria-label={`${artwork.model} 360-degree studio turntable`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`absolute inset-0 flex items-center justify-center overflow-hidden pb-24 pt-16 sm:pt-14 touch-pan-y ${
          dragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {/* Brushed Showroom Turntable Plinth Ring + Degree Tick Arc */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-24 left-1/2 -translate-x-1/2 w-[min(700px,88%)] h-24 rounded-[100%] border border-slate-300/80"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(15,31,75,0.07) 0%, rgba(15,31,75,0.02) 55%, transparent 78%)',
          }}
        >
          {/* Live angle indicator marker along the elliptical turntable track */}
          <div
            className="absolute w-3 h-3 rounded-full bg-[#d91b38] shadow-[0_0_10px_rgba(217,27,56,0.55)] transition-all duration-300 ease-out"
            style={{
              left: `${50 + Math.sin((activeFrame.angleDeg * Math.PI) / 180) * 46}%`,
              top: `${50 + Math.cos((activeFrame.angleDeg * Math.PI) / 180) * 44}%`,
              transform: 'translate(-50%, -50%)',
            }}
          />
        </div>

        {/* Stacked Preloaded Turntable Frames for Instant Flicker-Free Angle Transitions */}
        <div
          className="relative w-full max-w-[680px] aspect-[4/3] flex items-center justify-center transition-transform duration-200 ease-out"
          style={{
            transform: `perspective(1200px) rotateY(${dragTiltDeg}deg) scale(${zoomed ? 1.24 : 1})`,
          }}
        >
          {frames.map((frame, idx) => {
            const isActive = idx === frameIdx;
            return (
              <img
                key={`${artwork.model}-${frame.id}`}
                src={frame.src}
                alt={`${artwork.model} — ${frame.label} (${frame.angleDeg}°)`}
                fetchPriority={isActive ? 'high' : 'low'}
                decoding="async"
                draggable={false}
                referrerPolicy="no-referrer"
                className={`absolute inset-0 w-full h-full object-contain pointer-events-none select-none transition-opacity duration-200 ease-out ${
                  isActive ? 'opacity-100 z-10' : 'opacity-0 z-0'
                }`}
                style={{
                  transform: frame.mirrorX ? 'scaleX(-1)' : undefined,
                  filter: activeMood.filter,
                }}
              />
            );
          })}
        </div>

        {/* Left / Right Subtle Turntable Step Arrows */}
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => stepAngle(-1)}
          aria-label="Rotate bike left"
          className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full items-center justify-center bg-white/90 hover:bg-white text-[#0f1f4b] border border-slate-200 shadow-sm transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => stepAngle(1)}
          aria-label="Rotate bike right"
          className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full items-center justify-center bg-white/90 hover:bg-white text-[#0f1f4b] border border-slate-200 shadow-sm transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        {/* Live Angle & Drag Cue Badge */}
        <div className="pointer-events-none absolute bottom-[148px] sm:bottom-[142px] left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3 py-1 rounded-full bg-white/90 border border-slate-200/90 shadow-sm text-[11px] font-medium text-[#0f1f4b]">
          <RotateCw className={`w-3 h-3 text-[#d91b38] ${autoSpin ? 'animate-spin' : ''}`} />
          <span className="font-mono font-bold tabular-nums">{activeFrame.angleDeg}°</span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span>{activeFrame.label}</span>
          <span className="hidden md:inline text-slate-400">· Drag to spin</span>
        </div>
      </div>

      {/* Unified Collapsible Bottom Control Dock — 360° Studio Turntable */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(960px,94%)] flex flex-col items-center">
        <button
          type="button"
          onClick={onToggleDock}
          aria-expanded={!dockCollapsed}
          className="mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium border rounded-full transition-colors whitespace-nowrap shrink-0 text-[#0f1f4b] bg-white/95 hover:bg-slate-50 border-slate-300"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              Show Controls (H)
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              Hide Controls (H)
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="w-full rounded-xl border px-3.5 py-3 sm:px-4 sm:py-3.5 space-y-2.5 shadow-xl bg-white/95 border-slate-200/90 text-[#0f1f4b]">
            {/* Row 1: Model Switcher Strip + Mode Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {availableModels.map((item) => {
                  const isSelected = item.model === selectedModel;
                  const shortLabel = item.model.replace(/^TVS\s+/i, '');
                  return (
                    <button
                      key={item.model}
                      type="button"
                      onClick={() => onSelectModel(item.model)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        isSelected
                          ? 'bg-[#d91b38] text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200 hover:text-[#0f1f4b]'
                      }`}
                    >
                      {shortLabel}
                    </button>
                  );
                })}
              </div>

              <div className="inline-flex items-center gap-1 p-0.5 rounded-lg border shrink-0 bg-slate-100 border-slate-200">
                <button
                  type="button"
                  onClick={onSwitchToCartoon}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 text-slate-600 hover:text-[#0f1f4b]"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Hotspots
                </button>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 bg-[#d91b38] text-white"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  360° Studio
                </button>
              </div>
            </div>

            {/* Row 2: Quick Angle Presets + Auto-Spin / Zoom / Lighting Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {quickAngles.map((preset) => {
                  const isCurrent = frameIdx === preset.idx;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setAutoSpin(false);
                        setFrameIdx(preset.idx);
                      }}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                        isCurrent
                          ? 'bg-[#0f1f4b] border-[#0f1f4b] text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-[#0f1f4b]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setAutoSpin((s) => !s)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                    autoSpin
                      ? 'bg-[#d91b38] border-[#d91b38] text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-[#0f1f4b]'
                  }`}
                >
                  {autoSpin ? (
                    <>
                      <Pause className="w-3 h-3" />
                      Pause Spin
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3" />
                      Auto-Spin
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setZoomed((z) => !z)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                    zoomed
                      ? 'bg-[#0f1f4b] border-[#0f1f4b] text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-[#0f1f4b]'
                  }`}
                >
                  {zoomed ? (
                    <>
                      <ZoomOut className="w-3.5 h-3.5" />
                      1×
                    </>
                  ) : (
                    <>
                      <ZoomIn className="w-3.5 h-3.5" />
                      Zoom
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const idx = STUDIO_MOODS.findIndex((m) => m.id === mood);
                    setMood(STUDIO_MOODS[(idx + 1) % STUDIO_MOODS.length].id);
                  }}
                  title="Cycle studio lighting tone"
                  className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border bg-slate-50 border-slate-200 text-slate-700 hover:border-[#0f1f4b] transition-colors whitespace-nowrap shrink-0"
                >
                  <Sun className="w-3.5 h-3.5" />
                  {activeMood.label}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
