'use client';
import { useEffect, useRef, useState } from 'react';
import { Cursor } from './cursor';
import { openLoader } from './loader';
import type { Deep } from './scene';

const REDUCED = '(prefers-reduced-motion: reduce)';

/** The 3D picture behind the page. It is decoration: every word on the page works without it. */
export function DeepScene({ seaOnly = false }: { seaOnly?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null), deep = useRef<Deep | null>(null);
  const [moving, setMoving] = useState<boolean | null>(null);

  useEffect(() => {
    let gone = false;
    const reduced = matchMedia(REDUCED);
    // People who ask for more contrast get plain black behind the words.
    if (matchMedia('(prefers-contrast: more), (forced-colors: active)').matches) { openLoader(); return; }

    const sections = [...document.querySelectorAll<HTMLElement>('[data-shot]')];
    const place = () => {
      const middle = innerHeight / 2;
      let at = 0.5;
      sections.forEach((s, i) => { const { top, height } = s.getBoundingClientRect(); if (top <= middle) at = i + Math.min((middle - top) / height, 1); });
      deep.current?.goTo(at);
    };
    const onPreference = () => { const on = !reduced.matches && !deep.current?.weak; deep.current?.move(on); setMoving(on); place(); };

    void import('./scene').then(({ createDeep }) => {
      if (gone || !canvas.current) return;
      try { deep.current = createDeep(canvas.current, { still: reduced.matches, seaOnly, onTooSlow: () => { setMoving(false); place(); } }); } catch { openLoader(); return; } // No WebGL: the page stays plain black.
      canvas.current.dataset.ready = '';
      requestAnimationFrame(() => requestAnimationFrame(openLoader)); // The first frame is slow to draw. Open once it is there.
      setMoving(!reduced.matches && !deep.current.weak);
      place();
    }, openLoader);
    if (!seaOnly) { addEventListener('scroll', place, { passive: true }); addEventListener('resize', place); }
    reduced.addEventListener('change', onPreference);
    return () => {
      gone = true;
      removeEventListener('scroll', place); removeEventListener('resize', place); reduced.removeEventListener('change', onPreference);
      deep.current?.dispose(); deep.current = null;
    };
  }, [seaOnly]);

  const toggle = () => { deep.current?.move(!moving); setMoving(!moving); if (!seaOnly) dispatchEvent(new Event('scroll')); };
  return (
    <>
      <canvas ref={canvas} className={seaOnly ? 'deep sea' : 'deep'} aria-hidden="true" />
      {moving && !seaOnly && <Cursor />}
      {moving !== null && <button type="button" className="motion" onClick={toggle} aria-label={moving ? 'Pause motion' : 'Play motion'}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={moving ? 'M6 4h4v16H6zM14 4h4v16h-4z' : 'M7 3v18l14-9z'} /></svg>
      </button>}
    </>
  );
}
