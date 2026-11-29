// Server-only APOD data layer. Import from server components / route handlers
// ONLY — it reads SUPABASE_SERVICE_ROLE_KEY and NASA_API_KEY (no NEXT_PUBLIC_
// prefix, so they never reach the browser).
//
// WHY THIS CHANGED: NASA moved APOD to science.nasa.gov (Sept–Oct 2026). The
// legacy api.nasa.gov/planetary/apod endpoint now either errors (500/503/timeout)
// or answers EVERY date with placeholder data: title "NASA Science" and the NASA
// LOGO as `url`/`hdurl`. The old homepage used that `url` as the background, which
// is the "NASA logo instead of the APOD" bug. NASA archives the legacy endpoint on
// 2026-12-01. The primary source is now NASA's WordPress API:
//   https://science.nasa.gov/wp-json/wp/v2/apod-basic   (no API key)
//
// Result priority for getHomepageApod():
//   1. today's live APOD (new API; legacy API only as a secondary source)
//   2. today's saved APOD in the archive
//   3. most recent valid archived APOD (isToday:false)
//   4. null  -> homepage keeps its existing non-APOD backgrounds
//
// Archive (Supabase) problems can NEVER block a valid live APOD: every database
// call is time-boxed and wrapped, and the live result is returned regardless.

export const APOD_TABLE = 'apod_archive';

const SCIENCE_BASE = 'https://science.nasa.gov/wp-json/wp/v2/apod-basic';
const LEGACY_URL = 'https://api.nasa.gov/planetary/apod';
const SITE_ORIGIN = 'https://science.nasa.gov';

const SCIENCE_TIMEOUT_MS = 4500;
const LEGACY_TIMEOUT_MS = 3000;
const LIVE_BUDGET_MS = 8000; // whole live phase (all sources)
const DB_READ_BUDGET_MS = 3000;
const DB_WRITE_BUDGET_MS = 2500;
const LIVE_OK_TTL_MS = 30 * 60 * 1000;
const LIVE_FAIL_TTL_MS = 2 * 60 * 1000;
const SAVE_TTL_MS = 6 * 60 * 60 * 1000;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UA = 'SpaceTec/1.0 (APOD background; +https://github.com/ItzSpandan/SpaceTec)';

// ---------------------------------------------------------------------------
// Dates (NASA publishes on US Eastern time)
// ---------------------------------------------------------------------------

export function apodTodayET(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now); // en-CA => YYYY-MM-DD
}

function isRealDate(s) {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function toYYMMDD(isoDate) {
  return isoDate.slice(2).replace(/-/g, '');
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

function deriveDate(entry) {
  const slug = typeof entry.slug === 'string' ? entry.slug : '';
  if (/^\d{6}$/.test(slug)) {
    const d = `20${slug.slice(0, 2)}-${slug.slice(2, 4)}-${slug.slice(4, 6)}`;
    if (isRealDate(d)) return d;
  }
  const link = `${entry.link || ''} ${slug}`;
  const m = link.match(/apod-(\d{4})-([a-z]+)-(\d{1,2})/i);
  if (m) {
    const mi = MONTHS.indexOf(m[2].toLowerCase());
    if (mi >= 0) {
      const d = `${m[1]}-${String(mi + 1).padStart(2, '0')}-${String(Number(m[3])).padStart(2, '0')}`;
      if (isRealDate(d)) return d;
    }
  }
  for (const c of [entry.apod_date, entry.date]) {
    if (typeof c === 'string' && isRealDate(c.slice(0, 10))) return c.slice(0, 10);
  }
  return null;
}

// ---------------------------------------------------------------------------
// Text / URL helpers
// ---------------------------------------------------------------------------

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };

function decodeEntities(s) {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&([a-z]+);/gi, (m, n) => (NAMED[n.toLowerCase()] ?? m));
}

