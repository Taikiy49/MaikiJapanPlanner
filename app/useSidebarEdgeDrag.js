import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SIDEBAR_DRAG_INTENT, sidebarDragDestination, sidebarDragIntent, sidebarDragOffset } from '@/lib/sidebarDrag';

const idle = { offset: 0, dragging: false, active: false };
const timestamp = event => Number.isFinite(event.timeStamp) ? event.timeStamp : performance.now();

/** Spread handleProps on a button with touch-action: pan-y. Keep this hook in
 * the mounted sidebar/drawer owner so drag-release clicks can be consumed even
 * when committing the gesture removes the drawer's handle. */
export default function useSidebarEdgeDrag({ open, onOpenChange, onDragEnd, measure, enabled = true }) {
  const [preview, setPreview] = useState(idle);
  const [dimensions, setDimensions] = useState(/** @type {{ expandedWidth: number, collapsedWidth: number } | null} */ (null));
  const options = useRef({ open, onOpenChange, onDragEnd, measure, enabled });
  useLayoutEffect(() => { options.current = { open, onOpenChange, onDragEnd, measure, enabled }; });
  const gesture = useRef(null), frame = useRef(null), mounted = useRef(false), suppressClick = useRef(false);

  const resetPreview = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    if (mounted.current) setPreview(idle);
  }, []);
  const cancel = useCallback(() => {
    const current = gesture.current;
    gesture.current = null;
    if (current) {
      suppressClick.current = true;
      try { if (current.element.hasPointerCapture?.(current.id)) current.element.releasePointerCapture(current.id); } catch { /* Detached handle. */ }
      if (mounted.current && current.phase === 'horizontal') options.current.onDragEnd?.({
        open: Boolean(options.current.open), offset: current.offset, ...current.dimensions, cancelled: true,
      });
    }
    resetPreview();
  }, [resetPreview]);

  const onPointerDown = useCallback(event => {
    if (event.button !== 0 || event.isPrimary === false || gesture.current) return;
    // A refused start (for example while a menu owns the edge) must not turn
    // its later release click into a toggle after that menu has disappeared.
    suppressClick.current = true;
    if (!options.current.enabled) return;
    let dimensions;
    try { dimensions = options.current.measure?.(); } catch { return; }
    const measured = { expandedWidth: Number(dimensions?.expandedWidth), collapsedWidth: Number(dimensions?.collapsedWidth) };
    const span = measured.expandedWidth - measured.collapsedWidth;
    if (!Number.isFinite(span) || span <= 0 || measured.collapsedWidth < 0) return;
    suppressClick.current = false;
    const time = timestamp(event);
    gesture.current = { id: event.pointerId, element: event.currentTarget, open: Boolean(options.current.open),
      x: event.clientX, y: event.clientY, span, phase: 'pending', offset: 0, moved: false,
      dimensions: measured, samples: [{ x: event.clientX, time }] };
    setDimensions(measured);
    setPreview({ ...idle, active: true });
  }, []);
  const onClick = useCallback(event => {
    if (event.defaultPrevented || !options.current.enabled) return;
    if (suppressClick.current && event.detail !== 0) {
      event.preventDefault(); event.stopPropagation(); suppressClick.current = false; return;
    }
    suppressClick.current = false;
    options.current.onOpenChange?.(!options.current.open);
  }, []);
  const onLostPointerCapture = useCallback(event => {
    if (gesture.current?.id === event.pointerId) cancel();
  }, [cancel]);

  useEffect(() => {
    mounted.current = true;
    const record = (current, event) => {
      const time = timestamp(event);
      current.samples.push({ x: event.clientX, time });
      current.samples = current.samples.filter(sample => time - sample.time <= 100);
      if (current.samples.length > 16) current.samples = current.samples.slice(-16);
    };
    const move = event => {
      const current = gesture.current;
      if (!current || current.id !== event.pointerId || current.phase === 'vertical') return;
      if (!current.element.isConnected || !options.current.enabled || Boolean(options.current.open) !== current.open) { cancel(); return; }
      const dx = event.clientX - current.x, dy = event.clientY - current.y;
      current.moved ||= Math.max(Math.abs(dx), Math.abs(dy)) >= SIDEBAR_DRAG_INTENT;
      if (current.phase === 'pending') {
        const intent = sidebarDragIntent(dx, dy);
        if (intent === 'vertical') {
          current.phase = 'vertical'; suppressClick.current = true; resetPreview(); return;
        }
        if (intent !== 'horizontal') return;
        current.phase = 'horizontal'; suppressClick.current = true;
        try { current.element.setPointerCapture?.(current.id); } catch { /* Window listeners retain release/cancel handling. */ }
      }
      if (event.cancelable) event.preventDefault();
      current.offset = sidebarDragOffset(current.open, dx, current.span);
      record(current, event);
      if (frame.current === null) frame.current = requestAnimationFrame(() => {
        frame.current = null;
        if (mounted.current && gesture.current === current) setPreview({ offset: current.offset, dragging: true, active: true });
      });
    };
    const up = event => {
      const current = gesture.current;
      if (!current || current.id !== event.pointerId) return;
      // Capture can be retargeted when a handle is detached, and external state
      // may change before React's cancellation effect flushes. Neither release
      // is authority to commit the old gesture.
      if (!current.element.isConnected || !options.current.enabled || Boolean(options.current.open) !== current.open) { cancel(); return; }
      gesture.current = null;
      const dragged = current.phase !== 'pending' || current.moved
        || Math.max(Math.abs(event.clientX - current.x), Math.abs(event.clientY - current.y)) >= SIDEBAR_DRAG_INTENT;
      suppressClick.current = dragged;
      let next = current.open;
      if (current.phase === 'horizontal' && options.current.enabled && Boolean(options.current.open) === current.open) {
        current.offset = sidebarDragOffset(current.open, event.clientX - current.x, current.span);
        record(current, event);
        const first = current.samples[0], last = current.samples.at(-1), elapsed = last.time - first.time;
        const velocity = elapsed > 0 ? (last.x - first.x) / elapsed : 0;
        next = sidebarDragDestination({ open: current.open, displacement: event.clientX - current.x, velocity, span: current.span });
        if (event.cancelable) event.preventDefault();
      }
      try { if (current.element.hasPointerCapture?.(current.id)) current.element.releasePointerCapture(current.id); } catch { /* Detached handle. */ }
      resetPreview();
      if (current.phase === 'horizontal') options.current.onDragEnd?.({ open: next, offset: current.offset, ...current.dimensions, cancelled: false });
      if (next !== current.open) options.current.onOpenChange?.(next);
    };
    const pointerCancel = event => { if (gesture.current?.id === event.pointerId) cancel(); };
    const pointerDown = () => { if (!gesture.current) suppressClick.current = false; };
    // A drag may dismiss a portal. Consume its release click before it reaches
    // an underlying tool; a fresh pointerdown always restores ordinary clicks.
    const click = event => {
      if (!suppressClick.current || event.detail === 0) return;
      suppressClick.current = false; event.preventDefault(); event.stopImmediatePropagation();
    };
    const visibility = () => { if (document.hidden) cancel(); };
    const escape = event => {
      if (event.key !== 'Escape' || !gesture.current) return;
      cancel(); event.preventDefault(); event.stopPropagation();
    };
    window.addEventListener('pointerdown', pointerDown, true);
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', pointerCancel);
    window.addEventListener('lostpointercapture', pointerCancel, true);
    window.addEventListener('click', click, true);
    window.addEventListener('blur', cancel);
    window.addEventListener('resize', cancel);
    window.addEventListener('orientationchange', cancel);
    window.addEventListener('keydown', escape, true);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      mounted.current = false; cancel();
      window.removeEventListener('pointerdown', pointerDown, true);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', pointerCancel);
      window.removeEventListener('lostpointercapture', pointerCancel, true);
      window.removeEventListener('click', click, true);
      window.removeEventListener('blur', cancel);
      window.removeEventListener('resize', cancel);
      window.removeEventListener('orientationchange', cancel);
      window.removeEventListener('keydown', escape, true);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [cancel, resetPreview]);
  useEffect(() => { cancel(); }, [open, enabled, cancel]);

  return { ...preview, dimensions, handleProps: { onPointerDown, onClick, onLostPointerCapture }, cancel };
}
