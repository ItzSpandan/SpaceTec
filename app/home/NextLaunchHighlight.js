'use client';

import { useEffect, useState } from 'react';
import CountdownUnits from './CountdownUnits';

// Desktop-only NEXT LAUNCH highlight. It owns its one-second clock so the rest
// of the homepage does not re-render with it.

// Same rule as the launch detail view: only a Minute/Second precision NET is a
// real liftoff time. Coarser dates are placeholders and are never counted down.
const EXACT = ['Minute', 'Second'];

function pickNextLaunch(launches, now, isLaunchPast) {
  let best = null;
  let bestTime = Infinity;
  for (const launch of launches || []) {
    if (!launch?.name || !launch.net || !EXACT.includes(launch.net_precision)) continue;
    const time = new Date(launch.net).getTime();
    if (!Number.isFinite(time) || time <= now || time >= bestTime) continue;
    if (isLaunchPast(launch) || /hold|cancel|scrub/i.test(launch.status || '')) continue;
    best = launch;
    bestTime = time;
  }
  return best ? { launch: best, time: bestTime } : null;
}

export default function NextLaunchHighlight({ launches, isLaunchPast, onSelect }) {
  // null until mounted, so the server and first client render always match
  const [now, setNow] = useState(null);

  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const next = now == null ? null : pickNextLaunch(launches, now, isLaunchPast);
  const left = next ? next.time - now : 0;
  const timeLeft = next && {
    days: Math.floor(left / 86400000),
    hours: Math.floor((left % 86400000) / 3600000),
    minutes: Math.floor((left % 3600000) / 60000),
    seconds: Math.floor((left % 60000) / 1000),
  };

  return (
    <div
      className="st-next"
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
    >
      <span className="st-next-label">NEXT LAUNCH</span>
      {next ? (
        <>
          <span className="st-next-name">{next.launch.name}</span>
          <CountdownUnits timeLeft={timeLeft} />
        </>
      ) : (
        <span className="st-next-name st-next-empty">
          {now == null ? 'SYNCING...' : 'AWAITING A CONFIRMED LAUNCH TIME'}
        </span>
      )}
    </div>
  );
}