function htmlToText(html) {
  if (typeof html !== 'string') return '';
  return decodeEntities(
    html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n\n')
      .replace(/<[^>]*>/g, '')
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function cleanExplanationText(html) {
  let t = htmlToText(html).replace(/^Explanation:\s*/i, '');
  const cut = t.search(/\n\s*(Tomorrow'?s picture|Almost Hyperspace|APOD Public Talk|Random APOD Generator|Yesterday'?s Image)/i);
  if (cut > 0) t = t.slice(0, cut);
  return t.trim();
}

function cleanCreditText(html) {
  let t = htmlToText(html);
  for (let i = 0; i < 3; i += 1) {
    t = t.replace(/^(image|video|illustration|animation|composite|processing)?\s*(credit|copyright|license)(\s*(&|and)\s*(credit|copyright|license))?\s*:?\s*/i, '');
  }
  return t.replace(/\s+/g, ' ').trim();
}

function rendered(v) {
  if (typeof v === 'string') return v;
  if (v && typeof v === 'object' && typeof v.rendered === 'string') return v.rendered;
  return '';
}

function resolveUrl(value) {
  if (typeof value !== 'string') return null;
  let v = value.trim();
  if (!v) return null;
  if (v.startsWith('//')) v = `https:${v}`;
  else if (v.startsWith('/')) v = `${SITE_ORIGIN}${v}`;
  let u;
  try {
    u = new URL(v);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.protocol === 'http:') u.protocol = 'https:';
  return u.toString();
}

// NASA's logo / placeholder / generic thumbnail assets are never APOD images.
function isPlaceholderMedia(url) {
  return /nasa[-_@]?logo|nasa[-_]?meatball|nasa[-_]?worm|\/logos?[\/._-]|news[-_]?thumbnail|placeholder|default[-_]?thumb/i.test(url || '');
}

const IMAGE_EXT_RE = /\.(jpe?g|png|gif|webp|avif)(\?|#|$)/i;
function looksLikeImageUrl(url) {
  if (!url) return false;
  if (IMAGE_EXT_RE.test(url)) return true;
  try {
    const u = new URL(url);
    return u.hostname === 'assets.science.nasa.gov' && /\/content\/dam\//.test(u.pathname);
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Normalisation — shared final validation
// ---------------------------------------------------------------------------

function cleanText(value) {
  if (typeof value !== 'string') return null;
  const t = value.trim();
  return t.length ? t : null;
}

// Accepts the legacy API shape (media_type, hdurl, ...) or an archive row
// (apod_date, hd_url, ...). Returns a normalised record, or null if unusable.
export function normalizeApod(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;

  const date = raw.date ?? raw.apod_date;
  if (!isRealDate(date)) return null;

  const title = cleanText(raw.title);
  const explanation = cleanText(raw.explanation);
  if (!title || !explanation) return null;
  if (/^nasa science$/i.test(title)) return null; // the legacy API's placeholder title

  const mediaType = raw.media_type ?? raw.mediaType;
  if (mediaType !== 'image' && mediaType !== 'video') return null;

  const url = resolveUrl(raw.url);
  if (!url) return null;
  if (mediaType === 'image' && isPlaceholderMedia(url)) return null;

  const hdRaw = resolveUrl(raw.hdurl ?? raw.hd_url);
  const hdUrl = mediaType === 'image' && hdRaw && !isPlaceholderMedia(hdRaw) && hdRaw !== url ? hdRaw : null;
  const thumbRaw = resolveUrl(raw.thumbnail_url ?? raw.thumbnailUrl);
  const thumbnailUrl = mediaType === 'video' && thumbRaw && !isPlaceholderMedia(thumbRaw) ? thumbRaw : null;

  return {
    date,
    title,
    explanation,
    mediaType,
    url,
    hdUrl,
    thumbnailUrl,
    copyright: cleanText(raw.copyright),
    serviceVersion: cleanText(raw.service_version ?? raw.serviceVersion),
  };
}

// science.nasa.gov WordPress entry -> normalised record.
// The real image is NOT `url` (that is the article page); it is read from the
// first <center> block of `basic_html` (the classic APOD template) and/or `hdurl`.
export function normalizeScienceApod(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;

  const date = deriveDate(entry);
  if (!date) return null;

  const title = htmlToText(rendered(entry.title));
  const explanation = cleanExplanationText(rendered(entry.explanation) || rendered(entry.excerpt));
  const html = rendered(entry.basic_html);
  const centerMatch = html.match(/<center[^>]*>([\s\S]*?)<\/center>/i);
  const block = centerMatch ? centerMatch[1] : html;

  const iframe = block.match(/<iframe[^>]+src=["']([^"']+)["']/i);
  const videoSrc = block.match(/<(?:source|video)[^>]+src=["']([^"']+)["']/i);
  const imgSrc = block.match(/<img[^>]+src=["']([^"']+)["']/i);
  const anchorHref = block.match(/<a[^>]+href=["']([^"']+)["'][^>]*>\s*<img/i);

  const entryHd = resolveUrl(entry.hdurl);
  const imgUrl = resolveUrl(imgSrc?.[1]);
  const anchorUrl = resolveUrl(anchorHref?.[1]);

  const embed = resolveUrl(iframe?.[1]) || resolveUrl(videoSrc?.[1]);
  const wantsVideo = entry.media_type === 'video' || !!embed;

  const pickImage = (...cands) => cands.find((c) => c && !isPlaceholderMedia(c) && looksLikeImageUrl(c)) || null;

  if (wantsVideo) {
    if (!embed) return null;
    return normalizeApod({
      date, title, explanation, media_type: 'video', url: embed,
      thumbnail_url: pickImage(imgUrl, entryHd),
      copyright: cleanCreditText(rendered(entry.copyright) || rendered(entry.credit)),
    });
  }

  const best = pickImage(anchorUrl, entryHd, imgUrl);
  if (!best) return null;
  const other = pickImage(entryHd, anchorUrl, imgUrl);
  return normalizeApod({
    date, title, explanation, media_type: 'image',
    url: best,
    hdurl: other && other !== best ? other : null,
    copyright: cleanCreditText(rendered(entry.copyright) || rendered(entry.credit)),
  });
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
// Network helpers
// ---------------------------------------------------------------------------

const memo = globalThis.__spacetecApodMemo2 || (globalThis.__spacetecApodMemo2 = {
  live: null, // { at, ttl, result }
  saved: new Map(), // date -> { at, key }
});

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Returns { ok, status, contentType, ms, json?, error? } — never throws.
async function fetchJson(url, { timeoutMs, fetchImpl = fetch } = {}) {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      cache: 'no-store',
      headers: { Accept: 'application/json', 'User-Agent': UA },
      signal: controller.signal,
    });
    const contentType = res.headers?.get?.('content-type') || '';
    const out = { ok: res.ok, status: res.status, contentType, ms: Date.now() - started };
    if (!res.ok) return { ...out, error: `HTTP ${res.status}` };
    try {
      out.json = await res.json();
    } catch {
      return { ...out, error: 'invalid JSON' };
    }
    return out;
  } catch (err) {
    return { ok: false, status: 0, contentType: '', ms: Date.now() - started, error: err?.name === 'AbortError' ? `timeout after ${timeoutMs}ms` : String(err?.message || err) };
  } finally {
    clearTimeout(timer);
  }
}

// One attempt against one source. Returns { ok, apod?, raw?, detail }.
export async function attemptSource(kind, { fetchImpl = fetch, today = apodTodayET() } = {}) {
  let url;
  let timeoutMs = SCIENCE_TIMEOUT_MS;
  if (kind === 'science-latest') url = `${SCIENCE_BASE}?per_page=1`;
  else if (kind === 'science-today') url = `${SCIENCE_BASE}/${toYYMMDD(today)}`;
  else {
    const key = process.env.NASA_API_KEY || 'DEMO_KEY';
    url = `${LEGACY_URL}?api_key=${encodeURIComponent(key)}&thumbs=true`;
    timeoutMs = LEGACY_TIMEOUT_MS;
  }

  const res = await fetchJson(url, { timeoutMs, fetchImpl });
  const detail = { source: kind, url: kind === 'legacy' ? LEGACY_URL : url, status: res.status, contentType: res.contentType, ms: res.ms };
  if (res.error) return { ok: false, detail: { ...detail, error: res.error } };

  const body = res.json;
  const entry = Array.isArray(body) ? body[0] : body;
  detail.topLevelKeys = entry && typeof entry === 'object' ? Object.keys(entry).slice(0, 40) : typeof entry;

  const apod = kind === 'legacy' ? normalizeApod(entry) : normalizeScienceApod(entry);
  if (!apod) {
    const why = kind === 'legacy' && entry && /^nasa science$/i.test(String(entry.title || ''))
      ? 'legacy API returned its placeholder ("NASA Science" + NASA logo)'
      : 'response failed validation (no valid date/title/explanation/media)';
    return { ok: false, detail: { ...detail, error: why, sample: entry && typeof entry === 'object' ? { title: rendered(entry.title) || entry.title, date: entry.date, slug: entry.slug, media_type: entry.media_type, url: entry.url, hdurl: entry.hdurl } : null } };
  }
  return { ok: true, apod, raw: entry, detail: { ...detail, date: apod.date, mediaType: apod.mediaType, imageUrl: apod.url } };
}

async function fetchLiveApod({ fetchImpl = fetch, now = Date.now(), today } = {}) {
  if (memo.live && now - memo.live.at < memo.live.ttl) return memo.live.result;

  let result = null;
  const run = async () => {
    for (const kind of ['science-latest', 'science-today', 'legacy']) {
      const r = await attemptSource(kind, { fetchImpl, today });
      if (r.ok) return { apod: r.apod, raw: r.raw, source: kind };
      console.error('APOD source failed:', JSON.stringify(r.detail));
    }
    return null;
  };
  try {
    result = await withTimeout(run(), LIVE_BUDGET_MS, 'APOD live phase');
  } catch (err) {
    console.error('APOD live phase failed:', err?.message || err);
    result = null;
  }
  memo.live = { at: now, ttl: result ? LIVE_OK_TTL_MS : LIVE_FAIL_TTL_MS, result };
  return result;
}

// ---------------------------------------------------------------------------
// Supabase archive (service role, server only)
// ---------------------------------------------------------------------------

async function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const { createClient } = await import('@supabase/supabase-js');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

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
  if (!db) return { saved: false, reason: 'no-service-key' };
  const { error } = await db.from(APOD_TABLE).upsert(toRow(apod, rawResponse), { onConflict: 'apod_date' });
  if (error) return { saved: false, reason: 'db-error', error: error.message || String(error) };
  memo.saved.set(apod.date, { at: now, key });
  return { saved: true };
}

async function readArchivedForDate(date, client) {
  const db = client || (await getReadClient());
  if (!db) return null;
  const { data, error } = await db.from(APOD_TABLE).select('*').eq('apod_date', date).maybeSingle();
  if (error) throw new Error(error.message || String(error));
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
  if (error) throw new Error(error.message || String(error));
  for (const row of data || []) {
    const apod = rowToApod(row);
    if (apod) return apod;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Public entry points
// ---------------------------------------------------------------------------

// -> { apod, isToday, source: 'live'|'archive-today'|'archive-previous' } | null
export async function getHomepageApod({ fetchImpl = fetch, client, now = new Date() } = {}) {
  const today = apodTodayET(now);

  // Priority 1 — live. Archiving is time-boxed and can never block or fail this.
  const live = await fetchLiveApod({ fetchImpl, now: now.getTime(), today });
  if (live) {
    try {
      const res = await withTimeout(saveApodToArchive(live.apod, live.raw, { client, now: now.getTime() }), DB_WRITE_BUDGET_MS, 'APOD archive save');
      if (!res.saved && res.reason !== 'recently-saved') console.error('APOD archive not saved:', res.reason, res.error || '');
    } catch (err) {
      console.error('APOD archive save failed (live APOD still shown):', err?.message || err);
    }
    return { apod: live.apod, isToday: live.apod.date === today, source: 'live' };
  }

  // Priority 2 — today's saved
  try {
    const savedToday = await withTimeout(readArchivedForDate(today, client), DB_READ_BUDGET_MS, 'APOD archive read');
    if (savedToday) return { apod: savedToday, isToday: true, source: 'archive-today' };
    // Priority 3 — latest valid archived (never labelled as today)
    const previous = await withTimeout(readMostRecentArchived(today, client), DB_READ_BUDGET_MS, 'APOD archive read');
    if (previous) return { apod: previous, isToday: previous.date === today, source: 'archive-previous' };
  } catch (err) {
    console.error('APOD archive lookup failed:', err?.message || err);
  }
  return null; // Priority 4 — homepage keeps its normal backgrounds
}

// Used by scripts/sync-apod.mjs (GitHub Actions) so a day is archived even if
// nobody visits. Fetch live -> validate -> save. Returns { ok, date?, saved?, reason? }.
export async function syncLiveApodToArchive({ fetchImpl = fetch, client } = {}) {
  const live = await fetchLiveApod({ fetchImpl });
  if (!live) return { ok: false, reason: 'live-fetch-failed' };
  const res = await saveApodToArchive(live.apod, live.raw, { client });
  return { ok: res.saved || res.reason === 'recently-saved', date: live.apod.date, saved: res.saved, reason: res.reason, error: res.error };
}

// Step-by-step report for /api/apod-debug. Never returns secrets.
export async function diagnoseApod({ fetchImpl = fetch, save = false } = {}) {
  const today = apodTodayET();
  const report = {
    todayET: today,
    env: {
      NASA_API_KEY: !!process.env.NASA_API_KEY,
      SUPABASE_URL: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
    },
    sources: [],
    chosen: null,
    archive: {},
  };
  let firstGood = null;
  for (const kind of ['science-latest', 'science-today', 'legacy']) {
    const r = await attemptSource(kind, { fetchImpl, today });
    report.sources.push(r.detail);
    if (r.ok && !firstGood) firstGood = r;
  }
  if (firstGood) {
    const a = firstGood.apod;
    report.chosen = { source: firstGood.detail.source, date: a.date, title: a.title, mediaType: a.mediaType, url: a.url, hdUrl: a.hdUrl, copyright: a.copyright, isToday: a.date === today };
    try {
      const head = await withTimeout(fetchImpl(a.url, { method: 'HEAD', cache: 'no-store' }), 5000, 'image HEAD');
      report.chosen.imageHead = { status: head.status, contentType: head.headers.get('content-type') };
    } catch (err) {
      report.chosen.imageHead = { error: String(err?.message || err) };
    }
  }
  try {
    const db = await getReadClient();
    if (!db) report.archive.read = 'no supabase credentials';
    else {
      const { count, error } = await db.from(APOD_TABLE).select('apod_date', { count: 'exact', head: true });
      report.archive.read = error ? `error: ${error.message}` : `ok, ${count} rows`;
    }
  } catch (err) {
    report.archive.read = `error: ${err?.message || err}`;
  }
  if (save && firstGood) {
    try {
      report.archive.save = await withTimeout(saveApodToArchive(firstGood.apod, firstGood.raw), DB_WRITE_BUDGET_MS, 'save');
    } catch (err) {
      report.archive.save = { error: String(err?.message || err) };
    }
  }
  return report;
}

export function __resetApodMemoForTests() {
  memo.live = null;
  memo.saved.clear();
}
