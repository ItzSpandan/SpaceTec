// Pure logic for SPACE IN MOTION: turns launch rows and Launch Library 2 data
// into cards. Only real records are used; anything unclear is left out.

export const MAX_CARDS = 10;
const DAY = 86400000;
const HORIZON = 90 * DAY;

// Same rule as the launch detail view: only a Minute/Second precision NET is a
// real liftoff time. Coarser dates are never counted down.
const EXACT = ['Minute', 'Second'];

const CREWED = /\bcrew[- ]?\d|crewed|soyuz ms|shenzhou|artemis (ii|iii|iv|v)\b|polaris|axiom|\bax-\d|vast-\d|astronaut|cosmonaut/i;
const NOTABLE = /starship|new glenn|\bsls\b|artemis|lunar|\bmoon\b|\bmars\b|asteroid|telescope/i;
const SCIENCE_TYPES = /lunar|planetary|astrophysics|heliophysics|human exploration/i;
const OFF = /hold|cancel|scrub/i;

export function pickNextLaunch(launches, now, isLaunchPast) {
  let best = null;
  let bestTime = Infinity;
  for (const launch of launches || []) {
    if (!launch?.name || !launch.net || !EXACT.includes(launch.net_precision)) continue;
    const time = new Date(launch.net).getTime();
    if (!Number.isFinite(time) || time <= now || time >= bestTime) continue;
    if (isLaunchPast(launch) || OFF.test(launch.status || '')) continue;
    best = launch;
    bestTime = time;
  }
  return best ? { launch: best, time: bestTime } : null;
}

// Returns { label, time, end } or null when the date is too vague to show.
export function describeDate(iso, precision) {
  const d = new Date(iso);
  const time = d.getTime();
  if (!iso || !Number.isFinite(time)) return null;
  const fmt = (opts) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...opts }).format(d).toUpperCase();
  const day = fmt({ day: 'numeric', month: 'short', year: 'numeric' });
  const clock = fmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  if (EXACT.includes(precision)) return { label: `${day} · ${clock} UTC`, time, end: time };
  if (precision === 'Hour') return { label: `${day} · ABOUT ${clock} UTC`, time, end: time + 3600000 };
  if (precision === 'Day') return { label: day, time, end: Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) };
  if (precision === 'Month') {
    return { label: fmt({ month: 'long', year: 'numeric' }), time, end: Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) };
  }
  return null;
}

// ISO-8601 duration such as P0DT6H30M
function durationMs(value) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(value || '');
  if (!m) return 0;
  const [, d = 0, h = 0, min = 0, s = 0] = m;
  return ((+d * 24 + +h) * 60 + +min) * 60000 + +s * 1000;
}

const safeUrl = (url) => (typeof url === 'string' && /^https:\/\//.test(url) ? url : null);

function launchCards(launches, now, isLaunchPast, skipId) {
  const cards = [];
  for (const launch of launches || []) {
    if (!launch?.name || launch.id === skipId || isLaunchPast(launch) || /cancel/i.test(launch.status || '')) continue;
    const date = describeDate(launch.net, launch.net_precision);
    if (!date || date.end <= now || date.time - now > HORIZON) continue;
    const text = `${launch.name} ${launch.mission_type || ''} ${launch.mission_orbit || ''}`;
    const crewed = CREWED.test(text) || /human exploration/i.test(launch.mission_type || '');
    // routine satellite launches stay in the Upcoming Global Launches section
    if (!crewed && !NOTABLE.test(text) && !SCIENCE_TYPES.test(launch.mission_type || '')) continue;
    cards.push({
      id: `launch-${launch.id}`,
      kind: crewed ? 'CREWED LAUNCH' : 'LAUNCH',
      title: launch.name,
      status: /hold|scrub/i.test(launch.status || '') ? 'POSTPONED / ON HOLD' : 'UPCOMING',
      date: date.label,
      time: date.time,
      description: launch.mission_description || '',
      image: safeUrl(launch.image_url),
      isLaunch: true,
      score: crewed ? 100 : 80,
    });
  }
  return cards;
}

function eventScore(type, text) {
  if (/eva|spacewalk/i.test(type)) return 95;
  if (/dock|undock|berth|landing|capture|release|splashdown/i.test(type)) return CREWED.test(text) ? 90 : 60;
  if (/flyby|insertion|touchdown/i.test(type)) return 75;
  if (/press/i.test(type)) return 30;
  return 50;
}

function eventCards(events, now) {
  const cards = [];
  for (const event of events || []) {
    const type = event?.type?.name || '';
    if (!event?.name) continue;
    // briefings are coverage of space activity, not activity themselves
    if (/briefing|conference|teleconference/i.test(event.name)) continue;
    const date = describeDate(event.date, event.date_precision?.name);
    if (!date || date.time - now > HORIZON) continue;
    const end = date.end + durationMs(event.duration);
    const live = event.webcast_live === true;
    const ongoing = live || (date.time <= now && now < end);
    if (!ongoing && end <= now) continue; // completed: removed
    cards.push({
      id: `event-${event.id}`,
      kind: type.toUpperCase() || 'SPACE EVENT',
      title: event.name,
      status: ongoing ? 'ONGOING' : 'UPCOMING',
      date: date.label,
      time: date.time,
      description: event.description || '',
      image: safeUrl(event.image?.image_url),
      credit: event.image?.credit || null,
      link: safeUrl(event.info_urls?.[0]?.url),
      score: eventScore(type, `${event.name} ${event.description || ''}`),
    });
  }
  return cards;
}

function expeditionCards(stations, now) {
  const cards = [];
  for (const station of stations || []) {
    if (station?.status?.name !== 'Active') continue;
    for (const expedition of station.active_expeditions || []) {
      const start = new Date(expedition.start).getTime();
      const end = expedition.end ? new Date(expedition.end).getTime() : null;
      if (!Number.isFinite(start) || start > now || (end && end <= now)) continue;
      cards.push({
        id: `expedition-${expedition.id}`,
        kind: 'CREW IN ORBIT',
        title: `${expedition.name} · ${station.name}`,
        status: 'ONGOING',
        date: `SINCE ${describeDate(expedition.start, 'Day').label}`,
        time: start,
        description: station.description || '',
        image: safeUrl(station.image?.image_url),
        credit: station.image?.credit || null,
        score: 55,
      });
    }
  }
  return cards;
}

// Cards after NEXT LAUNCH, most significant first, then soonest.
export function buildEventCards({ launches, events, stations, now, isLaunchPast, nextLaunchId }) {
  return [
    ...launchCards(launches, now, isLaunchPast, nextLaunchId),
    ...eventCards(events, now),
    ...expeditionCards(stations, now),
  ]
    .sort((a, b) => b.score - a.score || a.time - b.time)
    .slice(0, MAX_CARDS - 1);
}
