import { isPromotional } from './sourceHealth.js';
import { splitNoise, isNoiseItem } from './noiseFilter.js';
import { createHash } from 'node:crypto';
import { assignsUsd, SOURCES, UA, ENGINE_NAME } from './config.js';
import { enrichRaw, parseMacro, surpriseZ, parseRss, parseTelegram, parseHtmlList, stripRnzSuffix, categorize, impactOf, repairStatsNzPublishedAt, FUTURE_PUBLISH_TOLERANCE_MS } from './enrich.js';
import { classifyItemMmtV4 } from './classifyCurrencies.js';
import { buildAgendaWindow } from './lockSeverity.js';
import { OP_VERSION, SHADOW_VERSION } from './shadowCalibration.js';
import { fetchCalendar, linkNewsToCalendar, carryActuals, turboEvent } from './calendar.js';
import { agendaStatus, ledgerAsEvents, keepUnexplained } from './agenda.js';
import { interventionOf } from './intervention.js';
import { withOfficialMeetings } from './cbMeetings.js';
import { fetchMarket } from './market.js';
import { isSnbBillsFallback, parseIssuedSnbBillsPdf } from './snbBills.js';
import { fetchPolymarketGeo } from './polymarketGeo.js';
import { buildPairRisk, buildRiskMap } from './riskMap.js';
import { sourceHealth, RELEASE } from './operations.js';
import { buildExecutionWindows, fetchFxvolShadow, resolvePublishedFxvolInput } from './executionWindows.js';
import { surpPublishEnabled } from './surp.js';
import { FEED_READERS } from './officialFeeds.js';
import { fillOfficialFigures } from './officialFigures.js';

/** Contrato IRIS publicado (Parte F + execution_windows, FLUJOS-01). Ningún campo fuera de esta lista salvo el bloque method cuando SURP_PUBLISH=true. */
export const IRIS_SCHEMA_VERSION = 'iris-g8-feed/v3-risk';

export function projectIrisFeed(input = {}) {
  const feed = {
    schema_version: IRIS_SCHEMA_VERSION,
    version: input.version,
    engine_version: input.engine_version,
    llm_calls: 0,
    generated_at: input.generated_at,
    health: input.health ?? null,
    coverage: input.coverage,
    risk_map: input.risk_map,
    pair_risk: input.pair_risk,
    agenda_window: input.agenda_window,
    polymarket_geo: input.polymarket_geo,
    execution_windows: Object.hasOwn(input, 'execution_windows')
      ? input.execution_windows
      : buildExecutionWindows(input.generated_at, input.fxvol),
    items: input.items,
  };
  if (surpPublishEnabled() && input.method != null) feed.method = input.method;
  return feed;
}

/**
 * Diccionario determinista de divisas G8 + XAU (Oro) en milisegundos (Cero llamadas a LLMs / Gemini).
 * RADAR-v5.1.2 (Sander, 11-nov-2026). Cada nombre completo admite una inicial intermedia
 * opcional: letra, punto opcional y espacio entre el nombre y el apellido.
 * «Philip Lane» y «Philip R. Lane». El límite \b del patrón se mantiene.
 */
const FULL_PERSONS = [
  'brad jones',
  'sarah hunter',
  'christopher kent',
  'antoine martin',
  'alan taylor',
  'philip lane',
  'nicolas vincent',
  'carolyn rogers',
  'john williams',
  'karen silk',
  'paul conway',
];

function allowMiddleInitial(re) {
  let src = re.source;
  for (const name of FULL_PERSONS) {
    if (!src.includes(name)) continue;
    const [first, last] = name.split(' ');
    src = src.replaceAll(name, `${first}(?: [a-z]\\.?)? ${last}`);
  }
  return new RegExp(src, re.flags);
}

const IRIS_USD_STRONG = allowMiddleInitial(/\b(usd|united states|dollar|greenback|dxy|fed\b|fomc|powell|waller|jefferson|john williams|bostic|barkin|kashkari|goolsbee|bowman|kugler|musalem|hammack|daly|treasury|ust\b|jackson hole|white house)\b/i);
const IRIS_USD_GENERIC = /\b(payrolls?|nonfarm|nfp\b|cpi\b|pce\b|ppi\b|ism\b|jolts|adp\b|michigan|tariff)\b/i;

