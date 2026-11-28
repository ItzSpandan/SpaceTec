// Server-only APOD data layer. Import this from server components / route
// handlers ONLY — it reads SUPABASE_SERVICE_ROLE_KEY and NASA_API_KEY, which
// must never reach the browser (neither name has the NEXT_PUBLIC_ prefix).
//
// Fallback priority implemented by getHomepageApod():
//   1. today's live APOD from NASA (validated, image reachable) -> archived
//   2. today's APOD already saved in the archive
//   3. most recent valid archived APOD (flagged isToday:false)
//   4. null  (UI shows a clean monochrome fallback — no logo, no stock photo)

export const APOD_TABLE = 'apod_archive';

const NASA_URL = 'https://api.nasa.gov/planetary/apod';
const FETCH_TIMEOUT_MS = 6000;
const IMAGE_CHECK_TIMEOUT_MS = 4000;
const LIVE_OK_TTL_MS = 30 * 60 * 1000; // re-ask NASA at most every 30 min per instance
const LIVE_FAIL_TTL_MS = 2 * 60 * 1000; // after a failure, retry after 2 min (auto-recovery, no hammering)
const IMAGE_OK_TTL_MS = 60 * 60 * 1000;
const SAVE_TTL_MS = 6 * 60 * 60 * 1000; // don't re-upsert an unchanged record more than every 6 h per instance

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

// NASA publishes APODs on US Eastern time, so "today" means today in
// America/New_York — not the server's (UTC) or the visitor's local date.
export function apodTodayET(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return parts; // en-CA => YYYY-MM-DD
}

