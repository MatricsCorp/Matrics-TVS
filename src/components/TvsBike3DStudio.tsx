import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  Box,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Image as ImageIcon,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getTvsBikeArtwork } from '../data/tvsBikeMedia';
import { formatINR } from '../utils/format';

// Strictly defer Three.js (~1.8 MB) until the user explicitly switches to 360° WebGL mode
const TvsWebGLViewport = lazy(() =>
  import('./TvsWebGLViewport').then((m) => ({ default: m.TvsWebGLViewport }))
);

type StudioViewMode = 'cartoon' | 'webgl';

export interface TvsBike3DStudioProps {
  selectedModel: string;
  onSelectModel: (modelName: string) => void;
  availableModels: Array<{
    model: string;
    variant: string;
    price: number;
    inStockCount: number;
    category: string;
  }>;
  onBookTestRide: (modelName: string) => void;
  onEstimateEmi: (modelName: string) => void;
}

export function TvsBike3DStudio({
  selectedModel,
  onSelectModel,
  availableModels,
  onBookTestRide,
  onEstimateEmi,
}: TvsBike3DStudioProps) {
  const artwork = getTvsBikeArtwork(selectedModel);
  const activeCatalogMeta = useMemo(
    () => availableModels.find((m) => m.model === selectedModel) || availableModels[0],
    [availableModels, selectedModel]
  );

  // Dual studio mode: lightweight 3D Cartoon Showcase by default, with lazy 360° WebGL Orbit on demand
  const [viewMode, setViewMode] = useState<StudioViewMode>('cartoon');
  const [activeHotspotId, setActiveHotspotId] = useState<string>(artwork.hotspots[0]?.id || '');
  const [showHotspots, setShowHotspots] = useState<boolean>(true);
  const [cartoonZoomed, setCartoonZoomed] = useState<boolean>(false);
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  const [cartoonImgFailed, setCartoonImgFailed] = useState<boolean>(false);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);

  // Reset active callout pin and zoom cleanly when user switches TVS model
  useEffect(() => {
    const nextArtwork = getTvsBikeArtwork(selectedModel);
    setActiveHotspotId(nextArtwork.hotspots[0]?.id || '');
    setCartoonImgFailed(false);
    setCartoonZoomed(false);
  }, [selectedModel]);

  const activeHotspot =
    artwork.hotspots.find((h) => h.id === activeHotspotId) || artwork.hotspots[0];

  // Keyboard shortcut 'H' to toggle HUD Zen Mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (viewMode !== 'cartoon') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-ny * 5.5).toFixed(2)),
      ry: Number((nx * 8).toFixed(2)),
    });
  };

  const handleStagePointerLeave = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  const isCartoon = viewMode === 'cartoon';

  return (
    <div
      onPointerMove={handleStagePointerMove}
      onPointerLeave={handleStagePointerLeave}
      className={`relative w-full h-[540px] sm:h-[600px] lg:h-[640px] rounded-2xl overflow-hidden border select-none transition-colors duration-300 ${
        isCartoon
          ? 'border-slate-200/90'
          : 'bg-[#0b1328] border-slate-800'
      }`}
      style={isCartoon ? { backgroundColor: artwork.studioBg } : undefined}
    >
      {/* Minimal Top-Left Unboxed Spec Readout */}
      <div className="pointer-events-none absolute top-5 left-5 sm:top-6 sm:left-6 z-10 max-w-md">
        <div
          className={`flex flex-wrap items-center gap-2 text-xs font-medium ${
            isCartoon ? 'text-slate-600' : 'text-slate-300'
          }`}
        >
          <span className="text-[#d91b38] font-semibold">
            {isCartoon ? '3D Cartoon Studio' : '360° WebGL Orbit'}
          </span>
          <span aria-hidden="true">·</span>
          <span>{activeCatalogMeta?.category || 'TVS 2027'}</span>
          <span aria-hidden="true">·</span>
          <span
            className={`font-mono tabular-nums font-semibold ${
              isCartoon ? 'text-emerald-700' : 'text-emerald-400'
            }`}
          >
            {activeCatalogMeta && activeCatalogMeta.inStockCount > 0
              ? `${activeCatalogMeta.inStockCount} VIN Ready`
              : 'Priority Order'}
          </span>
        </div>
        <h3
          className={`font-display text-2xl sm:text-3xl font-bold tracking-tight mt-1 ${
            isCartoon ? 'text-[#0f1f4b]' : 'text-white'
          }`}
        >
          {artwork.model}
        </h3>
        <div
          className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-xs mt-1.5 font-mono tabular-nums ${
            isCartoon ? 'text-slate-600' : 'text-slate-300'
          }`}
        >
          <span>{artwork.engineOrMotorLabel}</span>
          <span aria-hidden="true" className={isCartoon ? 'text-slate-300' : 'text-slate-600'}>
            /
          </span>
          <span>{artwork.kerbWeightLabel}</span>
          <span aria-hidden="true" className={isCartoon ? 'text-slate-300' : 'text-slate-600'}>
            /
          </span>
          <span className={`font-semibold ${isCartoon ? 'text-[#0f1f4b]' : 'text-white'}`}>
            {activeCatalogMeta ? formatINR(activeCatalogMeta.price) : ''}
          </span>
        </div>
      </div>

      {/* Minimal Top-Right Quick Action Pair */}
      <div className="absolute top-5 right-5 sm:top-6 sm:right-6 z-10 flex items-center gap-2">
        <button
          type="button"
          onClick={() => onEstimateEmi(artwork.model)}
          className={`hidden sm:inline-flex items-center px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
            isCartoon
              ? 'text-[#0f1f4b] bg-white hover:bg-slate-50 border-slate-300'
              : 'text-slate-100 bg-[#131f3d] hover:bg-[#1b2c54] border-white/15'
          }`}
        >
          Estimate EMI
        </button>
        <button
          type="button"
          onClick={() => onBookTestRide(artwork.model)}
          className="inline-flex items-center px-4 py-2 text-xs font-semibold text-white bg-[#d91b38] hover:bg-[#b8142e] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          Book Test Ride
        </button>
      </div>

      {isCartoon ? (
        <>
          {/* VIEW 1: HIGH-ACCURACY 3D CARTOON MODEL STAGE (Zero Three.js footprint) */}
          <div className="absolute inset-0 flex items-center justify-center overflow-hidden pb-24 pt-16 sm:pt-14">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-24 left-1/2 -translate-x-1/2 w-[min(680px,84%)] h-20 rounded-[100%] border border-slate-300/70"
              style={{
                background:
                  'radial-gradient(ellipse at center, rgba(15,31,75,0.06) 0%, rgba(15,31,75,0.015) 55%, transparent 78%)',
              }}
            />

            <div
              className="relative w-full max-w-[680px] aspect-[4/3] flex items-center justify-center transition-transform duration-300 ease-out"
              style={{
                transform: `perspective(1100px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale(${
                  cartoonZoomed ? 1.16 : 1
                })`,
              }}
            >
              {!cartoonImgFailed ? (
                <img
                  key={artwork.imageSrc}
                  src={artwork.imageSrc}
                  alt={`Stylized 3D cartoon studio render of ${artwork.model}`}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setCartoonImgFailed(true)}
                  className="w-full h-full object-contain select-none pointer-events-none"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-[#0f1f4b] p-8 text-center">
                  <div className="font-display text-xl font-bold">{artwork.model}</div>
                  <p className="text-xs text-slate-600 mt-1">{artwork.tagline}</p>
                </div>
              )}

              {showHotspots &&
                !cartoonImgFailed &&
                artwork.hotspots.map((spot) => {
                  const isActive = activeHotspot?.id === spot.id;
                  return (
                    <button
                      key={spot.id}
                      type="button"
                      onClick={() => setActiveHotspotId(spot.id)}
                      aria-label={`Inspect ${spot.title}`}
                      style={{ left: spot.xPct, top: spot.yPct }}
                      className={`hidden sm:flex absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full items-center justify-center font-mono text-[11px] font-bold transition-transform duration-200 ${
                        isActive
                          ? 'bg-[#d91b38] text-white scale-110 ring-4 ring-[#d91b38]/25 shadow-md'
                          : 'bg-[#0f1f4b]/90 text-white hover:bg-[#d91b38] hover:scale-105 shadow-sm'
                      }`}
                    >
                      {spot.code}
                    </button>
                  );
                })}
            </div>
          </div>

          {/* Unified Collapsible Bottom Control Dock — Cartoon Mode */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 w-[min(960px,94%)] flex flex-col items-center">
            <button
              type="button"
              onClick={() => setDockCollapsed((c) => !c)}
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
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 bg-[#0f1f4b] text-white"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      3D Cartoon
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('webgl')}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 text-slate-600 hover:text-[#0f1f4b]"
                    >
                      <Box className="w-3.5 h-3.5" />
                      360° WebGL
                    </button>
                  </div>
                </div>

                {/* Row 2: Active Engineering Callout Readout + Step Selector */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    {activeHotspot ? (
                      <>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-[#d91b38]">
                            {activeHotspot.code}
                          </span>
                          <span className="font-semibold text-[#0f1f4b]">
                            {activeHotspot.title}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5 line-clamp-1">
                          {activeHotspot.detail}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-slate-600">{artwork.tagline}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {artwork.hotspots.map((spot) => (
                      <button
                        key={spot.id}
                        type="button"
                        onClick={() => {
                          setShowHotspots(true);
                          setActiveHotspotId(spot.id);
                        }}
                        className={`px-2 py-1 text-[11px] font-mono font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                          activeHotspot?.id === spot.id
                            ? 'bg-[#0f1f4b] border-[#0f1f4b] text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-400'
                        }`}
                      >
                        {spot.code}
                      </button>
                    ))}
                    <span className="h-4 w-px bg-slate-200 mx-0.5" aria-hidden="true" />
                    <button
                      type="button"
                      onClick={() => setCartoonZoomed((z) => !z)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                        cartoonZoomed
                          ? 'bg-[#d91b38] border-[#d91b38] text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-[#0f1f4b]'
                      }`}
                    >
                      {cartoonZoomed ? (
                        <>
                          <ZoomOut className="w-3.5 h-3.5" />
                          Reset Zoom
                        </>
                      ) : (
                        <>
                          <ZoomIn className="w-3.5 h-3.5" />
                          Close-Up
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowHotspots((v) => !v)}
                      aria-label={showHotspots ? 'Hide callout pins' : 'Show callout pins'}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border bg-slate-50 border-slate-200 text-slate-700 hover:border-[#0f1f4b] transition-colors whitespace-nowrap shrink-0"
                    >
                      {showHotspots ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          Hide Pins
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          Pins
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </>
      ) : (
        /* VIEW 2: LAZY-LOADED THREE.JS 360° WEBGL VIEWPORT */
        <Suspense
          fallback={
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0b1328] text-white p-8 text-center">
              <div className="w-8 h-8 rounded-full border-2 border-white/20 border-t-[#d91b38] animate-spin mb-3" />
              <div className="font-display text-base font-semibold">
                Initializing 360° WebGL Studio
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Loading real-time PBR materials &amp; exploded chassis engine for {artwork.model}...
              </p>
              <button
                type="button"
                onClick={() => setViewMode('cartoon')}
                className="mt-4 px-3 py-1.5 text-xs font-medium text-slate-200 bg-white/10 hover:bg-white/15 rounded-md"
              >
                Back to 3D Cartoon
              </button>
            </div>
          }
        >
          <TvsWebGLViewport
            selectedModel={selectedModel}
            onSelectModel={onSelectModel}
            availableModels={availableModels}
            dockCollapsed={dockCollapsed}
            onToggleDock={() => setDockCollapsed((c) => !c)}
            onSwitchToCartoon={() => setViewMode('cartoon')}
          />
        </Suspense>
      )}
    </div>
  );
}
