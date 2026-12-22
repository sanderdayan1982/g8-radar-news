import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CURRENCIES, UA, WINDOWS } from './config.js';
import { parseNumber } from './enrich.js';
import { disprovenEvidence } from './disprovenHeadlines.js';
import { linkReleases, RELEASE_RULE, capturedEarly } from './releaseMatch.js';

const FF = 'https://nfs.faireconomy.media/ff_calendar_thisweek.json';

function weekStart(d = new Date()) {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = x.getUTCDay() || 7;
  x.setUTCDate(x.getUTCDate() - day + 1);
  return x.toISOString().slice(0, 10);
}

async function fetchCalendarRemote() {
  const res = await fetch(FF, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(WINDOWS.fetchTimeoutMs) });
  if (!res.ok) throw new Error(`ForexFactory HTTP ${res.status}`);
  const rows = await res.json();
  const events = [];
  for (const r of rows) {
    const currency = CURRENCIES.includes(r.country) ? r.country : null;
    // Un festivo de un país fuera del G8 (China, por ejemplo) no es un festivo del dólar.
    if (!currency) continue;
    const eventAt = new Date(r.date).toISOString();
    const id = createHash('sha1').update(`${r.title}|${r.country}|${eventAt}`).digest('hex').slice(0, 16);
    events.push({
      id,
      title: r.title,
      currency,
      event_at: eventAt,
      impact: resolveCalendarImpact(r.title, currency || 'USD', r.impact || 'Low'),
      forecast: r.forecast || null,
      previous: r.previous || null,
      actual: null,
      news_item_id: null,
      prealerted: 0,
    });
  }
  // H10: ForexFactory sometimes lists the same release twice about an hour apart; keep the first one
  events.sort((a, b) => Date.parse(a.event_at) - Date.parse(b.event_at));
  const kept = [];
  for (const e of events) {
    const prev = kept.find((p) => p.title === e.title && p.currency === e.currency && Math.abs(Date.parse(p.event_at) - Date.parse(e.event_at)) <= 90 * 60_000);
    if (prev) continue;
    kept.push(e);
  }
  return { events: kept, week_start: weekStart(), source: FF, fetched_at: new Date().toISOString() };
}

// --- Limite de frecuencia del feed faireconomy (evita HTTP 429) ---
// Como maximo una peticion cada 30 minutos; copia local en disco; espera creciente tras un fallo (429 u otro).
const CAL_MIN_INTERVAL_MS = 1800_000;
const CAL_BACKOFF_START_MS = 15 * 60_000;
const CAL_BACKOFF_MAX_MS = 6 * 3600_000;
const CAL_BASE_DIR = (() => {
  if (process.env.RADARNEWS_DATA_DIR) return process.env.RADARNEWS_DATA_DIR;
  try {
    if (import.meta && import.meta.url) {
      return join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
    }
  } catch {
    // bundled CJS fallback
  }
  return '/tmp';
})();
const CAL_CACHE = join(CAL_BASE_DIR, 'ff_calendar_cache.json');
const calState = { loaded: false, last: null, lastOk: 0, backoff: 0, nextTry: 0 };

function loadCalCache() {
  try {
    const j = JSON.parse(readFileSync(CAL_CACHE, 'utf8'));
    if (j && Array.isArray(j.events) && j.week_start) {
      applyCalendarImpactOverrides(j.events);
      return j;
    }
  } catch { /* sin copia */ }
  return null;
}

function saveCalCache(r) {
  try {
    const tmp = `${CAL_CACHE}.tmp`;
    writeFileSync(tmp, JSON.stringify({ ...r, saved_at: Date.now() }));
    renameSync(tmp, CAL_CACHE);
  } catch { /* la copia en disco es opcional */ }
}

