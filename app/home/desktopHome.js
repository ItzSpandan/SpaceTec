// Desktop-only homepage refinements. Everything sits inside the exact complement
// of the phone breakpoint (see app/lib/useIsMobile.js), so phones match nothing.
export const DESKTOP_HOME_CSS = `
  .st-hero-apod, .st-next, .st-li-live { display: none; }

  @media not all and (max-width: 767px) {
    /* ---------- Hero APOD ---------- */
    /* the APOD replaces the rotating photo backdrop on desktop */
    .st-hub .space-bg-layer { display: none; }
    .st-hero-apod {
      display: block; position: fixed; top: 0; right: 0; width: 52vw; height: 100vh;
      z-index: 1; pointer-events: none;
    }
    /* feathered on every side so there is no card edge */
    .st-hero-apod-img {
      position: absolute; inset: 0; background-size: cover; background-position: center;
      filter: brightness(0.95) contrast(1.1);
      /* two crossed fades (sides x top/bottom) reach zero before every edge */
      -webkit-mask-image: linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.45) 14%, #000 34%, #000 88%, transparent 100%), linear-gradient(180deg, transparent 4%, #000 24%, #000 72%, transparent 98%);
      -webkit-mask-composite: source-in;
      mask-image: linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.45) 14%, #000 34%, #000 88%, transparent 100%), linear-gradient(180deg, transparent 4%, #000 24%, #000 72%, transparent 98%);
      mask-composite: intersect;
    }
    /* keeps the headline and copy readable where they meet the image */
    .st-hub .st-hero-title, .st-hub .st-hero-copy, .st-hub .st-hero-eyebrow { text-shadow: 0 2px 18px rgba(0,0,0,0.9), 0 0 4px rgba(0,0,0,0.6); }

    /* ---------- Search ---------- */
    .st-hub #global-search .gsearch-field {
      border-radius: 999px;
      background: rgba(10,10,10,0.62);
      -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px);
      border-color: rgba(255,255,255,0.18);
    }
    .st-hub #global-search .gsearch-field.gsearch-focused { border-color: rgba(255,255,255,0.4); }
    .st-hub #global-search .gsearch-border-glow { border-radius: 999px; }

    /* ---------- Featured observation ---------- */
    .st-hub .st-obs {
      border-radius: 22px !important;
      background: rgba(14,14,14,0.58);
      -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px);
    }

    /* ---------- Live Space Intelligence ---------- */
    .st-hub .st-li-heading { color: #ffffff !important; display: flex !important; align-items: center; justify-content: space-between; }
    .st-li-live { display: inline-flex; align-items: center; gap: 0.5rem; letter-spacing: 3px; font-size: 0.62rem; color: #d4d4d8; }
    .st-li-live::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: #e4e4e7; animation: st-li-pulse 2.4s ease-in-out infinite; }
    @keyframes st-li-pulse { 50% { opacity: 0.3; } }
    .st-hub .st-li-panel {
      border-radius: 20px !important;
      padding: 2.4rem 2.25rem !important;
      gap: 2rem 1.25rem !important;
      background: rgba(26,26,28,0.58);
      -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px);
    }
    .st-hub .st-li-label { white-space: normal !important; font-size: 0.6rem !important; color: #a1a1aa !important; margin-bottom: 0.75rem !important; }
    .st-hub .st-li-value { white-space: normal !important; font-size: 0.72rem !important; color: #a1a1aa !important; font-variant-numeric: tabular-nums; }
    .st-li-num { display: block; font-size: clamp(1.1rem, 1.7vw, 1.5rem); line-height: 1.3; color: #ffffff; overflow-wrap: break-word; }

    @media (max-width: 1180px) { .st-hub .st-li-label { min-height: 2.6em; } }

    /* ---------- Next launch ---------- */
    .st-next {
      display: flex; flex-direction: column; align-items: center; gap: 0.9rem; text-align: center;
      box-sizing: border-box; max-width: 680px; margin: 0 auto 1.25rem; padding: 1.75rem 2rem;
      border-radius: 20px; border: 1px solid rgba(255,255,255,0.3);
      background: rgba(30,30,32,0.66);
      -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px);
      cursor: pointer; transition: border-color 0.25s ease, background 0.25s ease;
    }
    .st-next:hover { border-color: rgba(255,255,255,0.65); background: rgba(42,42,44,0.72); }
    .st-next:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
    .st-next-label { font-size: 0.68rem; letter-spacing: 5px; color: #a1a1aa; font-weight: 700; }
    .st-next-name { font-size: 1.1rem; font-weight: 900; letter-spacing: 1.5px; text-transform: uppercase; color: #fff; line-height: 1.35; }
    .st-next-empty { font-size: 0.8rem; font-weight: 700; color: #a1a1aa; }
    .st-next .st-lm-cd-units { width: 100%; flex-wrap: nowrap !important; }
  }

  @media (prefers-reduced-motion: reduce) {
    .st-li-live::before { animation: none; }
  }
`;
