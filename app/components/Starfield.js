'use client';

import { useEffect, useRef } from 'react';

// Single shared starfield for the homepage (desktop + mobile use the very same
// canvas; only the star count scales with viewport area).
//
// Design notes
// - Most stars are tiny and dim; brightness/size follow a steep power-law so
//   only a handful read as "bright". Only those few get a faint halo.
// - Positions use a mild best-candidate sample (2 tries) so stars are random
//   but not clumped into obvious blobs or voids — never a grid.
// - Colour: near-white with a very slight cool/warm tint per star.
// - Depth: size-proportional drift speed (parallax) — larger/nearer stars
//   move a little faster. Drift is very slow.
// - Twinkle: ~40% of stars twinkle, each with its own period, phase and
//   depth, so nothing flashes in sync. The rest are steady.
// - Performance: one canvas, one rAF loop capped at ~30fps, paused when the
//   tab is hidden, DPR-aware (capped at 2), resize rescales instead of
//   regenerating. prefers-reduced-motion draws a static field, no loop.

const TWO_PI = Math.PI * 2;
const FRAME_MS = 1000 / 30;

function targetCount(w, h) {
  return Math.max(170, Math.min(360, Math.round((w * h) / 5200)));
}

function pickColour() {
  // 70% neutral white, 15% cool, 15% warm — all very desaturated.
  const r = Math.random();
  if (r < 0.7) return [255, 255, 255];
  if (r < 0.85) return [200 + Math.random() * 25, 215 + Math.random() * 20, 255];
  return [255, 238 + Math.random() * 14, 215 + Math.random() * 25];
}

function makeStar(nx, ny) {
  // u^2.6 -> skewed toward 0 => mostly small/dim, rare bright stars.
  const u = Math.pow(Math.random(), 2.6);
  const radius = 0.35 + u * 1.3; // css px: ~0.35 – 1.65
  const baseAlpha = Math.min(1, 0.28 + u * 0.7 + Math.random() * 0.2);
  const [cr, cg, cb] = pickColour();
  const twinkles = Math.random() < 0.4;
  return {
    nx,
    ny,
    radius,
    baseAlpha,
    colour: `rgb(${Math.round(cr)},${Math.round(cg)},${Math.round(cb)})`,
    halo: radius > 1.15,
    // px/sec upward drift, scaled by size for parallax depth
    speed: 0.6 + radius * 1.6,
    twinkles,
    period: 4 + Math.random() * 10, // seconds
    phase: Math.random() * TWO_PI,
    depth: twinkles ? 0.15 + Math.random() * 0.3 : 0,
  };
}

function generateStars(count) {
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
    stars.push(makeStar(best[0], best[1]));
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
    let rafId = 0;
    let lastFrame = 0;
    let startTime = 0;
    let running = false;

    const resize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const widthChanged = w !== width;
      width = w;
      height = h;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const target = targetCount(w, h);
      // Stars are stored normalised, so a resize just rescales them. Only
      // rebuild when the width (orientation / window) really changed the
      // appropriate density — not on mobile URL-bar height jitter.
      if (!stars.length || (widthChanged && Math.abs(target - stars.length) / stars.length > 0.25)) {
        stars = generateStars(target);
      }
      if (reduced) draw(0);
    };

    const draw = (t) => {
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < stars.length; i += 1) {
        const s = stars[i];
        let a = s.baseAlpha;
        if (s.twinkles && !reduced) {
          a *= 1 - s.depth + s.depth * (0.5 + 0.5 * Math.sin(s.phase + (t * TWO_PI) / s.period));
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
      if (now - lastFrame < FRAME_MS) return;
      const dt = Math.min((now - lastFrame) / 1000, 0.25);
      lastFrame = now;
      if (!startTime) startTime = now;

      // slow upward drift; re-seed on the entering edge only
      for (let i = 0; i < stars.length; i += 1) {
        const s = stars[i];
        s.ny -= (s.speed * dt) / height;
        if (s.ny < -0.01) {
          s.ny = 1.01;
          s.nx = Math.random();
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