export async function fetchCalendar() {
  const now = Date.now();
  if (!calState.loaded) {
    calState.loaded = true;
    const c = loadCalCache();
    if (c) { calState.last = c; calState.lastOk = c.saved_at || 0; }
  }
  const cacheUsable = () => calState.last && calState.last.week_start === weekStart();
  if (now < calState.nextTry || (cacheUsable() && now - calState.lastOk < CAL_MIN_INTERVAL_MS)) {
    if (cacheUsable()) {
      applyCalendarImpactOverrides(calState.last.events);
      return { ...calState.last, failed: now < calState.nextTry };
    }
    throw new Error(`ForexFactory en espera tras error (reintento ${new Date(calState.nextTry).toISOString()})`);
  }
  try {
    const r = await fetchCalendarRemote();
    applyCalendarImpactOverrides(r.events);
    calState.last = r;
    calState.lastOk = now;
    calState.backoff = 0;
    calState.nextTry = 0;
    saveCalCache(r);
    return r;
  } catch (err) {
    calState.backoff = calState.backoff ? Math.min(calState.backoff * 2, CAL_BACKOFF_MAX_MS) : CAL_BACKOFF_START_MS;
    calState.nextTry = now + calState.backoff;
    if (cacheUsable()) {
      applyCalendarImpactOverrides(calState.last.events);
      return { ...calState.last, failed: true };
    }
    throw err;
  }
}

export function eventFamily(title) {
  const t = String(title || '').toLowerCase();
  if (/\bpmi\b|purchasing managers/.test(t)) {
    if (/composite/.test(t)) return 'pmi_comp';
    if (/service/.test(t)) return 'pmi_svc';
    if (/manufactur|\bmfg\b/.test(t)) return 'pmi_mfg';
    return 'pmi';
  }
  if (/\bm3\b|money[- ]?m3|money supply/.test(t)) return 'm3';
  if (/cbi (?:realized|realised) sales|cbi distributive/.test(t)) return 'cbi_sales';
  if (/durable goods/.test(t)) {
    if (/core|ex[ .-]*transportation/.test(t)) return 'durable_core';
    if (/ex[ .-]*defen[cs]e/.test(t)) return 'durable_exdef';
    return 'durable';
  }
  if (/case[- ]shiller|s&p\/cs|cs composite/.test(t)) return 'hpi_cs';
  if (/fhfa|^hpi\b/.test(t)) return 'hpi_fhfa';
  if (/core retail/.test(t)) return 'retail_core';
  if (/retail/.test(t)) return 'retail';
  if (/participation/.test(t)) return 'participation';
  if (/unemployment/.test(t)) return 'unemployment';
  if (/claims|jobless claims/.test(t)) return 'claims';
  if (/wage|labor cost|labour cost|earnings/.test(t)) return 'wages';
  if (/jobless|payroll|employment|job growth|\bnfp\b/.test(t)) return 'employment';
  if (/\bppi\b|producer price/.test(t)) return 'ppi';
  if (/\bwpi\b|wholesale price/.test(t)) return 'wpi';
  if (/\bcpi\b|\bipc\b|inflation/.test(t)) return 'cpi';
  if (/\bgdp\b|\bpib\b/.test(t)) return 'gdp';
  if (/housing|home sales|building permit/.test(t)) return 'housing';
  if (/trade balance|current account/.test(t)) return 'trade';
  if (/confidence|ifo|zew/.test(t)) return 'confidence';
  if (/industrial|factory|production/.test(t)) return 'production';
  return null;
}

export function eventPlace(title) {
  const t = String(title || '').toLowerCase();
  if (/french|france/.test(t)) return 'fr';
  if (/german|germany/.test(t)) return 'de';
  if (/ital(?:y|ian)/.test(t)) return 'it';
  if (/spain|spanish/.test(t)) return 'es';
  if (/\buk\b|britain|united kingdom|\bgfk\b/.test(t)) return 'gb';
  if (/\bu\.?s\.?\b|united states/.test(t)) return 'us';
  if (/japan|japanese/.test(t)) return 'jp';
  if (/australia|australian/.test(t)) return 'au';
  if (/new zealand|\bnz\b/.test(t)) return 'nz';
  if (/canada|canadian/.test(t)) return 'ca';
  if (/eurozone|euro zone|euro area/.test(t)) return 'ez';
  return null;
}