function isRealDate(s) {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

// ---------------------------------------------------------------------------
// Validation / normalisation
// ---------------------------------------------------------------------------

function cleanHttpUrl(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  let u;
  try {
    u = new URL(trimmed);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  // apod.nasa.gov serves everything over https; avoid mixed-content blocking.
  if (u.protocol === 'http:') u.protocol = 'https:';
  return u.toString();
}

function cleanText(value) {
  if (typeof value !== 'string') return null;
  const t = value.trim();
  return t.length ? t : null;
}

// NASA's own placeholder / logo assets must never be shown as the APOD.
function looksLikeNasaLogo(url) {
  return /nasa[-_]?(logo|meatball|worm)|\/logo/i.test(url || '');
}

// Accepts either NASA's raw API shape (media_type, hdurl, ...) or an archive
// row (apod_date, hd_url, ...). Returns a normalised record or null.
export function normalizeApod(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;

  const date = raw.date ?? raw.apod_date;
  if (!isRealDate(date)) return null;

  const title = cleanText(raw.title);
  const explanation = cleanText(raw.explanation);
  if (!title || !explanation) return null;

  const mediaType = raw.media_type ?? raw.mediaType;
  if (mediaType !== 'image' && mediaType !== 'video') return null; // 'other' etc. are not renderable

  const url = cleanHttpUrl(raw.url);
  if (!url) return null;
  if (mediaType === 'image' && looksLikeNasaLogo(url)) return null;

  const hdUrl = mediaType === 'image' ? cleanHttpUrl(raw.hdurl ?? raw.hd_url) : null;
  const thumbnailUrl = mediaType === 'video' ? cleanHttpUrl(raw.thumbnail_url ?? raw.thumbnailUrl) : null;

  return {
    date,
    title,
    explanation,
    mediaType,
    url,
    hdUrl: hdUrl && !looksLikeNasaLogo(hdUrl) ? hdUrl : null,
    thumbnailUrl,
    copyright: cleanText(raw.copyright),
    serviceVersion: cleanText(raw.service_version ?? raw.serviceVersion),
  };
}

function toRow(apod, rawResponse) {
  return {
    apod_date: apod.date,
    title: apod.title,
    explanation: apod.explanation,
    media_type: apod.mediaType,
    url: apod.url,
    hd_url: apod.hdUrl,
    thumbnail_url: apod.thumbnailUrl,
    copyright: apod.copyright,
    service_version: apod.serviceVersion,
    raw: rawResponse ?? null,
    fetched_at: new Date().toISOString(),
  };
}

function rowToApod(row) {
  return normalizeApod({ ...row, date: row?.apod_date });
}

// ---------------------------------------------------------------------------
// Live fetch (with per-instance TTL memo so we don't hit NASA every request)
// ---------------------------------------------------------------------------

const memo = globalThis.__spacetecApodMemo || (globalThis.__spacetecApodMemo = {
  live: null, // { at, ttl, result: { apod, raw } | null }
  images: new Map(), // url -> { at, ok }
  saved: new Map(), // date -> { at, key }
});

async function fetchWithTimeout(url, opts = {}, ms = FETCH_TIMEOUT_MS, fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetchImpl(url, { ...opts, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// Returns { apod, raw } for a valid live APOD, or null on ANY failure
// (network, timeout, non-2xx, bad JSON, missing/invalid fields).
async function fetchLiveApod({ fetchImpl = fetch, now = Date.now() } = {}) {
  if (memo.live && now - memo.live.at < memo.live.ttl) return memo.live.result;

  let result = null;
  try {
    const apiKey = process.env.NASA_API_KEY || 'DEMO_KEY';
    const res = await fetchWithTimeout(
      `${NASA_URL}?api_key=${encodeURIComponent(apiKey)}&thumbs=true`,
      { cache: 'no-store', headers: { Accept: 'application/json' } },
      FETCH_TIMEOUT_MS,
      fetchImpl
    );
    if (!res.ok) throw new Error(`NASA APOD HTTP ${res.status}`);
    let raw;
    try {
      raw = await res.json();
    } catch {
      throw new Error('NASA APOD returned invalid JSON');
    }
    const apod = normalizeApod(raw);
    if (!apod) throw new Error('NASA APOD response failed validation');
    result = { apod, raw };
  } catch (err) {
    console.error('APOD live fetch failed:', err?.message || err);
    result = null;
  }

  memo.live = { at: now, ttl: result ? LIVE_OK_TTL_MS : LIVE_FAIL_TTL_MS, result };
  return result;
}

// An image APOD is only accepted as "live" if its image URL actually serves
// an image. (Browsers can't tell the server about a broken <img>, so this is
// the server-side half of "returned image cannot be loaded".)
async function imageIsReachable(url, { fetchImpl = fetch, now = Date.now() } = {}) {
  const hit = memo.images.get(url);
  if (hit && now - hit.at < IMAGE_OK_TTL_MS) return hit.ok;
  let ok = false;
  try {
    const res = await fetchWithTimeout(url, { method: 'HEAD', cache: 'no-store' }, IMAGE_CHECK_TIMEOUT_MS, fetchImpl);
    const type = res.headers?.get?.('content-type') || '';
    ok = res.ok && /^image\//i.test(type);
  } catch {
    ok = false;
  }
  memo.images.set(url, { at: now, ok });
  return ok;
}

// ---------------------------------------------------------------------------
// Supabase archive (service-role, server-side only)
// ---------------------------------------------------------------------------

// supabase-js is imported lazily so this module (and its tests) load without it.
async function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const { createClient } = await import('@supabase/supabase-js');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

// Reads work with the service key if present, otherwise the anon key (the
// migration gives the table a public SELECT policy). Writes need the service key.
async function getReadClient() {
  const admin = await getAdminClient();
  if (admin) return admin;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return null;
  const { createClient } = await import('@supabase/supabase-js');
  return createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function saveApodToArchive(apod, rawResponse, { client, now = Date.now() } = {}) {
  const key = `${apod.title}|${apod.url}|${apod.hdUrl}|${apod.copyright}`;
  const prior = memo.saved.get(apod.date);
  if (prior && prior.key === key && now - prior.at < SAVE_TTL_MS) return { saved: false, reason: 'recently-saved' };

  const db = client || (await getAdminClient());
  if (!db) {
    console.warn('APOD archive: SUPABASE_SERVICE_ROLE_KEY not configured — not saving.');
    return { saved: false, reason: 'no-service-key' };
  }
  // onConflict on the date primary key: same date => update in place; any other
  // date is a different row, so older days are never overwritten.
  const { error } = await db.from(APOD_TABLE).upsert(toRow(apod, rawResponse), { onConflict: 'apod_date' });
  if (error) {
    console.error('APOD archive save failed:', error.message || error);
    return { saved: false, reason: 'db-error' };
  }
  memo.saved.set(apod.date, { at: now, key });
  return { saved: true };
}

async function readArchivedForDate(date, client) {
  const db = client || (await getReadClient());
  if (!db) return null;
  const { data, error } = await db.from(APOD_TABLE).select('*').eq('apod_date', date).maybeSingle();
  if (error) {
    console.error('APOD archive read (date) failed:', error.message || error);
    return null;
  }
  return data ? rowToApod(data) : null;
}

async function readMostRecentArchived(onOrBefore, client) {
  const db = client || (await getReadClient());
  if (!db) return null;
  const { data, error } = await db
    .from(APOD_TABLE)
    .select('*')
    .lte('apod_date', onOrBefore)
    .order('apod_date', { ascending: false })
    .limit(10);
  if (error) {
    console.error('APOD archive read (recent) failed:', error.message || error);
    return null;
  }
  // newest row that still passes validation
  for (const row of data || []) {
    const apod = rowToApod(row);
    if (apod) return apod;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------

// Returns:
//   { apod, isToday, source } where source is 'live' | 'archive-today' | 'archive-previous'
//   or null when nothing valid exists anywhere (UI shows the monochrome fallback).
export async function getHomepageApod({ fetchImpl = fetch, client, now = new Date() } = {}) {
  const today = apodTodayET(now);

  // Priority 1 — today's live APOD
  const live = await fetchLiveApod({ fetchImpl, now: now.getTime() });
  if (live) {
    const { apod, raw } = live;
    const imageOk = apod.mediaType === 'video' ? true : await imageIsReachable(apod.url, { fetchImpl, now: now.getTime() });
    if (imageOk) {
      // Archive whatever NASA served (keyed by ITS date). Failure to save never blocks display.
      try {
        await saveApodToArchive(apod, raw, { client, now: now.getTime() });
      } catch (err) {
        console.error('APOD archive save threw:', err?.message || err);
      }
      return { apod, isToday: apod.date === today, source: 'live' };
    }
    console.error('APOD live image unreachable; falling back to archive.');
  }

  // Priority 2 — today's saved APOD
  try {
    const savedToday = await readArchivedForDate(today, client);
    if (savedToday) return { apod: savedToday, isToday: true, source: 'archive-today' };

    // Priority 3 — most recent previously saved APOD (never labelled as today's)
    const previous = await readMostRecentArchived(today, client);
    if (previous) return { apod: previous, isToday: previous.date === today, source: 'archive-previous' };
  } catch (err) {
    console.error('APOD archive lookup failed:', err?.message || err);
  }

  // Priority 4 — caller renders the clean monochrome fallback
  return null;
}

// Used by scripts/sync-apod.mjs (GitHub Actions cron) so a day is archived even
// if nobody visits the homepage. Fetches live, validates, saves; never reads
// from the archive. Returns { ok, date?, saved?, reason? }.
export async function syncLiveApodToArchive({ fetchImpl = fetch, client } = {}) {
  const live = await fetchLiveApod({ fetchImpl });
  if (!live) return { ok: false, reason: 'live-fetch-failed' };
  const { apod, raw } = live;
  if (apod.mediaType === 'image' && !(await imageIsReachable(apod.url, { fetchImpl }))) {
    return { ok: false, date: apod.date, reason: 'image-unreachable' };
  }
  const res = await saveApodToArchive(apod, raw, { client });
  return { ok: res.saved || res.reason === 'recently-saved', date: apod.date, saved: res.saved, reason: res.reason };
}

// Test hook
export function __resetApodMemoForTests() {
  memo.live = null;
  memo.images.clear();
  memo.saved.clear();
}