export const IRIS_CURRENCY_RULES = {
  USD: {
    strong: IRIS_USD_STRONG,
    generic: IRIS_USD_GENERIC,
    test(text) {
      return assignsUsd(text, IRIS_USD_STRONG, IRIS_USD_GENERIC, IRIS_CURRENCY_RULES);
    },
  },
  EUR: allowMiddleInitial(/\b(eur\b|euro\b|eurozone|euro area|ecb\b|bce\b|lagarde|guindos|schnabel|philip lane|villeroy|nagel|knot|holzmann|cipollone|panetta|wunsch|kazaks|rehn|bundesbank|germany|german|bunds?|france|french|oat\b|italy|italian|btp\b|spain|eurostat|zew\b|ifo\b|portugal|portuguese|netherlands|dutch|belgium|belgian|austria|austrian|(?<!northern\s)ireland|(?<!northern\s)irish|greece|greek|finland|finnish|slovakia|slovak|slovenia|slovenian|lithuania|lithuanian|latvia|latvian|estonia|estonian|luxembourg|luxembourgish|malta|maltese|cyprus|cypriot|croatia|croatian)\b/i),
  GBP: allowMiddleInitial(/\b(gbp\b|sterling|pound|cable\b|boe\b|bank of england|mpc\b|bailey|pill\b|mann\b|greene\b|ramsden|breeden|lombardelli|dhingra|alan taylor|uk\b|u\.k\.|britain|british|ons\b|gilts?|chancellor|reeves|sunak|starmer|northern ireland)\b/i),
  JPY: /\b(jpy\b|yen\b|boj\b|bank of japan|ueda|himino|uchida|takata|tamura|nakagawa|noguchi|adachi|nakamura|japan|japanese|tokyo|tankan|jgb\b|mof\b|ministry of finance|kanda|mimura|katayama|ishiba|shunto|nikkei)\b/i,
  AUD: allowMiddleInitial(/\b(aud\b|aussie|rba\b|reserve bank of australia|bullock|hauser|sarah hunter|christopher kent|brad jones|australia|australian|abs\b|sydney|canberra|iron ore)\b/i),
  NZD: allowMiddleInitial(/\b(nzd\b|kiwi|rbnz|reserve bank of new zealand|ocr\b|orr\b|hawkesby|paul conway|karen silk|new zealand|wellington|auckland|stats nz|nz treasury|nzdm|gdt\b|fonterra|dairy)\b/i),
  CAD: allowMiddleInitial(/\b(cad\b|loonie|boc\b|bank of canada|macklem|carolyn rogers|gravelle|kozicki|nicolas vincent|mendes|canada|canadian|ottawa|statcan|statistics canada|ivi|ivey pmi|wti\b|oil sands)\b/i),
  CHF: allowMiddleInitial(/\b(chf\b|franc|swissie|snb\b|swiss national bank|schlegel|antoine martin|tschudin|jordan\b|swiss|switzerland|seco\b|bfs\b|zurich|bern|kof\b|sight deposits)\b/i),
  XAU: /\b(xau|xauusd|gold\b|bullion|oro\b|spot gold|comex gold|precious metals?|safe[- ]haven gold)\b/i,
};

/**
 * Diccionario determinista de categorías institucionales IRIS.
 */
/** Lo que publica un banco central es de banco central, aunque el titular no lo nombre. */
const CENTRAL_BANK_SOURCES = /^(?:fed|ecb|boe|boj|boc|rba|rbnz|snb-\w+|bis-speeches|fed-speeches|boe-speeches|ecb-stats)$/;

