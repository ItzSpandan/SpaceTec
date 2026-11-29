'use client';

import { useEffect, useRef } from 'react';

// Desktop-only APOD layer on the right of the hero. It takes the image the page
// already resolved (live / archived / fallback) and fetches nothing itself.
// It is fixed, so after fading on scroll a faint copy stays behind the page.
const FAINT = 0.16;

export default function HeroApod({ imageUrl }) {
  const ref = useRef(null);

  useEffect(() => {
    let raf = 0;
    const apply = () => {
      raf = 0;
      if (!ref.current) return;
      const progress = Math.min(1, Math.max(0, window.scrollY / (window.innerHeight * 0.75)));
      ref.current.style.opacity = String(1 - (1 - FAINT) * progress);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(apply); };
    apply();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <div ref={ref} className="st-hero-apod" aria-hidden="true">
      <div className="st-hero-apod-img" style={{ backgroundImage: `url('${imageUrl}')` }} />
    </div>
  );
    }
