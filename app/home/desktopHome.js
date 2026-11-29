// Desktop-only homepage refinements. Everything sits inside the exact complement
// of the phone breakpoint (see app/lib/useIsMobile.js), so phones match nothing.
export const DESKTOP_HOME_CSS = `
  .st-hero-apod, .st-motion-section, .st-li-live { display: none; }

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
      border-radius: 12px !important;
      background: rgba(14,14,14,0.58);
      -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px);
    }

    /* ---------- Live Space Intelligence ---------- */
    /* editorial layout: type and straight hairlines directly on the page */
    .st-hub .st-li-heading {
      color: #ffffff !important; display: flex !important; align-items: center; justify-content: space-between;
      padding-bottom: 1.1rem; margin-bottom: 0 !important; border-bottom: 1px solid rgba(255,255,255,0.16);
    }
    .st-li-live { display: inline-flex; align-items: center; gap: 0.5rem; letter-spacing: 3px; font-size: 0.62rem; color: #a1a1aa; }
    .st-li-live::before { content: ''; width: 5px; height: 5px; border-radius: 50%; background: #e4e4e7; animation: st-li-pulse 2.4s ease-in-out infinite; }
    @keyframes st-li-pulse { 50% { opacity: 0.3; } }
    .st-hub .st-li-panel {
      grid-template-columns: repeat(5, minmax(0, 1fr)) !important; gap: 0 !important;
      padding: 2.5rem 0 !important; border-radius: 0 !important; border: 0 !important;
      border-bottom: 1px solid rgba(255,255,255,0.16) !important;
      background: transparent !important; box-shadow: none !important;
      -webkit-backdrop-filter: none !important; backdrop-filter: none !important;
    }
    .st-hub .st-li-panel > div { text-align: center; padding: 0 0.5rem !important; }
    .st-hub .st-li-label { font-size: 0.57rem !important; color: #8f8f98 !important; margin-bottom: 0.9rem !important; }
    .st-hub .st-li-value { white-space: normal !important; font-size: 0.56rem !important; letter-spacing: 2px !important; color: #8f8f98 !important; font-variant-numeric: tabular-nums; }
    .st-li-num { display: block; font-size: clamp(0.9rem, 1.48vw, 1.5rem); line-height: 2.25rem; letter-spacing: 0.5px; color: #ffffff; overflow-wrap: break-word; }
    .st-li-unit { display: block; margin-top: 0.35rem; }
    @media (max-width: 1023px) { .st-hub .st-li-label { letter-spacing: 0.5px !important; font-size: 0.53rem !important; } }

    /* ---------- Next launch ---------- */
    .st-hub #telemetry { padding-bottom: 3.5rem !important; }
    /* ---------- Space in motion ---------- */
    .st-motion-section { display: block; padding-bottom: 5rem; }
    .st-motion-head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 2rem; }
    .st-motion-title { margin: 0; font-size: 2.2rem; font-weight: 900; letter-spacing: 4px; color: #fff; }
    .st-motion-nav { display: flex; gap: 0.5rem; }
    .st-motion-nav button { width: 42px; height: 42px; border: 1px solid rgba(255,255,255,0.2); border-radius: 4px; background: rgba(14,14,14,0.55); color: #fff; font: inherit; font-size: 0.85rem; cursor: pointer; }
    .st-motion-nav button:hover { border-color: #fff; }
    .st-motion-nav button:focus-visible, .st-motion-card:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
    .st-motion-stage { position: relative; height: 580px; overflow: hidden; }
    .st-motion-card {
      --w: clamp(260px, 26vw, 330px); --main: clamp(440px, 44vw, 560px);
      position: absolute; top: 0; left: 50%; width: var(--w); height: 100%; box-sizing: border-box;
      display: flex; flex-direction: column; overflow: hidden; cursor: pointer;
      background: rgba(14,14,14,0.55); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
      border: 1px solid rgba(255,255,255,0.12); border-radius: 12px;
      /* neighbours sit one gap outside the centred card */
      transform: translateX(calc(-50% + var(--side) * (var(--main) / 2 + var(--w) / 2 + 1rem)));
      transition: transform 0.7s cubic-bezier(0.22,0.61,0.36,1), opacity 0.7s ease, width 0.7s ease, visibility 0.7s;
    }
    .st-motion-card.is-centre { width: var(--main); z-index: 1; border-color: rgba(255,255,255,0.22); cursor: default; }
    .st-motion-card.is-centre[role="button"] { cursor: pointer; }
    .st-motion-card.is-next { border-color: rgba(255,255,255,0.4); }
    .st-motion-media { position: relative; flex: 0 0 180px; min-height: 0; overflow: hidden; background: #0a0a0a; }
    .st-motion-card.is-next .st-motion-media { flex-basis: 150px; }
    .st-motion-media img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; filter: grayscale(1) contrast(1.05); }
    .st-motion-credit { position: absolute; right: 8px; bottom: 6px; font-size: 0.55rem; color: #d4d4d8; text-shadow: 0 0 4px #000; }
    .st-motion-body { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 0.7rem; padding: 1.25rem 1.4rem; overflow: hidden; }
    .st-motion-card.is-next .st-motion-body { align-items: center; justify-content: safe center; text-align: center; }
    .st-motion-body p, .st-motion-body h3 { margin: 0; }
    .st-motion-kicker { font-size: 1.7rem; font-weight: 900; letter-spacing: 4px; color: #fff; }
    .st-motion-meta { font-size: 0.62rem; font-weight: 700; letter-spacing: 2px; color: #a1a1aa; }
    .st-motion-status { display: inline-block; margin-right: 0.7rem; padding: 0.2rem 0.45rem; border: 1px solid rgba(255,255,255,0.45); color: #fff; }
    .st-motion-name { font-size: 1rem; font-weight: 700; letter-spacing: 1px; line-height: 1.4; text-transform: uppercase; color: #fff; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; flex-shrink: 0; }
    .st-motion-date { font-size: 0.85rem; letter-spacing: 1px; color: #e4e4e7; }
    .st-motion-text { font-size: 0.8rem; line-height: 1.6; color: #a1a1aa; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; overflow: hidden; flex-shrink: 0; }
    .st-motion-card.is-next .st-motion-text { -webkit-line-clamp: 2; }
    .st-motion-link { margin-top: auto; align-self: flex-start; font-size: 0.65rem; letter-spacing: 2px; color: #fff; }
    .st-motion-count { margin: 1rem 0 0; text-align: center; font-size: 0.6rem; letter-spacing: 3px; color: #71717a; }
    /* the launch view's countdown, scaled to the card */
    .st-motion .st-lm-cd-units { zoom: 1; width: 100%; flex-wrap: nowrap !important; flex-shrink: 0; }
    .st-motion .st-lm-cd-val { font-size: clamp(2.2rem, 4vw, 3.25rem) !important; }
    .st-motion .st-lm-cd-unit { flex: 1 1 0 !important; min-width: 0; padding: 0 0.4rem !important; }
  }

  @media (prefers-reduced-motion: reduce) {
    .st-li-live::before { animation: none; }
    .st-motion-card { transition: none !important; }
  }
`;
