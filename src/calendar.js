import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CURRENCIES, UA, WINDOWS } from './config.js';
import { parseNumber } from './enrich.js';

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
    if (!currency && r.impact !== 'Holiday') continue;
    const eventAt = new Date(r.date).toISOString();
    const id = createHash('sha1').update(`${r.title}|${r.country}|${eventAt}`).digest('hex').slice(0, 16);
    events.push({
      id,
      title: r.title,
      currency: currency || 'USD',
      event_at: eventAt,
      impact: resolveCalendarImpact(r.title, currency || 'USD', r.impact || 'Low'),
      forecast: r.forecast || null,
      previous: r.previous || null,
      actual: r.actual || null,
      news_item_id: null,
      prealerted: 0,
    });
  }
  // H10: ForexFactory sometimes lists the same release twice about an hour apart; keep the first one
  events.sort((a, b) => Date.parse(a.event_at) - Date.parse(b.event_at));
  const kept = [];
  for (const e of events) {
    const prev = kept.find((p) => p.title === e.title && p.currency === e.currency && Math.abs(Date.parse(p.event_at) - Date.parse(e.event_at)) <= 90 * 60_000);
    if (prev) { if (!prev.actual && e.actual) prev.actual = e.actual; continue; }
    kept.push(e);
  }
  return { events: kept, week_start: weekStart(), source: FF };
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
      return calState.last;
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
      return calState.last;
    }
    throw err;
  }
}

const MATCH_MS = 18 * 3600_000;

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

function kindsCompatible(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  if (a === 'pmi' && b.startsWith('pmi')) return true;
  if (b === 'pmi' && a.startsWith('pmi')) return true;
  return false;
}

function wordOverlap(a, b) {
  const na = norm(a); const nb = norm(b);
  if (!na || !nb) return false;
  if (na.includes(nb) || nb.includes(na)) return true;
  const wa = new Set(na.split(' ').filter((w) => w.length > 3));
  const wb = nb.split(' ').filter((w) => w.length > 3);
  return wb.filter((w) => wa.has(w)).length >= 2;
}

function matchQuality(news, event) {
  const PLACE_CUR = { us: 'USD', de: 'EUR', fr: 'EUR', ez: 'EUR', gb: 'GBP', jp: 'JPY', au: 'AUD', nz: 'NZD', ca: 'CAD' };
  const newsCurs = news.currencies?.length ? news.currencies : (PLACE_CUR[eventPlace(news.title)] ? [PLACE_CUR[eventPlace(news.title)]] : []);
  if (!newsCurs.includes(event.currency)) return -Infinity;
  // a headline about a change figure (MoM, YoY...) must not fill an event that is not a change figure
  const CHG = /\b(?:change|mom|qoq|yoy|m\/m|q\/q|y\/y)\b/i;
  if (CHG.test(news.title || '') && !CHG.test(event.title || '')) return -Infinity;
  // H1: a headline about one period (m/m, y/y, q/q) or a core/trimmed-mean measure must not fill an event of another kind
  const PERIOD = (s) => { const t = String(s || '').toLowerCase(); if (/\b(?:mom|m\/m)\b/.test(t)) return 'm'; if (/\b(?:yoy|y\/y)\b/.test(t)) return 'y'; if (/\b(?:qoq|q\/q)\b/.test(t)) return 'q'; return null; };
  const perN = PERIOD(news.title); const perE = PERIOD(event.title);
  if (perN && perE && perN !== perE) return -Infinity;
  const CORE = /\b(?:trimmed|underlying|median|core)\b/i;
  if (CORE.test(news.title || '') !== CORE.test(event.title || '')) return -Infinity;
  const ISM = /\bism\b/i;
  if (ISM.test(news.title || '') !== ISM.test(event.title || '')) return -Infinity;
  const dt = Math.abs(Date.parse(event.event_at) - Date.parse(news.published_at));
  if (!Number.isFinite(dt) || dt > MATCH_MS) return -Infinity;
  const kn = eventFamily(news.title);
  const ke = eventFamily(event.title);
  const pn = eventPlace(news.title);
  const pe = eventPlace(event.title);
  if (pn && pe && pn !== pe) return -Infinity;
  // ENZO 2026-11-04: en EUR el evento sin pais es la zona euro; un titular de pais (it/es/de/fr) no puede llenarlo ni viceversa
  if (event.currency === 'EUR' && (pn || 'ez') !== (pe || 'ez')) return -Infinity;
  if (kn && ke && !kindsCompatible(kn, ke)) return -Infinity;
  if (kn && ke && kindsCompatible(kn, ke)) {
    let q = 1 - dt / MATCH_MS;
    if (kn === ke) q += 2;
    else q += 0.6;
    if (pn && pe && pn === pe) q += 2;
    return q;
  }
  if (wordOverlap(news.title, event.title)) return 0.5 + (1 - dt / MATCH_MS);
  return -Infinity;
}

