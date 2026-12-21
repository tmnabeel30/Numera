import { useEffect, useRef, useState } from 'react';
import { fullSizeUrl } from '../lib/image';

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const TAP_SCALE = 2.5;
const TAP_MS = 320;
const TAP_RADIUS = 36;

interface Transform {
  scale: number;
  x: number;
  y: number;
}

/** Fullscreen photo viewer — pinch to zoom, drag to pan, double-tap to toggle. */
export default function ImageLightbox({
  src,
  alt,
  onClose,
}: {
  src: string;
  alt: string;
  onClose: () => void;
}) {
  const [t, setT] = useState<Transform>({ scale: 1, x: 0, y: 0 });
  // Opens on the shop's web copy at once, then swaps in the full-quality original once it
  // has loaded. Photos without an original simply stay on the web copy.
  const [shown, setShown] = useState(src);
  useEffect(() => {
    setShown(src);
    const full = fullSizeUrl(src);
    if (full === src) return;
    let live = true;
    const probe = new Image();
    probe.onload = () => {
      if (live) setShown(full);
    };
    probe.src = full;
    return () => {
      live = false;
      probe.onload = null;
    };
  }, [src]);
  const [active, setActive] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef({
    start: { scale: 1, x: 0, y: 0 } as Transform,
    startDist: 0,
    startMid: { x: 0, y: 0 },
    dragFrom: { x: 0, y: 0 },
    onBackdrop: false,
    moved: false,
  });
  const lastTap = useRef({ time: 0, x: 0, y: 0 });

  useEffect(() => {
    // Capture phase so Escape closes the lightbox before any modal underneath.
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    }
    document.addEventListener('keydown', onKey, true);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Move keyboard focus into the dialog and hand it back on close.
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prevOverflow;
      opener?.focus();
    };
  }, [onClose]);

  function clamped(scale: number, x: number, y: number): Transform {
    const s = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
    const overlay = overlayRef.current;
    const img = imgRef.current;
    if (!overlay || !img) return { scale: s, x, y };
    // Pan only as far as the scaled edges — the photo can never leave the screen.
    const maxX = Math.max(0, (img.offsetWidth * s - overlay.clientWidth) / 2);
    const maxY = Math.max(0, (img.offsetHeight * s - overlay.clientHeight) / 2);
    return {
      scale: s,
      x: Math.min(maxX, Math.max(-maxX, x)),
      y: Math.min(maxY, Math.max(-maxY, y)),
    };
  }

  function center(): { cx: number; cy: number } {
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect) return { cx: 0, cy: 0 };
    return { cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2 };
  }

  /** Zoom to `scale` keeping the image point under (px, py) fixed. */
  function zoomAt(px: number, py: number, scale: number) {
    const { cx, cy } = center();
    setT((cur) => {
      const s = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
      const ratio = s / cur.scale;
      return clamped(s, px - cx - ratio * (px - cx - cur.x), py - cy - ratio * (py - cy - cur.y));
    });
  }

  function onPointerDown(e: React.PointerEvent) {
    if ((e.target as HTMLElement).closest('.lightbox-close')) return;
    const g = gesture.current;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    overlayRef.current?.setPointerCapture(e.pointerId);
    setActive(true);
    if (pointers.current.size === 1) {
      g.moved = false;
      g.onBackdrop = e.target === overlayRef.current;
      g.dragFrom = { x: e.clientX, y: e.clientY };
      g.start = t;
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      g.startDist = Math.hypot(b.x - a.x, b.y - a.y);
      g.startMid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      g.start = t;
      g.moved = true; // a pinch is never a tap
    }
  }

  function onPointerMove(e: React.PointerEvent) {
    const g = gesture.current;
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && g.startDist > 0) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const s = Math.min(MAX_SCALE, Math.max(MIN_SCALE, (g.start.scale * dist) / g.startDist));
      const ratio = s / g.start.scale;
      const { cx, cy } = center();
      setT(
        clamped(
          s,
          g.startMid.x - cx - ratio * (g.startMid.x - cx - g.start.x),
          g.startMid.y - cy - ratio * (g.startMid.y - cy - g.start.y),
        ),
      );
    } else if (pointers.current.size === 1) {
      const dx = e.clientX - g.dragFrom.x;
      const dy = e.clientY - g.dragFrom.y;
      if (Math.hypot(dx, dy) > 6) g.moved = true;
      if (g.start.scale > 1) setT(clamped(g.start.scale, g.start.x + dx, g.start.y + dy));
    }
  }

  function onPointerUp(e: React.PointerEvent) {
    const g = gesture.current;
    if (!pointers.current.has(e.pointerId)) return;
    const wasSingle = pointers.current.size === 1;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) setActive(false);
    if (pointers.current.size === 1) {
      // One finger left after a pinch — restart the drag from where it rests.
      const [rest] = [...pointers.current.values()];
      g.dragFrom = { x: rest.x, y: rest.y };
      g.start = t;
      g.startDist = 0;
      return;
    }
    if (!wasSingle || g.moved) return;
    if (g.onBackdrop) {
      onClose();
      return;
    }
    const now = Date.now();
    const isDouble =
      now - lastTap.current.time < TAP_MS &&
      Math.hypot(e.clientX - lastTap.current.x, e.clientY - lastTap.current.y) < TAP_RADIUS;
    if (isDouble) {
      lastTap.current.time = 0;
      if (t.scale > 1) setT({ scale: 1, x: 0, y: 0 });
      else zoomAt(e.clientX, e.clientY, TAP_SCALE);
    } else {
      lastTap.current = { time: now, x: e.clientX, y: e.clientY };
    }
  }

  function onPointerCancel(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) setActive(false);
  }

  return (
    <div
      ref={overlayRef}
      className={`lightbox${active ? ' is-active' : ''}${t.scale > 1 ? ' is-zoomed' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      <button ref={closeRef} className="lightbox-close" aria-label="Close photo" onClick={onClose}>
        ✕
      </button>
      <img
        ref={imgRef}
        src={shown}
        alt={alt}
        draggable={false}
        style={{ transform: `translate3d(${t.x}px, ${t.y}px, 0) scale(${t.scale})` }}
      />
    </div>
  );
}
