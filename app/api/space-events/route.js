import { NextResponse } from 'next/server';

// Space events and ongoing station expeditions from Launch Library 2 (The Space
// Devs), the same provider scripts/sync-launches.js already uses.
// The free tier allows very few requests per hour, so results are cached in
// memory and at the CDN. Nothing is ever invented: a failed feed is just empty.
export const dynamic = 'force-dynamic';

const BASE = 'https://ll.thespacedevs.com/2.3.0';
const FRESH_MS = 30 * 60 * 1000;
const STALE_LIMIT_MS = 6 * 60 * 60 * 1000; // older copies are not served
const RETRY_MS = 5 * 60 * 1000;

const cache = { events: null, stations: null };

async function load(key, path) {
  const entry = cache[key];
  const now = Date.now();
  if (entry && now < entry.nextTry) return now - entry.at < STALE_LIMIT_MS ? entry.results : [];
  try {
    const res = await fetch(`${BASE}${path}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
      headers: { Accept: 'application/json', 'User-Agent': 'SpaceTec-Space-In-Motion/1.0' },
    });
    if (!res.ok) throw new Error(`Launch Library ${res.status}`);
    const results = (await res.json()).results;
    if (!Array.isArray(results)) throw new Error('Unexpected Launch Library response');
    cache[key] = { results, at: now, nextTry: now + FRESH_MS };
    return results;
  } catch (error) {
    console.error(`Space events (${key}) fetch failed:`, error.message);
    const usable = entry && now - entry.at < STALE_LIMIT_MS;
    cache[key] = { results: usable ? entry.results : [], at: usable ? entry.at : 0, nextTry: now + RETRY_MS };
    return cache[key].results;
  }
}

export async function GET() {
  const [events, stations] = await Promise.all([
    load('events', '/events/upcoming/?limit=40'),
    load('stations', '/space_stations/?limit=40'),
  ]);
  const ok = events.length > 0 || stations.length > 0;
  return NextResponse.json(
    { events, stations },
    { headers: { 'Cache-Control': ok ? 'public, s-maxage=1800, stale-while-revalidate=600' : 'no-store' } }
  );
}
