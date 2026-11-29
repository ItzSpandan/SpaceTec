'use client';

import { useEffect, useState } from 'react';
import CountdownUnits from './CountdownUnits';
import { usePageVisible } from '../mobile/hooks';
import { buildEventCards, describeDate, pickNextLaunch } from './motionCards';

// Desktop-only SPACE IN MOTION carousel. NEXT LAUNCH is always card one.
const SLIDE_MS = 7000;
const REFRESH_MS = 15 * 60 * 1000;
const VISIBLE_RATIO = 0.35; // share of the section on screen before it starts sliding

function Picture({ src, credit }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="st-motion-media">
      {src && !failed && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" draggable={false} onError={() => setFailed(true)} />
      )}
      {src && !failed && credit && <span className="st-motion-credit">{credit}</span>}
    </div>
  );
}

export default function SpaceInMotion({ launches, isLaunchPast, onSelectLaunches }) {
  const [now, setNow] = useState(null); // null until mounted (hydration safe)
  const [feed, setFeed] = useState({ events: [], stations: [] });
  const [active, setActive] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [visible, setVisible] = useState(false);
  const [root, setRoot] = useState(null);
  const pageVisible = usePageVisible();

  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    // phones never show this section, so they never request its data
    if (window.matchMedia('(max-width: 767px)').matches) return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setStopped(true);
    let alive = true;
    const load = () =>
      fetch('/api/space-events')
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error(res.status))))
        .then((data) => alive && setFeed({ events: data.events || [], stations: data.stations || [] }))
        .catch(() => {}); // keep what we have; launches still work
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  // auto-slide only once on screen, so visitors arrive on NEXT LAUNCH
  useEffect(() => {
    if (!root) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.intersectionRatio >= VISIBLE_RATIO),
      { threshold: [0, VISIBLE_RATIO] }
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, [root]);

  const next = now == null ? null : pickNextLaunch(launches, now, isLaunchPast);
  const others = now == null ? [] : buildEventCards({
    launches, ...feed, now, isLaunchPast, nextLaunchId: next?.launch.id,
  });
  const cards = [{ id: 'next', isNext: true }, ...others];
  const count = cards.length;
  const current = active < count ? active : 0;
  const go = (step) => setActive((current + step + count) % count);

  const playing = visible && pageVisible && !hovered && !focused && !stopped && count > 1;
  useEffect(() => {
    if (!playing) return undefined;
    const timer = setTimeout(() => setActive((current + 1) % count), SLIDE_MS);
    return () => clearTimeout(timer);
  }, [playing, current, count]);

  // signed distance from the centred card, wrapping around
  const offsetOf = (i) => {
    const half = Math.floor(count / 2);
    return ((i - current + count + half) % count) - half;
  };

  const left = next ? next.time - now : 0;
  const timeLeft = next && {
    days: Math.floor(left / 86400000),
    hours: Math.floor((left % 86400000) / 3600000),
    minutes: Math.floor((left % 3600000) / 60000),
    seconds: Math.floor((left % 60000) / 1000),
  };

  return (
    <div
      ref={setRoot}
      className="st-motion"
      role="region"
      aria-roledescription="carousel"
      aria-label="Space in motion"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={(e) => setFocused(e.target.matches(':focus-visible'))}
      onBlur={() => setFocused(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') go(-1);
        if (e.key === 'ArrowRight') go(1);
      }}
    >
      <div className="st-motion-head">
        <h2 className="st-motion-title">SPACE IN MOTION</h2>
        {count > 1 && (
          <div className="st-motion-nav">
            <button type="button" onClick={() => go(-1)} aria-label="Previous card">←</button>
            <button type="button" onClick={() => setStopped(!stopped)} aria-label={stopped ? 'Start auto sliding' : 'Stop auto sliding'}>
              {stopped ? '▶' : '❚❚'}
            </button>
            <button type="button" onClick={() => go(1)} aria-label="Next card">→</button>
          </div>
        )}
      </div>

      <div className="st-motion-stage">
        {cards.map((card, i) => {
          const offset = offsetOf(i);
          const centred = offset === 0;
          const shown = Math.abs(offset) <= 1;
          // same position names as the Agencies carousel
          const pos = centred ? 'c' : shown ? (offset < 0 ? 'l' : 'r') : offset < 0 ? 'fl' : 'fr';
          const launch = card.isNext ? next?.launch : null;
          const image = card.isNext ? launch?.image_url : card.image;
          const toLaunches = card.isNext || card.isLaunch;
          const activate = () => {
            if (!centred) setActive(i);
            else if (toLaunches) onSelectLaunches();
          };
          return (
            <article
              key={card.id}
              className={`st-motion-card${card.isNext ? ' is-next' : ''}${centred ? ' is-centre' : ''}${image ? '' : ' no-image'}`}
              data-pos={pos}
              aria-hidden={!shown}
              tabIndex={shown ? 0 : -1}
              role={!centred || toLaunches ? 'button' : undefined}
              onClick={activate}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
                e.preventDefault();
                activate();
              }}
            >
              {/* NEXT LAUNCH has no empty picture box when there is no image */}
              {(!card.isNext || image) && <Picture key={image || 'none'} src={image} credit={card.credit} />}
              <div className="st-motion-body">
                {card.isNext ? (
                  <>
                    <h3 className="st-motion-kicker">NEXT LAUNCH</h3>
                    {next ? (
                      <>
                        <p className="st-motion-name">{launch.name}</p>
                        <p className="st-motion-meta">UPCOMING · {describeDate(launch.net, launch.net_precision)?.label}</p>
                        <CountdownUnits timeLeft={timeLeft} />
                        {launch.mission_description && <p className="st-motion-text">{launch.mission_description}</p>}
                      </>
                    ) : (
                      <p className="st-motion-meta">{now == null ? 'SYNCING...' : 'AWAITING A CONFIRMED LAUNCH TIME'}</p>
                    )}
                  </>
                ) : (
                  <>
                    <p className="st-motion-meta"><span className="st-motion-status">{card.status}</span>{card.kind}</p>
                    <h3 className="st-motion-name">{card.title}</h3>
                    <p className="st-motion-date">{card.date}</p>
                    {card.description && <p className="st-motion-text">{card.description}</p>}
                    {card.link && centred && (
                      <a className="st-motion-link" href={card.link} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                        SOURCE ↗
                      </a>
                    )}
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>
      <p className="st-motion-count">{current + 1} / {count} · EVENT DATA: THE SPACE DEVS</p>
    </div>
  );
                  }
