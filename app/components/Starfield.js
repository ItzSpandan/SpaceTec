'use client';

import { useEffect, useRef } from 'react';

// Single shared starfield for the homepage (desktop + mobile use the very same
// canvas). Phones keep their original field; desktop (>= 768px) has a denser,
// moderately paced, four-layer monochrome one (see makeDesktopStar).
//
// Design notes
// - Most stars are tiny and dim; brightness/size follow a steep power-law so
//   only a handful read as "bright". Only those few get a faint halo.
// - Positions use a mild best-candidate sample (2 tries) so stars are random
//   but not clumped into obvious blobs or voids — never a grid.
// - Colour: near-white with a very slight cool/warm tint per star.
// - Depth: three tiers; nearer/larger stars drift faster (~45–70 px/s) than
//   far ones (~10–16 px/s) — clearly visible, still calm.
// - Twinkle: ~40% of stars twinkle, each with its own period, phase and
//   depth, so nothing flashes in sync. The rest are steady.
// - Performance: one canvas, one rAF loop (capped ~40fps on phones), paused when the
//   tab is hidden, DPR-aware (capped at 2), resize rescales instead of
//   regenerating. prefers-reduced-motion draws a static field, no loop.

const TWO_PI = Math.PI * 2;

// Star count scales with viewport area, capped lower on phones so the single
// canvas loop stays cheap. (The original starfield used a flat 180.)
function targetCount(w, h) {
  const n = Math.round((w * h) / 3000);
  return w < 768 ? Math.max(220, Math.min(280, n)) : Math.max(300, Math.min(560, n));
}

function pickColour() {
  // ~72% neutral white, ~14% cool, ~14% warm — all very desaturated.
  const r = Math.random();
  if (r < 0.72) return [255, 255, 255];
  if (r < 0.86) return [195 + Math.random() * 30, 212 + Math.random() * 22, 255];
  return [255, 236 + Math.random() * 16, 210 + Math.random() * 28];
}

const lerp = (a, b, t) => a + (b - a) * t;

// Three depth tiers: many far, dim, slow stars; fewer mid; a handful of near,
// bright, faster stars. Size, brightness and speed all follow the tier so the
// parallax reads as depth, with per-star jitter so nothing moves in lockstep.
function makeStar(nx, ny) {
  const r = Math.random();
  const tier = r < 0.54 ? 0 : r < 0.89 ? 1 : 2;
  const t = Math.random();
  let radius;
  let baseAlpha;
  let speed;
  if (tier === 0) { radius = lerp(0.35, 0.75, t); baseAlpha = lerp(0.3, 0.65, Math.random()); speed = lerp(10, 16, Math.random()); }
  else if (tier === 1) { radius = lerp(0.7, 1.25, t); baseAlpha = lerp(0.45, 0.85, Math.random()); speed = lerp(22, 36, Math.random()); }
  else { radius = lerp(1.2, 2.0, t * t); baseAlpha = lerp(0.75, 1, Math.random()); speed = lerp(45, 70, Math.random()); }

  const [cr, cg, cb] = pickColour();
  const twinkles = Math.random() < 0.6;
  return {
    nx,
    ny,
    radius,
    baseAlpha,
    colour: `rgb(${Math.round(cr)},${Math.round(cg)},${Math.round(cb)})`,
    halo: tier === 2 && radius > 1.45,
    speed,
    twinkles,
    period: lerp(2.2, 7, Math.random()), // seconds, per star
    period2: lerp(7, 19, Math.random()), // slow second component => irregular rhythm
    phase: Math.random() * TWO_PI,
    phase2: Math.random() * TWO_PI,
    depth: twinkles ? lerp(0.25, 0.6, Math.random()) : 0,
  };
}

// Desktop: four depth layers, white/grey only. [share, radius, alpha, px/s]
const DESKTOP_LAYERS = [
  [0.46, [0.3, 0.6], [0.28, 0.6], [10, 14]],
  [0.31, [0.55, 0.95], [0.4, 0.75], [18, 26]],
  [0.18, [0.9, 1.4], [0.55, 0.9], [30, 42]],
  [0.05, [1.4, 2.1], [0.75, 1], [46, 60]],
];

function desktopCount(w, h) {
  return Math.max(650, Math.min(1500, Math.round((w * h) / 1400)));
}

