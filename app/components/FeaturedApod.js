'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';

// One component for desktop AND mobile (layout switches via the same 767px
// breakpoint as app/lib/useIsMobile.js). It only renders data the server has
// already validated (app/lib/apod.js) — it never fetches anything itself.

const EMBED_HOSTS = new Set([
  'www.youtube.com',
  'youtube.com',
  'www.youtube-nocookie.com',
  'player.vimeo.com',
]);

function safeEmbedUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && EMBED_HOSTS.has(u.hostname) ? u.toString() : null;
  } catch {
    return null;
  }
}

function formatApodDate(isoDate) {
  // isoDate is YYYY-MM-DD; format it without timezone shifting.
  const [y, m, d] = isoDate.split('-').map(Number);
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  return `${String(d).padStart(2, '0')} ${months[m - 1]} ${y}`;
}

function MonoPlaceholder({ children }) {
  return (
    <div className="apod-placeholder" role="img" aria-label="Astronomy Picture of the Day image unavailable">
      <span>{children}</span>
    </div>
  );
}

export default function FeaturedApod({ apodData }) {
  const apod = apodData?.apod || null;
  const isToday = !!apodData?.isToday;

  // Candidate image sources for the SAME APOD (standard, then HD). Anything
  // else would be substituting a different picture, which we never do.
  const sources = apod && apod.mediaType === 'image'
    ? [apod.url, apod.hdUrl].filter((v, i, a) => v && a.indexOf(v) === i)
    : [];
  const [srcIndex, setSrcIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setSrcIndex(0);
    setLoaded(false);
  }, [apod?.date, apod?.url]);

  const imageFailed = apod?.mediaType === 'image' && srcIndex >= sources.length;

  let eyebrow;
  if (!apod) eyebrow = "// FEATURED DEEP SPACE OBSERVATION";
  else if (isToday) eyebrow = "// TODAY'S FEATURED DEEP SPACE OBSERVATION";
  else eyebrow = `// FROM THE ARCHIVE · NASA APOD ${formatApodDate(apod.date)}`;

  const embed = apod?.mediaType === 'video' ? safeEmbedUrl(apod.url) : null;

  return (
    <section className="content-container" style={{ paddingBottom: '5rem' }} id="featured-observation">
      <style>{`
        .apod-card { padding: 3rem; border-radius: 2px; }
        .apod-layout { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 3rem; align-items: start; }
        .apod-layout.apod-no-media { grid-template-columns: minmax(0, 1fr); }
        .apod-media { position: relative; width: 100%; background: #000; border: 1px solid rgba(255,255,255,0.1); overflow: hidden; }
        .apod-img { display: block; width: 100%; height: auto; max-height: 70vh; object-fit: contain; background: #000; opacity: 0; transition: opacity 0.6s ease; }
        .apod-img.apod-loaded { opacity: 1; }
        .apod-embed { position: relative; width: 100%; aspect-ratio: 16 / 9; }
        .apod-embed iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
        .apod-placeholder { box-sizing: border-box; width: 100%; aspect-ratio: 16 / 10; display: flex; align-items: center; justify-content: center; text-align: center; padding: 1.5rem; color: #71717a; font-size: 0.7rem; letter-spacing: 3px; text-transform: uppercase; background: repeating-linear-gradient(135deg, rgba(255,255,255,0.025) 0 1px, transparent 1px 14px), #050505; }
        .apod-title { font-size: 2rem; text-transform: uppercase; margin: 1rem 0 0.9rem 0; font-weight: 900; letter-spacing: 2px; color: #ffffff; overflow-wrap: anywhere; }
        .apod-meta { display: flex; flex-wrap: wrap; gap: 0.4rem 1.5rem; margin: 0 0 1.4rem 0; font-size: 0.7rem; letter-spacing: 2px; color: #71717a; text-transform: uppercase; }
        .apod-meta b { color: #d4d4d8; font-weight: 700; }
        .apod-text { color: #a1a1aa; line-height: 1.8; font-size: 0.95rem; margin: 0; font-weight: 300; }
        .apod-link { display: inline-block; margin-top: 1.4rem; font-size: 0.7rem; letter-spacing: 3px; text-transform: uppercase; color: #d4d4d8; border: 1px solid rgba(255,255,255,0.25); padding: 0.7rem 1.1rem; text-decoration: none; }
        .apod-link:hover { border-color: #fff; color: #fff; }
        @media (max-width: 1023px) { .apod-layout { grid-template-columns: minmax(0, 1fr); gap: 2rem; } }
        @media (max-width: 767px) {
          .apod-card { padding: 1.25rem; }
          .apod-layout { gap: 1.4rem; }
          .apod-title { font-size: 1.2rem; letter-spacing: 1.2px; margin: 0.8rem 0 0.7rem 0; }
          .apod-text { font-size: 0.85rem; line-height: 1.7; }
          .apod-img { max-height: 60vh; }
          .apod-meta { font-size: 0.62rem; letter-spacing: 1.5px; margin-bottom: 1rem; }
        }
        @media (prefers-reduced-motion: reduce) { .apod-img { transition: none; } }
      `}</style>

      <motion.div
        initial={{ opacity: 0, y: 40 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.8 }}
        className="glass-card apod-card"
      >
        <span style={{ fontSize: '0.7rem', color: '#a1a1aa', letterSpacing: '4px', textTransform: 'uppercase', fontWeight: '700' }}>
          {eyebrow}
        </span>

        {!apod ? (
          <div className="apod-layout apod-no-media" style={{ marginTop: '1.2rem' }}>
            <MonoPlaceholder>Today's NASA observation is unavailable · check back soon</MonoPlaceholder>
          </div>
        ) : (
          <div className="apod-layout" style={{ marginTop: '1.2rem' }}>
            <div className="apod-media">
              {apod.mediaType === 'image' && !imageFailed && (
                // Plain <img>: APOD images come from apod.nasa.gov and the repo has no
                // next.config image-domain allow-list; NASA already serves sized images.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={sources[srcIndex]}
                  className={`apod-img${loaded ? ' apod-loaded' : ''}`}
                  src={sources[srcIndex]}
                  alt={apod.title}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onLoad={() => setLoaded(true)}
                  onError={() => { setLoaded(false); setSrcIndex((i) => i + 1); }}
                />
              )}
              {apod.mediaType === 'image' && imageFailed && (
                <MonoPlaceholder>Image unavailable · details below are from NASA APOD</MonoPlaceholder>
              )}
              {apod.mediaType === 'video' && embed && (
                <div className="apod-embed">
                  <iframe
                    src={embed}
                    title={apod.title}
                    loading="lazy"
                    allow="encrypted-media; picture-in-picture; fullscreen"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                  />
                </div>
              )}
              {apod.mediaType === 'video' && !embed && (
                apod.thumbnailUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="apod-img apod-loaded" src={apod.thumbnailUrl} alt={apod.title} loading="lazy" referrerPolicy="no-referrer" />
                ) : (
                  <MonoPlaceholder>This APOD is a video</MonoPlaceholder>
                )
              )}
            </div>

            <div>
              <h2 className="apod-title">{apod.title}</h2>
              <div className="apod-meta">
                <span>Date <b>{formatApodDate(apod.date)}</b></span>
                {apod.copyright && <span>Credit <b>{apod.copyright.replace(/\s+/g, ' ')}</b></span>}
                {!isToday && <span>Archived observation</span>}
              </div>
              <p className="apod-text">{apod.explanation}</p>
              {apod.mediaType === 'video' && !embed && (
                <a className="apod-link" href={apod.url} target="_blank" rel="noopener noreferrer">Watch video ↗</a>
              )}
              {apod.mediaType === 'image' && apod.hdUrl && !imageFailed && (
                <a className="apod-link" href={apod.hdUrl} target="_blank" rel="noopener noreferrer">View full resolution ↗</a>
              )}
            </div>
          </div>
        )}
      </motion.div>
    </section>
  );
}
