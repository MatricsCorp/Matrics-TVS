import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface EdgeSwipeBackOverlayProps {
  enabled: boolean;
  onBack: () => void;
  label?: string;
}

const EDGE_ZONE_PX = 36;
const TRIGGER_DISTANCE_PX = 68;
const MAX_PULL_PX = 104;

function isInsideInteractiveDragTarget(target: EventTarget | null, side: 'left' | 'right'): boolean {
  let node = target as HTMLElement | null;
  while (node && node !== document.body) {
    const tag = node.tagName;
    if (tag === 'CANVAS' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      return true;
    }
    if (node.dataset?.disableEdgeBack === 'true') {
      return true;
    }
    // If element is horizontally scrollable and can still scroll in the swipe direction, let it scroll
    if (node.scrollWidth > node.clientWidth + 4) {
      const style = window.getComputedStyle(node);
      const ovX = style.overflowX;
      if (ovX === 'auto' || ovX === 'scroll') {
        if (side === 'left' && node.scrollLeft > 2) return true;
        if (side === 'right' && node.scrollLeft + node.clientWidth < node.scrollWidth - 2) {
          return true;
        }
      }
    }
    node = node.parentElement;
  }
  return false;
}

/**
 * Android-style bidirectional edge/corner swipe-back gesture detector with native-feeling
 * curved edge indicator pill. Works on touchscreens, mobile webviews, PWAs, and embedded iframes.
 */
export function EdgeSwipeBackOverlay({ enabled, onBack, label }: EdgeSwipeBackOverlayProps) {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  const [gesture, setGesture] = useState<{
    side: 'left' | 'right';
    y: number;
    pull: number;
    ready: boolean;
  } | null>(null);

  const trackingRef = useRef<{
    active: boolean;
    locked: boolean;
    side: 'left' | 'right';
    startX: number;
    startY: number;
    pull: number;
    ready: boolean;
    vibrated: boolean;
  }>({
    active: false,
    locked: false,
    side: 'left',
    startX: 0,
    startY: 0,
    pull: 0,
    ready: false,
    vibrated: false,
  });

  useEffect(() => {
    if (!enabled) {
      setGesture(null);
      trackingRef.current.active = false;
      return;
    }

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const touch = e.touches[0];
      const vw = window.innerWidth;
      let side: 'left' | 'right' | null = null;
      if (touch.clientX <= EDGE_ZONE_PX) {
        side = 'left';
      } else if (touch.clientX >= vw - EDGE_ZONE_PX) {
        side = 'right';
      }
      if (!side) return;
      if (isInsideInteractiveDragTarget(e.target, side)) return;

      trackingRef.current = {
        active: true,
        locked: false,
        side,
        startX: touch.clientX,
        startY: touch.clientY,
        pull: 0,
        ready: false,
        vibrated: false,
      };
    };

    const onTouchMove = (e: TouchEvent) => {
      const tr = trackingRef.current;
      if (!tr.active || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const rawDx = tr.side === 'left' ? touch.clientX - tr.startX : tr.startX - touch.clientX;
      const absDy = Math.abs(touch.clientY - tr.startY);

      if (!tr.locked) {
        if (rawDx < 8 && absDy < 8) return;
        // Cancel if user is scrolling vertically or dragging outward
        if (rawDx <= 0 || absDy > rawDx * 0.9) {
          tr.active = false;
          setGesture(null);
          return;
        }
        tr.locked = true;
      }

      const clamped = Math.max(0, Math.min(MAX_PULL_PX, rawDx));
      const ready = clamped >= TRIGGER_DISTANCE_PX;
      if (ready && !tr.vibrated) {
        tr.vibrated = true;
        try {
          navigator.vibrate?.(10);
        } catch {
          // Vibration not supported
        }
      }
      tr.pull = clamped;
      tr.ready = ready;

      const clampedY = Math.max(76, Math.min(window.innerHeight - 76, touch.clientY));
      setGesture({
        side: tr.side,
        y: clampedY,
        pull: clamped,
        ready,
      });
    };

    const finishGesture = () => {
      const tr = trackingRef.current;
      if (!tr.active) return;
      const shouldGoBack = tr.locked && tr.ready;
      tr.active = false;
      tr.locked = false;
      setGesture(null);
      if (shouldGoBack) {
        onBackRef.current();
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', finishGesture, { passive: true });
    window.addEventListener('touchcancel', finishGesture, { passive: true });

    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', finishGesture);
      window.removeEventListener('touchcancel', finishGesture);
    };
  }, [enabled]);

  if (!gesture) return null;

  const progress = Math.min(1, gesture.pull / TRIGGER_DISTANCE_PX);
  const offset = Math.round(progress * 20);
  const isLeft = gesture.side === 'left';

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[100] pointer-events-none select-none no-print"
    >
      <div
        className={`fixed flex items-center gap-1.5 shadow-lg transition-colors duration-100 ${
          gesture.ready
            ? 'bg-[#d91b38] text-white'
            : 'bg-slate-900/90 text-white'
        } ${
          isLeft
            ? 'left-0 rounded-r-full pl-2.5 pr-3 py-2.5'
            : 'right-0 rounded-l-full pr-2.5 pl-3 py-2.5'
        }`}
        style={{
          top: `${gesture.y}px`,
          transform: `translate(${isLeft ? offset - 10 : 10 - offset}px, -50%) scale(${0.86 + progress * 0.16})`,
          opacity: 0.45 + progress * 0.55,
        }}
      >
        {isLeft ? (
          <ChevronLeft className="w-4 h-4 shrink-0" />
        ) : (
          <ChevronRight className="w-4 h-4 shrink-0" />
        )}
        {gesture.ready && label && (
          <span className="text-[11px] font-semibold whitespace-nowrap pr-0.5">{label}</span>
        )}
      </div>
    </div>
  );
}