export const IRIS_CATEGORY_RULES = [
  {
    id: 'Intervencion_EA4',
    // Regla en intervention.js: solo compra o venta de divisa, o su aviso.
  },
  {
    id: 'BC',
    // Solo bancos centrales (lote 2). «speech», «minutes», «governor», «jordan» o «interest rate» sueltos no lo prueban.
    regex: /\b(fed\b|federal reserve|fomc|powell|ecb\b|bce\b|european central bank|lagarde|boe\b|bank of england|bailey|boj\b|bank of japan|ueda|rba\b|bullock|rbnz|reserve bank|breman|ocr\b|cash rate|boc\b|bank of canada|macklem|snb\b|swiss national bank|nationalbank|schlegel|leitzins\w*|geldpolitik|central banks?|central bankers?|policy rates?|rate hikes?|rate cuts?|rate decisions?|monetary policy|hawkish|dovish|quantitative (?:easing|tightening)|governing council|mpc\b)\b/i,
  },
  {
    id: 'Inflacion_Empleo',
    regex: /\b(cpi\b|pce\b|ppi\b|inflation|deflation|disinflation|core cpi|trimmed mean|nfp\b|nonfarm|payrolls?|pmi\b|ism\b|gdp\b|unemployment|jobless|initial claims|continuing claims|jolts|adp\b|wages?|average hourly earnings|employment|labor market|labour market|retail sales|industrial production|consumer confidence|zew\b|ifo\b|tankan|personal income|outlays|home sales|housing starts|residential construction|construction spending|inventories|durable goods|factory orders|consumer prices?|producer prices?|labou?r force|hicp\b|prix (?:à la consommation|de production)|taux de chômage|climat des affaires|konsumentenpreise|teuerung|arbeitslos\w*)\b/i,
  },
  {
    id: 'Commodities_ToT',
    regex: /\b(wti\b|brent|crude|oil\b|opec|ttf\b|natural gas|lng\b|iron ore|copper|gold\b|xau\b|bullion|gdt\b|dairy|fonterra|terms of trade|tariffs?|surtax|trade (?:war|truce|balance|deals?|agreements?|remed(?:y|ies))|(?:international|merchandise|wholesale) trade|exports?|imports?|customs|duties)\b/i,
  },
  {
    id: 'Fiscal',
    regex: /\b(treasury|budget|auction|deficit|surplus|bond yield|yields|10-year|2-year|30-year|ust\b|oat\b|btp\b|gilts?|bunds?|jgb\b|debt ceiling|issuance|fiscal|spending|tax\b|taxes|refunding|bid-to-cover|sovereign debt|credit rating|public sector finances|dette publique|dette des administrations|moody's|fitch|s&p global ratings)\b/i,
  },
  {
    id: 'Riesgo_Sistemico',
    regex: /\b(liquidity|default|bank stress|bank run|contagion|credit event|systemic|bailout|insolvency|margin call|geopolitics|geopolitical|war\b|missile|projectile|vessel struck|drone|attack|strike|strait of hormuz|hormuz|oman|taiwan|red sea|escalation|nuclear|sanctions|emergency facility|swap line|financial stability)\b/i,
  },
];

/**
 * Calcula el hash determinista SHA-256 estricto `sha256(url || title)` para deduplicación.
 */
export function computeItemSha256(url = '', title = '') {
  const cleanUrl = String(url || '').trim().replace(/^http:\/\//i, 'https://').replace(/\/+$/, '');
  const cleanTitle = String(title || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const key = cleanUrl || cleanTitle;
  return createHash('sha256').update(`${key}||${cleanTitle}`).digest('hex');
}

/**
 * Clasifica determinísticamente cualquier titular en < 0.1 ms sin IA/LLMs.
 */
export function classifyIrisItem(rawItem) {
  const text = `${rawItem.title || ''} ${rawItem.body || ''} ${rawItem.source || ''}`;
  const detectedSet = new Set(Array.isArray(rawItem.currencies) ? rawItem.currencies : []);

  for (const [ccy, regex] of Object.entries(IRIS_CURRENCY_RULES)) {
    if (regex.test(text)) {
      detectedSet.add(ccy);
    }
  }

  const matchedCategories = [];
  const { kind: intervention, at: interventionTime, actions: interventionActions } = interventionOf(rawItem.title, rawItem.published_at);
  for (const rule of IRIS_CATEGORY_RULES) {
    const hit = rule.id === 'Intervencion_EA4' ? intervention : rule.regex.test(text) || (rule.id === 'BC' && CENTRAL_BANK_SOURCES.test(rawItem.source_id || ''));
    if (hit) {
      matchedCategories.push(rule.id);
    }
  }

  // Mapeo de respaldo desde la categoría interna de RadarNews si ninguna regla específica disparó
  if (matchedCategories.length === 0) {
    const legacy = rawItem.category || '';
    if (legacy === 'banco_central') matchedCategories.push('BC');
    else if (legacy === 'dato_macro') matchedCategories.push('Inflacion_Empleo');
    else if (legacy === 'geopolitica') matchedCategories.push('Riesgo_Sistemico');
    else if (legacy === 'mercado') matchedCategories.push('Fiscal');
    else matchedCategories.push('Otros');
  }

  const allCurrencies = [...detectedSet];
  // Las 8 divisas soberanas G8 para el motor MMT, manteniendo XAU en iris_currencies / currencies para IRIS
  const g8Currencies = allCurrencies.filter((c) => c !== 'XAU');
  const sha256 = computeItemSha256(rawItem.url, rawItem.title);
  const baseObj = {
    ...rawItem,
    id: sha256.slice(0, 16),
    sha256,
    fingerprint: rawItem.fingerprint || sha256.slice(0, 24),
    currencies: allCurrencies,
    divisas: allCurrencies,
    g8_currencies: g8Currencies,
    iris_category: matchedCategories[0],
    iris_categories: matchedCategories,
    category_iris: matchedCategories[0],
    intervention_kind: intervention,
    intervention_at: interventionTime,
    intervention_actions: interventionActions,
    categories_iris: matchedCategories,
  };
  const mmtMeta = classifyItemMmtV4(baseObj);

  return {
    ...baseObj,
    ficha_v6: mmtMeta.ficha_v6,
    mmt_lens: mmtMeta.mmt_lens,
    sovereignty_mmt: mmtMeta.sovereignty_mmt,
  };
}

async function fetchFeedWithTimeout(url, timeoutMs = 4000, retries = 1) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': UA,
          Accept: 'application/rss+xml, application/xml, text/xml, application/atom+xml, text/html, application/pdf, */*',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'follow',
      });
      const contentType = (res.headers && typeof res.headers.get === 'function' && res.headers.get('content-type')) || '';
      const isPdf = /pdf/i.test(contentType) || String(url).toLowerCase().includes('.pdf');
      let text;
      let buf;
      if (isPdf && typeof res.arrayBuffer === 'function') {
        buf = new Uint8Array(await res.arrayBuffer());
        text = new TextDecoder('utf-8').decode(buf);
      } else {
        text = await res.text();
      }
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status}`);
        err.httpStatus = res.status;
        throw err;
      }
      return { text, buf, finalUrl: res.url, httpStatus: res.status };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

function parseByKind(source, text) {
  if (source.kind === 'telegram') return parseTelegram(text);
  if (source.kind === 'html') return parseHtmlList(text, source.url);
  if (FEED_READERS[source.kind]) return FEED_READERS[source.kind](text, source);
  return parseRss(text);
}

export function sourceFetchTimeoutMs(source, timeoutMs = 4000) {
  const requested = Number(timeoutMs);
  const base = Number.isFinite(requested) && requested > 0 ? requested : 4000;
  const floor = Number(source?.fetchTimeoutMs);
  return Number.isFinite(floor) && floor > base ? floor : base;
}

function mergeRawItems(primary, extra) {
  const seen = new Set();
  const out = [];
  for (const item of [...(primary || []), ...(extra || [])]) {
    if (!item?.title) continue;
    const key = `${String(item.title).trim().toLowerCase()}|${String(item.url || '').trim()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

export async function pullSingleSourceFast(source, nowMs = Date.now(), timeoutMs = 4000) {
  timeoutMs = sourceFetchTimeoutMs(source, timeoutMs);
  const attemptAt = new Date(nowMs).toISOString();
  const baseHealth = {
    id: source.id,
    source_id: source.id,
    name: source.name,
    url: source.url,
    type: source.type,
    kind: source.kind,
    currency: source.currency || null,
    poll_ms: source.pollMs || 60_000,
    channel_note: source.channel_note || null,
    last_attempt_at: attemptAt,
    last_success_at: null,
    last_news_published_at: null,
    last_captured_at: attemptAt,
    last_fetched_count: 0,
    last_new_count: 0,
    stored_count: 0,
    pending_count: 0,
    last_http_status: null,
    status: 'error',
    ok: false,
    last_error: null,
    last_delay_sec: null,
  };

  try {
    let raw = [];
    let finalUrl = source.url;
    try {
      const primary = await fetchFeedWithTimeout(source.url, timeoutMs);
      baseHealth.last_http_status = primary.httpStatus;
      finalUrl = primary.finalUrl;
      raw = parseByKind(source, primary.text);
      // RNZ and similar RSS endpoints sometimes answer HTTP 200 with an empty channel.
      // One retry keeps a transient empty body from being published as empty_feed.
      if (raw.length === 0 && source.kind === 'rss') {
        try {
          const retry = await fetchFeedWithTimeout(source.url, timeoutMs, 0);
          const retryRaw = parseByKind(source, retry.text);
          if (retryRaw.length > 0) {
            raw = retryRaw;
            finalUrl = retry.finalUrl;
            baseHealth.last_http_status = retry.httpStatus;
          }
        } catch {
          // Keep the first successful empty parse; fallback may still recover headlines.
        }
      }
    } catch (primaryErr) {
      if (!source.fallbackUrl) throw primaryErr;
    }

    const latestPrimaryMs = raw.reduce((acc, r) => {
      const ms = Date.parse(r.published_at || r.pubDate || '');
      return Number.isFinite(ms) && ms > acc ? ms : acc;
    }, 0);
    const staleAfterDays = Number(source.fallbackIfOlderDays) > 0 ? Number(source.fallbackIfOlderDays) : 45;
    const primaryStale = latestPrimaryMs > 0 && (nowMs - latestPrimaryMs > staleAfterDays * 86400_000);

    let fallbackFailure = null;
    if ((raw.length === 0 || primaryStale) && source.fallbackUrl) {
      try {
        const fb = await fetchFeedWithTimeout(source.fallbackUrl, timeoutMs);
        const fbItems = (isSnbBillsFallback(source) || source.fallbackKind === 'snb_bills_results')
          ? await parseIssuedSnbBillsPdf(fb.buf || fb.text)
          : parseByKind({ ...source, kind: source.fallbackKind || 'rss', url: source.fallbackUrl }, fb.text);
        if (fbItems.length > 0) {
          if (source.fallbackName) for (const it of fbItems) it.source_name = source.fallbackName;
          raw = raw.length === 0 ? fbItems : mergeRawItems(raw, fbItems);
          baseHealth.used_fallback = true;
          finalUrl = fb.finalUrl;
          baseHealth.last_http_status = fb.httpStatus;
        }
      } catch (fallbackErr) {
        fallbackFailure = String(fallbackErr?.message || fallbackErr).replace(/\s+/g, ' ').trim();
        console.error(`[${source.id}] fallback error (${source.fallbackUrl}): ${fallbackFailure}`);
      }
    }

    const parsed = raw
      .map((r) => enrichRaw({ ...r, url: r.url || finalUrl }, source))
      .filter((it) => it && it.title);
    // Ruido (conversores cripto, prop trading, homónimos): se descarta antes de clasificar y se
    // registra en la salud de la fuente. Una fuente que responde solo con ruido sigue «ok».
    const noise = splitNoise(parsed, source);
    const enriched = noise.kept.map((it) => classifyIrisItem(it));

    baseHealth.last_fetched_count = parsed.length;
    baseHealth.stored_count = enriched.length;
    baseHealth.noise_filtered_count = noise.dropped;
    baseHealth.noise_filtered_reasons = noise.reasons;

    if (parsed.length === 0) {
      baseHealth.status = 'empty_feed';
      baseHealth.ok = false;
      const httpMsg = `HTTP ${baseHealth.last_http_status} con 0 titulares extraídos`;
      baseHealth.last_error = fallbackFailure ? `${httpMsg}: ${fallbackFailure}`.slice(0, 180) : httpMsg;
      return { health: sourceHealth(baseHealth, nowMs), items: [] };
    }

    const latestPub = enriched.reduce((acc, it) => {
      if (!it.published_at) return acc;
      return !acc || Date.parse(it.published_at) > Date.parse(acc) ? it.published_at : acc;
    }, null);

    baseHealth.status = 'ok';
    baseHealth.ok = true;
    baseHealth.last_success_at = attemptAt;
    baseHealth.last_news_published_at = latestPub;
    if (latestPub) {
      const delaySec = Math.max(0, Math.round((nowMs - Date.parse(latestPub)) / 1000));
      if (Number.isFinite(delaySec)) baseHealth.last_delay_sec = delaySec;
    }

    return { health: sourceHealth(baseHealth, nowMs), items: enriched };
  } catch (err) {
    baseHealth.status = 'error';
    baseHealth.ok = false;
    baseHealth.last_http_status = err.httpStatus || null;
    baseHealth.last_error = String(err.message || err).slice(0, 180);
    return { health: sourceHealth(baseHealth, nowMs), items: [] };
  }
}

/**
 * Deduplica estrictamente por `sha256(url || title)` y por título normalizado,
 * conservando una ventana limpia de 72h para noticias de alta frecuencia y hasta 45d para bancos centrales/tesoros oficiales.
 */
/** El título sin quién lo sirve: ni el medio que añade Google News, ni el orador que añade cada banco central. */
export function comparableTitle(title) {
  return String(title || '').replace(/\s+-\s+(?:U\.S\. Department of the Treasury|Office for National Statistics|(?:U\.S\. )?Bureau of (?:Economic Analysis|Labor Statistics))(?: \(BEA\))?(?: \(\.gov\))?$/, '')
    .replace(/\s*[-–−]\s*speech by [^-–−]+$/i, '').trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Identidad de un documento del SNB, sin el idioma. */
export function documentKey(item) {
  let url;
  try { url = new URL(String(item?.url || '')); } catch { return null; }
  const snb = /(?:^|\.)snb\.ch$/.test(url.hostname) && /^\/(?:en|de|fr|it)\/publications\/(?!financial-markets\/).*\/([\w-]+)$/.exec(url.pathname);
  if (snb) return `snb:${snb[1].replace(/\.(?:en|de|fr|it)$/, '')}`;
  return null;
}

export function deduplicateAndFilterWindow(items, existingItems = [], nowMs = Date.now(), windowHours = 72) {
  const windowCutoffMs = nowMs - windowHours * 3600_000;
  const officialCutoffMs = nowMs - 45 * 86400_000;
  const bySha = new Map();
  const byNormTitle = new Map();
  const byDocument = new Set();

  const allInput = [...items, ...existingItems];
  for (const incoming of allInput) {
    if (!incoming?.title) continue;
    // También purga del almacén los titulares de ruido capturados antes del filtro.
    if (isNoiseItem(incoming)) continue;
    const title = stripRnzSuffix(incoming.title);
    const text = `${title} ${incoming.body || ''}`;
    const category = categorize(text);
    const rescored = { ...incoming, title, category };
    // Las cifras guardadas antes del lote 1 se vuelven a leer con las reglas nuevas.
    if (/\bvs\b/i.test(title) && !/\bactual\b/i.test(text)) {
      Object.assign(rescored, parseMacro(title));
      const z = surpriseZ(rescored);
      rescored.z = z.z;
      rescored.absZ = z.absZ;
    }
    rescored.impact = impactOf(rescored);
    const item = repairStatsNzPublishedAt(classifyIrisItem(rescored), nowMs);
    const pubMs = Date.parse(item.published_at || '');
    if (Number.isFinite(pubMs) && pubMs > nowMs + FUTURE_PUBLISH_TOLERANCE_MS) continue;
    const isOfficial = item.source_type === 'oficial';
    const minAllowedMs = isOfficial ? officialCutoffMs : windowCutoffMs;
    if (Number.isFinite(pubMs) && pubMs < minAllowedMs) continue;

    const normTitle = comparableTitle(item.title);
    if (bySha.has(item.sha256)) continue;
    // Un documento es un solo evento, aunque llegue por varios canales o en varios idiomas.
    const doc = documentKey(item);
    if (doc && byDocument.has(doc)) continue;
    if (doc) byDocument.add(doc);
    if (normTitle.length >= 18 && byNormTitle.has(normTitle)) {
      const prev = byNormTitle.get(normTitle);
      const direct = (n) => /^https?:/i.test(n.url || '') && !/^https:\/\/news\.google\.com\//i.test(n.url);
      const prevOfficialHost = direct(prev);
      const nextOfficialHost = direct(item);
      if (nextOfficialHost && !prevOfficialHost) {
        bySha.delete(prev.sha256);
        bySha.set(item.sha256, item);
        byNormTitle.set(normTitle, item);
      }
      continue;
    }

    bySha.set(item.sha256, item);
    if (normTitle.length >= 18) byNormTitle.set(normTitle, item);
  }

  const merged = [...bySha.values()].sort(
    (a, b) => (Date.parse(b.published_at || 0) || 0) - (Date.parse(a.published_at || 0) || 0),
  );

  // Recorte de 72 h usado por alertas. El feed IRIS publicado sale de retainHeadlines
  // (72 h de breaking/agencia más oficiales de 45 días), no de este recorte.
  const irisWindowItems = merged.filter((it) => {
    const ms = Date.parse(it.published_at || '');
    return !Number.isFinite(ms) || ms >= windowCutoffMs;
  });

  return {
    allWindowItems: merged,
    irisWindowItems: irisWindowItems.length >= 25 ? irisWindowItems : merged.slice(0, 200),
  };
}

/** Constantes congeladas en PRE-REG_RADAR_v5.1 (10-nov-2026). No se mueven después de ver datos. */
export const BREAKING_WINDOW_HOURS = 72;
export const OFFICIAL_WINDOW_DAYS = 45;
export const STORE_CAP = 5_000;
export const FEED_CAP = 3_000;
export const TAPE_CAP = 300;
export const COVERAGE_CURRENCIES = Object.freeze(['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD', 'XAU']);
/** PRE-REG_RADAR_v5.1, congelado el 10-nov-2026. Solo bandera: no cambia candados ni el nivel (Parte E). */
export const SILENCE_BUSINESS_HOURS = 12;
export const SILENCE_CURRENCIES = Object.freeze(['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD']);
const SILENCE_CURRENCY_SET = new Set(SILENCE_CURRENCIES);

function itemTime(item) {
  const ms = Date.parse(item?.published_at || '');
  return Number.isFinite(ms) ? ms : NaN;
}

export function naturalHoursBetween(fromMs, toMs) {
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) return null;
  return Math.max(0, (toMs - fromMs) / 3600_000);
}

/** Horas entre dos instantes sin contar los sábados ni los domingos UTC. Los festivos sí cuentan. */
export function businessHoursBetween(fromMs, toMs) {
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || toMs <= fromMs) return 0;
  let cursor = fromMs;
  let acc = 0;
  let guard = 0;
  while (cursor < toMs && guard < 20000) {
    guard += 1;
    const day = new Date(cursor).getUTCDay();
    const stamp = new Date(cursor);
    const nextMidnight = Date.UTC(stamp.getUTCFullYear(), stamp.getUTCMonth(), stamp.getUTCDate() + 1);
    const end = Math.min(nextMidnight, toMs);
    if (day !== 0 && day !== 6) acc += end - cursor;
    if (end <= cursor) break;
    cursor = end;
  }
  return acc / 3600_000;
}

