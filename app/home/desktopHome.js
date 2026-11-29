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
    .st-next {
      display: flex; flex-direction: column; align-items: center; gap: 0.9rem; text-align: center;
      width: fit-content; min-width: 360px; max-width: 100%; margin: 3.75rem auto 0; padding: 0 1rem;
      cursor: pointer;
    }
    .st-next:focus-visible { outline: 1px solid #fff; outline-offset: 6px; }
    .st-next-label { font-size: 0.7rem; letter-spacing: 5px; color: #b4b4bc; font-weight: 700; transition: color 0.2s ease; }
    .st-next:hover .st-next-label { color: #ffffff; }
    .st-next-name { max-width: 720px; font-size: 1.08rem; font-weight: 700; letter-spacing: 2px; text-transform: uppercase; color: #fff; line-height: 1.5; border-bottom: 1px solid transparent; transition: border-color 0.2s ease; }
    .st-next:hover .st-next-name { border-bottom-color: rgba(255,255,255,0.6); }
    .st-next-empty { font-size: 0.7rem; color: #a1a1aa; }
    /* same countdown as the launch view, scaled down as one piece so its proportions hold */
    .st-next .st-lm-cd-units { zoom: 0.94; flex-wrap: nowrap !important; }
    .st-next .st-lm-cd-unit { flex: 0 0 96px !important; }
    .st-next .st-lm-cd-lbl { font-size: 0.68rem !important; }
  }

  @media (prefers-reduced-motion: reduce) {
    .st-li-live::before { animation: none; }
  }
`;