function makeDesktopStar(nx, ny) {
  let r = Math.random();
  const layer = DESKTOP_LAYERS.findIndex(([share]) => (r -= share) < 0);
  const [, radius, alpha, speed] = DESKTOP_LAYERS[layer < 0 ? 0 : layer];
  const rad = lerp(radius[0], radius[1], Math.random() ** 1.6);
  const grey = Math.round(lerp(200, 255, Math.random()));
  const twinkles = Math.random() < 0.4;
  return {
    nx,
    ny,
    radius: rad,
    baseAlpha: lerp(alpha[0], alpha[1], Math.random()),
    colour: `rgb(${grey},${grey},${grey})`,
    halo: layer === 3 && rad > 1.6,
    speed: lerp(speed[0], speed[1], Math.random()),
    twinkles,
    period: lerp(1.8, 6, Math.random()),
    period2: lerp(7, 19, Math.random()),
    phase: Math.random() * TWO_PI,
    phase2: Math.random() * TWO_PI,
    depth: twinkles ? lerp(0.3, 0.65, Math.random()) : 0,
  };
}

function generateStars(count, make) {
  const stars = [];
  for (let i = 0; i < count; i += 1) {
    let best = null;
    let bestDist = -1;
    for (let k = 0; k < 2; k += 1) {
      const cx = Math.random();
      const cy = Math.random();
      let nearest = Infinity;
      for (let j = 0; j < stars.length; j += 1) {
        const dx = cx - stars[j].nx;
        const dy = cy - stars[j].ny;
        const d = dx * dx + dy * dy;
        if (d < nearest) nearest = d;
      }
      if (nearest > bestDist) {
        bestDist = nearest;
        best = [cx, cy];
      }
    }
    stars.push(make(best[0], best[1]));
  }
  return stars;
}

export default function Starfield({ zIndex = 2 }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    let reduced = !!motionQuery?.matches;

    let width = 0;
    let height = 0;
    let stars = [];
    let desktop = null;
    let rafId = 0;
    let lastFrame = 0;
    let startTime = 0;
    let running = false;
    let frameMs = 0; // uncapped (display rate) on desktop; ~40fps on phones

    const resize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const widthChanged = w !== width;
      width = w;
      height = h;
      frameMs = w < 768 ? 1000 / 40 : 0;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const isDesktop = w >= 768;
      const modeChanged = isDesktop !== desktop;
      desktop = isDesktop;
      const target = isDesktop ? desktopCount(w, h) : targetCount(w, h);
      // Stars are stored normalised, so a resize just rescales them. Only
      // rebuild when the width (orientation / window) really changed the
      // appropriate density — not on mobile URL-bar height jitter.
      if (!stars.length || modeChanged || (widthChanged && Math.abs(target - stars.length) / stars.length > 0.25)) {
        stars = generateStars(target, isDesktop ? makeDesktopStar : makeStar);
      }
      if (reduced) draw(0);
    };

    const draw = (t) => {
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < stars.length; i += 1) {
        const s = stars[i];
        let a = s.baseAlpha;
        if (s.twinkles && !reduced) {
          const tw = 0.5 + 0.35 * Math.sin(s.phase + (t * TWO_PI) / s.period) + 0.15 * Math.sin(s.phase2 + (t * TWO_PI) / s.period2);
          a *= 1 - s.depth + s.depth * tw;
        }
        const x = s.nx * width;
        const y = s.ny * height;
        ctx.fillStyle = s.colour;
        if (s.halo) {
          ctx.globalAlpha = a * 0.1;
          ctx.beginPath();
          ctx.arc(x, y, s.radius * 2.4, 0, TWO_PI);
          ctx.fill();
        }
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.arc(x, y, s.radius, 0, TWO_PI);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    const frame = (now) => {
      rafId = requestAnimationFrame(frame);
      if (now - lastFrame < frameMs) return;
      const dt = Math.min((now - lastFrame) / 1000, 0.25);
      lastFrame = now;
      if (!startTime) startTime = now;

      // slow upward drift; re-seed on the entering edge only
      for (let i = 0; i < stars.length; i += 1) {
        const s = stars[i];
        s.ny -= (s.speed * dt) / height;
        s.nx += (s.speed * 0.12 * dt) / width; // slight shared lateral drift
        if (s.ny < -0.01) {
          s.ny = 1.01;
          s.nx = Math.random();
        } else if (s.nx > 1.01) {
          s.nx = -0.01;
          s.ny = Math.random();
        }
      }
      draw((now - startTime) / 1000);
    };

    const start = () => {
      if (running || reduced || document.hidden) return;
      running = true;
      lastFrame = performance.now();
      rafId = requestAnimationFrame(frame);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(rafId);
    };

    const onVisibility = () => (document.hidden ? stop() : start());
    const onMotionChange = () => {
      reduced = !!motionQuery?.matches;
      stop();
      if (reduced) draw(0);
      else start();
    };

    let resizeTimer = 0;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 120);
    };

    resize();
    if (reduced) draw(0);
    else start();

    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibility);
    if (motionQuery?.addEventListener) motionQuery.addEventListener('change', onMotionChange);

    return () => {
      stop();
      clearTimeout(resizeTimer);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      if (motionQuery?.removeEventListener) motionQuery.removeEventListener('change', onMotionChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', zIndex, pointerEvents: 'none' }}
    />
  );
}