function roundHours(hours) {
  if (!Number.isFinite(hours)) return null;
  return Math.round(hours * 10) / 10;
}

/**
 * Tope de seguridad. Primero salen los breaking más antiguos, luego el resto de no oficiales
 * (agencia y cualquier otro tipo). Un oficial dentro de ventana no se elimina: si los oficiales
 * solos superan el tope, el resultado puede pasarse del tope.
 */
export function trimMemory(items, cap) {
  const list = Array.isArray(items) ? items : [];
  if (!Number.isFinite(cap) || list.length <= cap) return list.slice();
  const droppable = [];
  for (let index = 0; index < list.length; index += 1) {
    const item = list[index];
    if (item?.source_type === 'oficial') continue;
    droppable.push({ index, item });
  }
  droppable.sort((a, b) => {
    const aBreak = a.item?.source_type === 'breaking' ? 0 : 1;
    const bBreak = b.item?.source_type === 'breaking' ? 0 : 1;
    if (aBreak !== bBreak) return aBreak - bBreak;
    const aMs = itemTime(a.item);
    const bMs = itemTime(b.item);
    const aKey = Number.isFinite(aMs) ? aMs : Number.NEGATIVE_INFINITY;
    const bKey = Number.isFinite(bMs) ? bMs : Number.NEGATIVE_INFINITY;
    if (aKey !== bKey) return aKey - bKey;
    return b.index - a.index;
  });
  let extra = list.length - cap;
  const drop = new Set();
  for (const row of droppable) {
    if (extra <= 0) break;
    drop.add(row.index);
    extra -= 1;
  }
  return list.filter((_, index) => !drop.has(index));
}