function actualFromTitle(title) {
  const m = /\bActual\s*:?\s*\(?\s*(-?\d[\d.,]*\s*[%KMB]?)\s*\)?/i.exec(String(title || ''));
  if (m) return m[1].replace(/\s+/g, '');
  // ENZO 2026-11-04: formato InvestingLive "<dato> 7.523m vs 7.100m estimate|expected"
  const v = /(-?\d[\d.,]*\s*[%kmb]?)\s+vs\.?\s+-?\d[\d.,]*\s*[%kmb]?\s+(?:estimate|expected|exp|consensus)/i.exec(String(title || ''));
  return v ? v[1].replace(/\s+/g, '').toUpperCase() : null;
}


// ENZO 2026-11-04 (orden CIRO #6): normaliza `actual` de forma general, sin parches por evento.
// 1) UNIDAD: si el actual llega sin unidad (p.ej. "86") y forecast/previous del calendario la traen ("67K"), hereda esa unidad.
// 2) SIGNO: los titulares (InvestingLive) omiten el signo de los déficits ("105.0b vs 108.0b expected"). Solo si el forecast
//    del titular es positivo y su magnitud coincide (±3%) con un forecast del calendario NEGATIVO, el actual se marca negativo.
//    Sin esa evidencia el signo no se toca.
const NUM_RE = /^\s*(-?)(\d[\d.,]*)\s*([%KMBT]?)\s*$/i;
function splitNum(v) {
  const m = NUM_RE.exec(String(v ?? ''));
  if (!m) return null;
  const n = Number(m[2].replace(/,/g, ''));
  return Number.isFinite(n) ? { neg: m[1] === '-', mag: n, unit: m[3].toUpperCase() } : null;
}
export function normalizeActual(actual, event, newsForecast = null) {
  const a = splitNum(actual);
  if (!a) return actual;
  const f = splitNum(event?.forecast);
  const p = splitNum(event?.previous);
  let unit = a.unit;
  if (!unit) unit = (f && f.unit) || (p && p.unit) || '';
  let neg = a.neg;
  if (!neg && f && f.neg) {
    const nf = Number(newsForecast);
    if (Number.isFinite(nf) && nf > 0 && f.mag > 0 && Math.abs(nf - f.mag) / f.mag <= 0.03) neg = true;
  }
  const raw = String(actual).replace(/\s+/g, '');
  const body = /^-?(\d[\d.,]*)/.exec(raw)[1];
  return `${neg ? '-' : ''}${body}${unit}`;
}

export function linkNewsToCalendar(news, events) {
  const bestQForEvent = new Map();
  for (const n of news) {
    const nAct = n.actual || actualFromTitle(n.title);
    if (!nAct && !n.forecast) continue;
    let best = null;
    let bestQ = 0.2;
    for (const e of events) {
      const q = matchQuality(n, e);
      if (q > bestQ) {
        bestQ = q;
        best = e;
      }
    }
    if (!best) continue;
    n.calendar_title = best.title;
    if (best.impact === 'High') n.impact = Math.max(n.impact || 1, 4);
    const prevQ = bestQForEvent.get(best.id) || 0;
    if (bestQ >= prevQ) {
      bestQForEvent.set(best.id, bestQ);
      best.news_item_id = n.id || best.news_item_id;
      if (nAct) best.actual = normalizeActual(nAct, best, n.forecast);
    } else if (nAct && !best.actual) {
      best.actual = normalizeActual(nAct, best, n.forecast);
    }
  }
  for (const e of events) if (e.actual != null) e.actual = normalizeActual(e.actual, e);
}

function norm(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9% ]/g, ' ').replace(/\s+/g, ' ').trim();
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
