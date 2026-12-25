import { logo } from '@aquaecho/tokens';

/**
 * The logo draws itself, then its echo opens on to the sea. Shown once a visit, and only while the 3D scene loads.
 * It never blocks the page: it takes no clicks, screen readers skip it, and CSS alone removes it if scripts fail.
 */
export function Loader() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: "try{if(sessionStorage.seen)document.documentElement.dataset.seen=''}catch{}" }} />
      <div className="loader" aria-hidden="true">
        <svg viewBox={logo.viewBox} fill="none">
          {logo.strokes.map((s) => <path key={s.d} d={s.d} strokeWidth={s.width} pathLength={1} />)}
        </svg>
      </div>
    </>
  );
}

/** Long enough for the logo to finish drawing. */
const DRAWN_MS = 1500;

/** Opens the loader on to the page. Safe to call more than once. */
export function openLoader() {
  const root = document.documentElement;
  if (root.dataset.seen !== undefined || root.dataset.open !== undefined) return;
  setTimeout(() => {
    root.dataset.open = '';
    try { sessionStorage.seen = '1'; } catch { /* Private windows may refuse. It then plays again next time. */ }
    setTimeout(() => { root.dataset.seen = ''; delete root.dataset.open; }, 1500);
  }, Math.max(0, DRAWN_MS - performance.now()));
}