export function buildCoverage(items, nowMs = Date.now()) {
  const list = Array.isArray(items) ? items : [];
  const cutoff72 = nowMs - BREAKING_WINDOW_HOURS * 3600_000;
  const cutoff45 = nowMs - OFFICIAL_WINDOW_DAYS * 86400_000;
  const coverage = {};
  for (const currency of COVERAGE_CURRENCIES) {
    let count72 = 0;
    let countOfficial = 0;
    let lastMs = NaN;
    let lastAt = null;
    for (const item of list) {
      const currencies = item?.currencies || item?.divisas || [];
      if (!currencies.includes(currency)) continue;
      const ms = itemTime(item);
      if (!Number.isFinite(ms)) continue;
      if (ms > nowMs + FUTURE_PUBLISH_TOLERANCE_MS) continue;
      if (ms >= cutoff72) count72 += 1;
      if (item.source_type === 'oficial' && ms >= cutoff45) countOfficial += 1;
      if (!Number.isFinite(lastMs) || ms > lastMs) {
        lastMs = ms;
        lastAt = item.published_at;
      }
    }
    const business = Number.isFinite(lastMs)
      ? roundHours(businessHoursBetween(lastMs, nowMs))
      : null;
    const row = {
      count_72h: count72,
      count_official_45d: countOfficial,
      last_item_at: Number.isFinite(lastMs) ? lastAt : null,
      hours_since_last: Number.isFinite(lastMs) ? roundHours(naturalHoursBetween(lastMs, nowMs)) : null,
      hours_since_last_business: business,
    };
    if (SILENCE_CURRENCY_SET.has(currency)) {
      row.silence = !Number.isFinite(business) || business >= SILENCE_BUSINESS_HOURS;
    }
    coverage[currency] = row;
  }
  return coverage;
}