/** Cruce titular-agenda: reglas en releaseMatch.js. */
export function linkNewsToCalendar(news, events, options) {
  return linkReleases(news, events, options);
}

const DAY_MS = 86_400_000;

/**
 * Conserva las cifras ya probadas cuando se vuelve a leer la agenda. Si el evento cambió de hora se
 * reconoce por título y divisa, y la cifra solo sigue si salió después de la hora nueva.
 */
export function carryActuals(events, previous) {
  const proven = (previous || []).filter((e) => e?.actual != null && e.actual_evidence?.rule === RELEASE_RULE && !disprovenEvidence(e.actual_evidence));
  for (const e of events) {
    if (e.actual != null && e.actual_evidence?.rule === RELEASE_RULE) continue; // una cifra sin prueba no tapa a la probada
    const p = proven.find((x) => x.id === e.id)
      || proven.find((x) => x.title === e.title && x.currency === e.currency && Math.abs(Date.parse(x.event_at) - Date.parse(e.event_at)) <= DAY_MS);
    if (!p || !(Date.parse(p.actual_evidence.published_at) >= Date.parse(e.event_at)) || capturedEarly(p.actual_evidence, e.event_at)) continue;
    e.actual = p.actual;
    e.news_item_id = p.news_item_id || null;
    e.actual_evidence = p.actual_evidence;
  }
}

export function duePrealerts(events, now = Date.now()) {
  return events.filter((e) => e.impact === 'High'
    && !e.prealerted
    && Date.parse(e.event_at) - now <= 15 * 60_000
    && Date.parse(e.event_at) - now > 0);
}

export function turboEvent(events, now = Date.now()) {
  return events.find((e) => e.impact === 'High' && Math.abs(Date.parse(e.event_at) - now) <= 5 * 60_000) || null;
}

const G8_CALENDAR = new Set(['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD']);

/**
 * ForexFactory marca en Medium/Low varios datos G8 de primer nivel
 * (CB Consumer Confidence, ADP mensual, GDP Final UK, paro JPY, claims).
 * El override solo sube esos prints; no toca series semanales ni secundarias.
 */
export function resolveCalendarImpact(title, currency, feedImpact) {
  const impact = feedImpact || 'Low';
  if (impact === 'Holiday') return 'Holiday';
  if (!G8_CALENDAR.has(currency)) return impact;
  const t = String(title || '').toLowerCase();

  if (/\badp weekly\b/.test(t)) return impact;
  if (/\bgdp price\b/.test(t)) return impact;
  if (/\bcontinuing (?:jobless )?claims\b/.test(t)) return impact;

  if (currency === 'USD' && /\bcb consumer confidence\b/.test(t)) return 'High';
  if (/\b(?:michigan consumer sentiment|uom consumer sentiment|univ(?:ersity)? of michigan)\b/.test(t)) return 'High';
  if (/\badp(?:\s+non[- ]?farm(?:\s+employment change)?|\s+employment change)?\b/.test(t) && !/\bweekly\b/.test(t)) return 'High';
  if (/\b(?:non[- ]?farm(?:\s+employment change)?|nonfarm(?:\s+payrolls?)?|\bnfp\b|payrolls)\b/.test(t)) return 'High';
  if (/\bemployment change\b/.test(t) && !/\bweekly\b/.test(t)) return 'High';
  if (/\bunemployment rate\b/.test(t)) return 'High';
  if (/\b(?:unemployment claims|initial jobless claims|jobless claims|initial claims)\b/.test(t)) return 'High';
  if (/\bgdp\b/.test(t) && !/\bprice\b/.test(t)) return 'High';

  return impact;
}

function applyCalendarImpactOverrides(events) {
  if (!Array.isArray(events)) return events;
  for (const event of events) {
    if (!event) continue;
    event.impact = resolveCalendarImpact(event.title, event.currency, event.impact);
  }
  return events;
}

export { parseNumber, weekStart };
