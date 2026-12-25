'use client';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

const PRESSABLE = 'a, button, [role=button], label, summary';

/**
 * A dot that is exactly where the pointer is, and a ring that follows. Over anything you can press, the ring frames it.
 * Only for a mouse or trackpad. Larger and higher contrast than a normal pointer, which comes back when motion is paused.
 */
export function Cursor() {
  const dot = useRef<HTMLDivElement>(null), ring = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const root = document.documentElement, at = { x: 0, y: 0 }, now = { x: 0, y: 0, w: 44, h: 44, r: 22 };
    let frame = 0, last = 0, over: Element | null = null, shown = false;

    const tick = (t: number) => {
      const dt = Math.min((t - last) / 1000 || 0.016, 0.05), ease = 1 - Math.exp(-dt * 16);
      last = t;
      const box = over?.isConnected ? over.getBoundingClientRect() : null;
      const to = box ? { x: box.left + box.width / 2, y: box.top + box.height / 2, w: box.width + 16, h: box.height + 16, r: 6 } : { ...at, w: 44, h: 44, r: 22 };
      let left = 0;
      for (const k of ['x', 'y', 'w', 'h', 'r'] as const) { now[k] += (to[k] - now[k]) * ease; left += Math.abs(to[k] - now[k]); }
      Object.assign(ring.current!.style, { transform: `translate(${now.x - now.w / 2}px, ${now.y - now.h / 2}px)`, width: `${now.w}px`, height: `${now.h}px`, borderRadius: `${now.r}px` });
      frame = left > 0.2 ? requestAnimationFrame(tick) : 0;
    };
    const wake = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };
    const find = () => { over = document.elementFromPoint(at.x, at.y)?.closest(PRESSABLE) ?? null; wake(); };

    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return hide();
      at.x = e.clientX; at.y = e.clientY;
      if (!shown) { shown = true; now.x = at.x; now.y = at.y; root.dataset.cursor = ''; }
      dot.current!.style.transform = `translate(${at.x}px, ${at.y}px)`;
      over = (e.target as Element).closest?.(PRESSABLE) ?? null;
      wake();
    };
    const press = (e: PointerEvent) => {
      if (!shown || e.pointerType === 'touch') return;
      const echo = document.createElement('i');
      echo.className = 'cursor-echo';
      echo.style.left = `${e.clientX}px`; echo.style.top = `${e.clientY}px`;
      echo.onanimationend = () => echo.remove();
      ring.current!.parentElement!.append(echo);
    };
    const hide = () => { shown = false; delete root.dataset.cursor; };
    const scroll = () => { if (shown) find(); };
    addEventListener('pointermove', move, { passive: true });
    addEventListener('pointerdown', press, { passive: true });
    addEventListener('scroll', scroll, { passive: true });
    document.addEventListener('pointerleave', hide);
    addEventListener('blur', hide);
    return () => {
      cancelAnimationFrame(frame); hide();
      removeEventListener('pointermove', move); removeEventListener('pointerdown', press); removeEventListener('scroll', scroll);
      document.removeEventListener('pointerleave', hide); removeEventListener('blur', hide);
    };
  }, []);
  return createPortal(<div className="cursor" aria-hidden="true"><div ref={ring} className="cursor-ring" /><div ref={dot} className="cursor-dot" /></div>, document.body);
}