/** Etiquetas que publicaban una dirección sin probarla (refugio, expansión…). Hacia fuera sale solo el tema. */
const NEUTRAL_LENS = Object.freeze({
  SAFE_HAVEN_A6: 'GEOPOLITICAL_RISK',
  RISK_OFF_CYCLICAL_B5: 'GEOPOLITICAL_RISK',
  EXPANSION_REAL_A5: 'REAL_ACTIVITY',
  CONTRACCION_REAL: 'REAL_ACTIVITY',
  COST_PUSH_STAG_TRAP: 'COST_PUSH',
  COST_PUSH_EROSION_REAL: 'COST_PUSH',
  REPRICING_MONETARIO_A1: 'REPRICING_MONETARIO',
  REPRICING_MONETARIO_B2: 'REPRICING_MONETARIO',
});
export function publicLens(lens) {
  return NEUTRAL_LENS[lens] || lens || 'CONTEXTO_GENERAL';
}

/** Un dato o una decisión da una alerta, no una por cada medio que lo cuenta. Las de intervención no se agrupan. */
export function oneAlertPerRelease() {
  const seen = new Set();
  return (n) => {
    if (!n.calendar_title || n.iris_category === 'Intervencion_EA4') return true;
    const key = `${[...(n.currencies || [])].sort().join('/')}|${n.calendar_title}|${String(n.published_at || '').slice(0, 10)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  };
}

/** Una alerta de intervención lleva la divisa de quien actúa, no todas las que nombra el titular. */
function alertCurrencies(n) {
  return n.intervention_actions?.length ? n.intervention_actions.map((a) => a.currency) : (n.currencies || []);
}

export function formatIrisFeedItem(n) {
  return {
    id: n.sha256,
    sha256: n.sha256,
    title: n.title,
    url: n.url || '',
    source: n.source,
    source_id: n.source_id,
    source_type: n.source_type,
    published_at: n.published_at,
    currencies: n.currencies || [],
    divisas: n.currencies || [],
    category: n.iris_category,
    categories: n.iris_categories || [n.iris_category],
    legacy_category: n.category,
    ficha_v6: n.ficha_v6 ?? null,
    mmt_lens: publicLens(n.mmt_lens),
    ...(n.intervention_kind ? { intervention_kind: n.intervention_kind, intervention_at: n.intervention_at ?? null, intervention_actions: n.intervention_actions || [] } : {}),
    sovereignty_mmt: n.sovereignty_mmt || 'SOBERANO_EMISOR',
    impact: n.impact ?? 1,
    actual: n.actual ?? null,
    forecast: n.forecast ?? null,
    previous: n.previous ?? null,
    calendar_title: n.calendar_title ?? null,
    z: n.z ?? null,
  };
}

/**
 * Separa la memoria (todos los titulares de la ventana) de la cinta (300) y del feed (tope 3.000).
 * La ventana ya aplicada en deduplicateAndFilterWindow es 72 h para breaking/agencia y 45 días para oficiales.
 */
export function retainHeadlines(freshItems = [], existingItems = [], nowMs = Date.now()) {
  const { allWindowItems, irisWindowItems } = deduplicateAndFilterWindow(
    freshItems,
    existingItems,
    nowMs,
    BREAKING_WINDOW_HOURS,
  );
  const memoryItems = trimMemory(allWindowItems, STORE_CAP);
  const feedItems = trimMemory(memoryItems, FEED_CAP);
  const tapeItems = memoryItems.slice(0, TAPE_CAP);
  const coverage = buildCoverage(memoryItems, nowMs);
  return { allWindowItems, irisWindowItems, memoryItems, feedItems, tapeItems, coverage };
}

export function buildRadarStore(items, generatedAt = new Date().toISOString()) {
  const list = Array.isArray(items) ? items : [];
  return {
    schema: 'radar-store/v1',
    generated_at: generatedAt,
    retention: {
      breaking_hours: BREAKING_WINDOW_HOURS,
      official_days: OFFICIAL_WINDOW_DAYS,
      cap: STORE_CAP,
    },
    count: list.length,
    items: list,
  };
}

export function readRadarStore(value) {
  if (!value || value.schema !== 'radar-store/v1' || !Array.isArray(value.items)) return null;
  return value;
}

/**
 * Ejecuta la recolección paralela determinista completa (fuentes + Calendario + Spot FX + mapa de riesgo + Polymarket geo).
 */
/**
 * Las fuentes `updaterOnly` (lote 2) no se piden desde la función de la página: enseña lo último que
 * publicó el actualizador. Y el actualizador respeta su `pollMs`: entre dos lecturas vale la anterior.
 */
export async function pullOrReuse(source, { updater = false, previous = [], nowMs = Date.now(), timeoutMs = 4000 } = {}) {
  if (!source.updaterOnly) return pullSingleSourceFast(source, nowMs, timeoutMs);
  const prev = (previous || []).find((s) => s.id === source.id);
  if (!updater) {
    return { items: [], health: { id: source.id, source_id: source.id, name: source.name, url: source.url, type: source.type, kind: source.kind, currency: source.currency || null, poll_ms: source.pollMs, channel_note: source.channel_note || null, last_success_at: null, last_http_status: null, status: 'error', ok: false, last_error: 'la lee el actualizador' } };
  }
  const age = nowMs - Date.parse(prev?.last_attempt_at || '');
  if (prev?.status === 'ok' && prev.url === source.url && age >= 0 && age < source.pollMs - 60_000) return { items: [], health: prev };
  return pullSingleSourceFast(source, nowMs, timeoutMs);
}

export async function collectRadarAndIrisData({
  existingItems = [],
  previousMarket = null,
  previousCalendar = [],
  figuresLedger = null,
  previousAgenda = null,
  polymarketHistory = null,
  previousExecutionWindows = null,
  previousSources = [],
  updater = false,
  timeoutMs = 4000,
} = {}) {
  const startedAt = new Date().toISOString();
  const nowMs = Date.now();

  const [pulledSources, calResult, mktResult, polyResult, fxvol] = await Promise.all([
    Promise.all(SOURCES.map((s) => pullOrReuse(s, { updater, previous: previousSources, nowMs, timeoutMs }))),
    fetchCalendar().catch((err) => ({ events: previousCalendar || [], error: String(err.message || err) })),
    fetchMarket(previousMarket).catch(() => previousMarket || { updated_at: null, basketPct: {}, pairs: {} }),
    fetchPolymarketGeo({ history: polymarketHistory, now: nowMs }),
    fetchFxvolShadow(),
  ]);

  const sourcesHealth = pulledSources.map((p) => p.health);
  const freshItems = pulledSources.flatMap((p) => p.items);

  const retained = retainHeadlines(freshItems, existingItems, nowMs);
  const { allWindowItems } = retained;
  const existingKeys = new Set((existingItems || []).map((x) => x.sha256 || x.id).filter(Boolean));

  let calendarEvents = Array.isArray(calResult?.events) && calResult.events.length
    ? calResult.events
    : (previousCalendar || []);
  const fresh = calendarEvents !== previousCalendar && calResult?.events === calendarEvents;
  if (fresh) carryActuals(calendarEvents, previousCalendar);
  // El registro de cifras es la memoria: una cifra probada no se pierde aunque caduque su titular.
  carryActuals(calendarEvents, ledgerAsEvents(figuresLedger));
  const received = calendarEvents.filter((e) => !e.unverified);
  const kept = fresh ? keepUnexplained(received, previousCalendar, nowMs) : { events: calendarEvents, missing: calendarEvents.filter((e) => e.unverified), massive: previousAgenda?.partial === true };
  calendarEvents = withOfficialMeetings(kept.events, nowMs);
  const agenda = agendaStatus({
    events: received,
    missing: kept.missing,
    massive: kept.massive,
    fetchedAt: fresh ? (calResult.fetched_at || null) : (previousAgenda?.fetched_at || null),
    failed: !fresh || calResult.failed === true,
    nowMs,
  });
  linkNewsToCalendar(allWindowItems, calendarEvents, { capturedAt: new Date(nowMs).toISOString() });
  // Las cifras de la agenda se completan y se confirman en la serie del organismo (lote 2). Si falla, el ciclo sigue.
  const officialFigures = updater ? await fillOfficialFigures(calendarEvents, { history: ledgerAsEvents(figuresLedger) }).catch((err) => ({ error: String(err?.message || err) })) : null;

  // Un titular con sello futuro, o con la cifra de un dato cuya hora no ha llegado, no sale por ningún
  // sitio: ni texto, ni enlace, ni alerta, ni memoria pública. Se vuelve a leer en el ciclo siguiente.
  const released = (list) => list.filter((n) => !n.figure_pending);
  const readyItems = released(allWindowItems);
  const irisWindowItems = released(retained.irisWindowItems);
  const memoryItems = released(retained.memoryItems);
  const feedItems = released(retained.feedItems);
  const tapeItems = released(retained.tapeItems);
  const coverage = buildCoverage(memoryItems, nowMs);

  const finishedAt = new Date().toISOString();

  const market = mktResult?.pairs && Object.keys(mktResult.pairs).length
    ? mktResult
    : (previousMarket || { updated_at: null, basketPct: {}, pairs: {} });

  const turbo = turboEvent(calendarEvents);
  const tapeNews = tapeItems.map((n) => ({ ...n, mmt_lens: publicLens(n.mmt_lens) }));

  // Alertas recientes derivadas de titulares de alto impacto o breaking en las últimas 24h
  const alerts = irisWindowItems
    .filter((n) => !isPromotional(n))
    .filter((n) => n.impact >= 4 || n.source_type === 'breaking' || n.iris_category === 'Intervencion_EA4')
    .filter(oneAlertPerRelease())
    .slice(0, 40)
    .map((n, idx) => ({
      id: idx + 1,
      title: `${alertCurrencies(n).length ? `[${alertCurrencies(n).join('/')}] ` : ''}${n.title}`.slice(0, 180),
      body: `${n.source} · IRIS category: ${n.iris_category}${n.ficha_v6 ? ` · Card v6.0: ${n.ficha_v6}` : ` · ${publicLens(n.mmt_lens)}`}${n.actual ? ` · Act ${n.actual}` : ''}`,
      level: n.impact >= 5 ? 'critico' : n.impact >= 4 ? 'alto' : 'medio',
      alert_type: n.category === 'dato_macro' ? 'dato_macro' : 'breaking',
      currency: alertCurrencies(n)[0] || null,
      news_item_id: n.id,
      is_read: true,
      occurred_at: n.published_at || finishedAt,
    }));

  const irisItemsFormatted = feedItems.map(formatIrisFeedItem);

  // Agenda: un actual se conserva en la lista hasta -48 h. El candado activo es 48 h
  // y la etiqueta POST-EVENTO dura 24 h. La severidad la pone buildAgendaWindow.
  const agendaWindow = buildAgendaWindow(calendarEvents, nowMs);
  const riskMap = buildRiskMap({
    coverage,
    calendarEvents,
    items: readyItems,
    polymarketGeo: polyResult.block,
    agenda,
    nowMs,
  });
  const pairRisk = buildPairRisk(riskMap);

  const irisFeed = projectIrisFeed({
    version: RELEASE,
    engine_version: OP_VERSION,
    generated_at: finishedAt,
    health: null,
    coverage,
    risk_map: riskMap,
    pair_risk: pairRisk,
    agenda_window: agendaWindow,
    polymarket_geo: polyResult.block,
    ...resolvePublishedFxvolInput(fxvol, previousExecutionWindows),
    items: irisItemsFormatted,
  });

  const fullState = {
    schema: 'radar-news-full/v1',
    version: RELEASE,
    now: finishedAt,
    generated_at: finishedAt,
    llm_calls: 0,
    coverage_start_at: tapeNews.length ? tapeNews[tapeNews.length - 1].published_at : finishedAt,
    last_sync: {
      started_at: startedAt,
      finished_at: finishedAt,
      pulled: freshItems.length,
      inserted: readyItems.filter((n) => !existingKeys.has(n.sha256 || n.id)).length,
      updated: 0,
      calendar_sync: { ...agenda, ok: agenda.confirmed },
    },
    // GitHub schedules every 5 min are best-effort: this is the expected time, not a guarantee.
    next_sync_at: new Date(Date.now() + 300_000).toISOString(),
    next_sync_is_expected_not_guaranteed: true,
    syncing: false,
    turbo: turbo ? { currency: turbo.currency, title: turbo.title } : null,
    error: null,
    engine_meta: {
      id: 'agente',
      label: ENGINE_NAME,
      op_version: OP_VERSION,
      shadow_version: SHADOW_VERSION,
      empirical: false,
      mode: 'single_engine_agente_mmt_serverless',
      llm_calls: 0,
    },
    llm: {
      configured: false,
      status: 'ok',
      model: ENGINE_NAME,
      retired: true,
    },
    sources: sourcesHealth,
    coverage,
    news: tapeNews,
    items: irisItemsFormatted,
    risk_map: riskMap,
    pair_risk: pairRisk,
    agenda_window: agendaWindow,
    polymarket_geo: polyResult.block,
    execution_windows: irisFeed.execution_windows,
    engines: [],
    market,
    calendar: calendarEvents,
    calendar_sync: { ...agenda, ok: agenda.confirmed },
    push_devices: 0,
    push_queue: {
      counts: {
        pending: 0,
        retrying: 0,
        accepted_by_push_service: 0,
        displayed_on_device: 0,
        failed: 0,
        expired_subscription: 0,
      },
    },
    keep_awake: false,
    platform: 'serverless-netlify-github',
    alerts,
    unread: 0,
  };

  return { irisFeed, fullState, memoryItems, polymarketHistory: polyResult.history, officialFigures };
}
