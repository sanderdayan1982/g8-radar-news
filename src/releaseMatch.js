/**
 * RM-1 · Cuándo un titular puede rellenar una cifra de la agenda (lote 1, 27-dic-2026).
 *
 * Una cifra entra solo si el titular y el evento son el mismo dato: país, indicador, variante,
 * edición, periodo y unidad; publicada a la hora oficial o después; y con una prueba, que es la
 * previsión o el dato previo del propio titular. Si algo no cuadra o falta, la cifra queda vacía.
 * Reglas completas: docs/LOTE1_REGLAS.md
 */
import { disprovenEvidence, isDisproven } from './disprovenHeadlines.js';
import { EARLY_FIGURE_MS, looksLikeResult } from './imminentResult.js';
import { isSeriesIssuer } from './officialIssuers.js';

export const RELEASE_RULE = 'RM-1';
export const MATCH_WINDOW_MS = 18 * 3600_000;
/** Una decisión de tipos se lee en las horas siguientes; después abundan los resúmenes. */
export const RATE_WINDOW_MS = 6 * 3600_000;

const CCY_PLACE = { USD: 'us', EUR: 'ez', GBP: 'gb', JPY: 'jp', CHF: 'ch', CAD: 'ca', AUD: 'au', NZD: 'nz' };

const PLACES = [
  ['ez', /\b(?:euro ?zone|euro area|euro-area|ecb|european central bank)\b/],
  ['de', /\b(?:german|germany|bundesbank)\b/], ['fr', /\b(?:french|france)\b/],
  ['it', /\b(?:italian|italy)\b/], ['es', /\b(?:spanish|spain)\b/], ['be', /\b(?:belgian|belgium)\b/],
  ['other', /\b(?:dutch|netherlands|portugal|portuguese|austria|austrian|ireland|irish|greece|greek|finland|finnish|sweden|swedish|riksbank|norway|norwegian|norges|denmark|danish|poland|polish|czech|hungary|hungarian|turkey|turkish|russia|russian|china|chinese|pboc|korea|korean|india|indian|brazil|brazilian|mexico|mexican|taiwan|hong kong|singapore|south africa|indonesia|philippine|thai|israel|chile|colombia|nova scotia|quebec|ontario|scotland|scottish|eu)\b/],
  ['gb', /\b(?:uk|u\.k\.|britain|british|united kingdom|boe|bank of england)\b/],
  ['jp', /\b(?:japan|japanese|tokyo|boj|bank of japan)\b/],
  ['ch', /\b(?:swiss|switzerland|snb)\b/],
  ['ca', /\b(?:canada|canadian|boc|bank of canada)\b/],
  ['au', /\b(?:australia|australian|rba)\b/],
  ['nz', /\b(?:new zealand|nz|rbnz)\b/],
  ['us', /\b(?:us|usa|u\.s\.?|united states|fed|fomc|federal reserve|eia|nahb|umich|michigan|uom|philadelphia|philly|empire state|richmond|chicago|jolts|adp|ism)\b/],
];

function clean(title) {
  return String(title || '').toLowerCase()
    .replace(/\$macro\b/g, ' ').replace(/[❗‼🔴]/gu, ' ').replace(/\b(?:breaking|flash update)\s*:/g, ' ')
    .replace(/s ?& ?p/g, 'sp').replace(/\bs p (?=global)/g, 'sp ')
    .replace(/\bnon[- ]?farm\b/g, 'nonfarm').replace(/\s+/g, ' ').trim();
}

/** Todos los países que nombra el texto. */
export function placesOf(title) {
  const t = clean(title);
  return PLACES.filter(([, re]) => re.test(t)).map(([p]) => p);
}

export function periodOf(title) {
  const t = clean(title);
  const found = new Set();
  if (/\b(?:3m\/3m|3m\/y)\b/.test(t)) return '3m';
  if (/\bmom\b|\bm\/m\b|\bm m\b|\bmonth[- ]on[- ]month\b|\bmonthly\b/.test(t)) found.add('m');
  if (/\byoy\b|\by\/y\b|\by y\b|\byear[- ]on[- ]year\b|\bq\/y\b/.test(t)) found.add('y');
  if (/\bqoq\b|\bq\/q\b|\bq q\b|\bquarter[- ]on[- ]quarter\b/.test(t)) found.add('q');
  if (/\bannuali[sz]ed\b/.test(t)) found.add('q');
  if (found.size > 1) return 'mixed';
  return [...found][0] || null;
}

/** Ajuste estacional que declara el texto: 'nsa', 'sa' o null si no lo dice. */
function adjustmentOf(t) {
  if (/\bn\.?s\.?a\b|\bunadjusted\b|\b(?:not|non)[- ]seasonally[- ]adjusted\b/.test(t)) return 'nsa';
  if (/\bsa\b|\bseasonally[- ]adjusted\b/.test(t)) return 'sa';
  return null;
}

/**
 * Si uno de los dos no declara el ajuste, vale la costumbre de la serie: las tasas interanuales se
 * publican sin ajustar y las mensuales, trimestrales y los niveles, ajustados. Los precios al
 * consumo de fuera de EE. UU. se publican sin ajustar también en tasa mensual.
 */
const PRICES_NSA = new Set(['cpi', 'hicp', 'rpi']);
function sameAdjustment(h, e) {
  if (h.adjustment === e.adjustment) return true;
  const usual = (e.period || h.period) === 'y' || (PRICES_NSA.has(e.indicator) && e.place !== 'us') ? 'nsa' : 'sa';
  return (h.adjustment || usual) === (e.adjustment || usual);
}

function editionOf(t) {
  if (/\b(?:flash|prelim|preliminary|advance|first estimate)\b/.test(t)) return 'first';
  if (/\b(?:final|revised|third estimate|second estimate)\b/.test(t)) return 'last';
  return null;
}

/** Indicador canónico. El orden importa: primero lo más específico. */
const INDICATORS = [
  ['m2', /\bm2\b/], ['m3', /\bm3\b/], ['m4', /\bm4\b/],
  ['nfib', /\bnfib\b/], ['watchers', /\beconomy watchers\b/], ['westpac', /\bwestpac\b/], ['lei', /\bleading (?:index|indicators?)\b/],
  ['tic_long', /\btic long[- ]term\b/], ['capex', /\b(?:private )?capital expenditure\b/], ['company_profits', /\bcompany (?:operating )?profits\b/],
  ['private_payrolls', /\bprivate payrolls\b/], ['productivity', /\bproductivity\b/], ['unit_labor', /\bunit labou?r costs?\b/],
  ['policy_rate', /\b(?:federal funds rate|official bank rate|main refinancing rate|snb policy rate|boj policy rate|policy rate|official cash rate|cash rate|overnight rate|rate decision|refi(?:nancing)? rate|ocr)\b/],
  ['adp', /\badp\b/], ['nfp', /\bnonfarm (?:payrolls?|employment change)\b|\bnfp\b/],
  ['claims_cont', /\bcontinu(?:ing|ed) (?:jobless )?claims\b/],
  ['claims_4w', /\bclaims\b.*\b4[- ]w/],
  ['claims', /\b(?:initial (?:jobless )?claims|unemployment claims|jobless claims)\b/],
  ['claimant', /\bclaimant count\b/], ['jolts', /\bjolts\b/], ['hmrc', /\bhmrc\b/],
  ['earnings_index', /\baverage earnings\b|\baverage weekly earnings\b/],
  ['hourly_earnings', /\baverage hourly earnings\b/], ['cash_earnings', /\b(?:average cash earnings|labou?r cash earnings)\b/],
  ['wage_index', /\bwage price index\b/], ['labor_cost', /\blabou?r costs?\b/],
  ['participation', /\bparticipation\b/], ['unemployment_change', /\bunemployment change\b/],
  ['unemployment', /\b(?:unemployment rate|jobless rate)\b/], ['employment', /\bemployment change\b/],
  ['infl_exp_5y', /\binflation expectations?\b.*\b5\b|\b5[- ]y\w*\b.*\binflation\b/],
  ['infl_exp', /\binflation (?:expectations?|exp)\b/], ['shop_price', /\bshop price\b/],
  ['ppi_input', /\bppi input\b|\binput ppi\b/], ['ppi_output', /\bppi output\b|\boutput ppi\b/],
  ['pce', /\bpce price\b/], ['sppi', /\bsppi\b/], ['ippi', /\bippi\b/], ['rmpi', /\brmpi\b/],
  ['rpi', /\brpi\b/], ['wpi', /\bwpi\b|\bwholesale price index\b/], ['ppi', /\bppi\b|\bproducer prices?\b/],
  ['hicp', /\bhicp\b/], ['cpi', /\bcpi\b|\bconsumer price index\b/],
  ['import_prices', /\bimports? prices?\b/], ['export_prices', /\bexports? prices?\b/],
  ['gdp_price', /\bgdp (?:price|deflator)\b/], ['gdp', /\bgdp\b/],
  ['gdt', /\bgdt\b/], ['food_price', /\bfood price\b/],
  ['durable', /\bdurable goods\b/], ['machinery', /\bmachinery orders\b/], ['factory_orders', /\b(?:factory|industrial) orders\b/],
  ['retail_brc', /\bbrc\b/], ['cbi_sales', /\bcbi (?:reali[sz]ed|distributive)\b/], ['cbi_orders', /\bcbi industrial\b/],
  ['retail', /\bretail sales\b/], ['household_spending', /\bhousehold spending\b/],
  ['personal_income', /\bpersonal income\b/], ['personal_spending', /\bpersonal spending\b/],
  ['new_home', /\bnew home sales\b/], ['existing_home', /\bexisting home sales\b/], ['pending_home', /\bpending home sales\b/],
  ['starts', /\bhousing starts\b/], ['permits', /\bbuilding permits\b/], ['approvals', /\bbuilding (?:approvals|consents)\b/],
  ['mortgage_approvals', /\bmortgage approvals\b/], ['nahb', /\bnahb\b/], ['rics', /\brics\b/],
  ['hpi_nationwide', /\bnationwide\b/], ['hpi_lloyds', /\b(?:lloyds|halifax)\b/], ['hpi_cs', /\bcase[- ]shiller\b|\bcs composite\b|\/cs\b/],
  ['hpi', /\bhpi\b|\bhouse price index\b/], ['nhpi', /\bnhpi\b|\bnew housing price\b/],
  ['current_account', /\bcurrent account\b/], ['goods_trade', /\b(?:goods trade balance|trade balance goods)\b/],
  ['trade', /\btrade balance\b/], ['budget_us', /\bfederal budget\b|\bbudget balance\b/], ['psnb', /\bpublic sector net borrowing\b|\bpsnb\b/],
  ['ip', /\bindustrial production\b/], ['mp', /\bmanufacturing production\b|\bmanufacturing output\b/],
  ['construction_output', /\bconstruction output\b/], ['capacity', /\bcapacity utili[sz]ation\b/],
  // ISM y S&P miden lo mismo con encuestas distintas: el nombre ISM manda sobre «PMI».
  ['ism_prices', /\bism\b.*\bprices?\b/], ['ism_part', /\bism\b.*\b(?:employment|new orders|inventories|production|deliveries|backlog)\b/],
  ['ism_svc', /\bism\b.*\b(?:services?|non-manufacturing)\b/], ['ism_mfg', /\bism\b.*\bmanufacturing\b/],
  ['ivey', /\bivey\b/], ['chicago_pmi', /\bchicago pmi\b/],
  ['pmi_comp', /\bcomposite pmi\b/], ['pmi_svc', /\bservices? pmi\b/], ['pmi_cons', /\bconstruction pmi\b/],
  ['pmi_mfg', /\bmanufacturing pmi\b/],
  ['philly', /\bphil(?:ly|adelphia) fed\b/], ['empire', /\bempire (?:state|manufacturing)\b|\bny fed manufacturing\b/], ['richmond', /\brichmond\b/],
  ['zew_now', /\bzew\b.*\b(?:current|conditions?|situation)\b/], ['zew', /\bzew\b/],
  ['ifo_part', /\bifo\b.*\b(?:current|expectations?|assessment)\b/], ['ifo', /\bifo\b/],
  ['sentix', /\bsentix\b/], ['kof', /\bkof\b/], ['gfk', /\bgfk\b/],
  ['cb_conf', /\bcb consumer confidence\b|\bconference board consumer confidence\b/],
  ['umich_part', /\b(?:umich|uom|michigan)\b.*\b(?:current|conditions?|expectations?)\b/],
  ['umich', /\b(?:umich|uom|michigan)\b.*\b(?:sentiment|confidence)\b/],
  ['consumer_conf', /\bconsumer confidence\b/], ['tankan', /\btankan\b/],
  ['crude', /\bcrude oil (?:inventories|stocks)\b/], ['natgas', /\bnatural gas storage\b/],
];

export function indicatorPattern(id) {
  return INDICATORS.find(([k]) => k === id)?.[1] || null;
}

const US_ONLY = new Set(['nfp', 'claims', 'claims_cont', 'jolts', 'adp', 'pce', 'nahb', 'new_home', 'existing_home',
  'pending_home', 'ism_mfg', 'ism_svc', 'ism_prices', 'umich', 'philly', 'empire', 'richmond', 'chicago_pmi', 'crude', 'natgas', 'cb_conf', 'hpi_cs', 'budget_us']);
const STOP = new Set(['the', 'of', 'in', 'for', 'and', 'on', 'at', 'to', 'a', 'sa', 'nsa', 'wda', 'data', 'index', 'rate', 'sp', 'global', 'hcob', 'jibun', 'judo',
  'flash', 'prelim', 'preliminary', 'final', 'revised', 'advance', 'mom', 'yoy', 'qoq', 'core',
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
  'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec', 'q1', 'q2', 'q3', 'q4']);

function tokenKey(t) {
  let s = t;
  for (const [, re] of PLACES) s = s.replace(new RegExp(re.source, 'g'), ' ');
  const words = s.replace(/\b[mqy]\/[mqy]\b|\b(?:m m|y y|q q)\b/g, ' ').replace(/[^a-z ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
  return words.length ? `~${[...new Set(words)].sort().join('_')}` : null;
}

/** Identidad de un dato. `fallbackCcy` da el país solo a los eventos de agenda, nunca a un titular. */
export function releaseIdentity(label, fallbackCcy = null) {
  const t = clean(label);
  let indicator = null;
  for (const [id, re] of INDICATORS) if (re.test(t)) { indicator = id; break; }
  if (!indicator) indicator = tokenKey(t);
  let core = /\b(?:core|underlying)\b|\bex[ .-]+(?:trans|food|autos?|energy)\w*/.test(t) ? 'core' : 'head';
  if (/\btrimmed\b/.test(t)) core = 'trimmed'; else if (/\bmedian\b/.test(t)) core = 'median'; else if (/\bcommon\b/.test(t)) core = 'common';
  if (/\bex[ .-]+defen[cs]e\b/.test(t)) core = 'exdef';
  // Los salarios británicos salen con bonus y sin él: la agenda sigue el total.
  if (indicator === 'earnings_index' && /\bex(?:cl\w*)?\.?[ .-]*bonus|\bregular pay\b/.test(t)) core = 'exbonus';
  if (indicator === 'tankan') core = `${/\bsmall\b/.test(t) ? 'small' : 'large'}_${/\bnon[- ]?manuf/.test(t) ? 'svc' : 'mfg'}${/\boutlook\b/.test(t) ? '_outlook' : ''}`;
  if (indicator === 'cpi' && /\btokyo\b/.test(t)) core += '_tokyo';
  const places = placesOf(t);
  let place = null;
  if (places.length === 1) [place] = places;
  else if (places.length > 1) {
    // «German …» en una lista con «eu» o el banco central del mismo país no es ambiguo; el resto sí.
    const real = places.filter((p) => p !== 'other');
    place = real.length === 1 && !places.includes('other') ? real[0] : 'mixed';
  }
  if (!place && US_ONLY.has(indicator)) place = 'us';
  if (!place && fallbackCcy) place = CCY_PLACE[fallbackCcy] || null;
  // Nombres distintos del mismo dato según el país.
  if (place === 'us' && indicator === 'consumer_conf') indicator = 'cb_conf';
  if (place === 'us' && indicator === 'labor_cost' && /\bcosts\b/.test(t)) indicator = 'unit_labor';
  if (place === 'au' && indicator === 'trade') indicator = 'goods_trade';
  if (place === 'au' && indicator === '~consumer_sentiment') indicator = 'westpac';
  if (place === 'fr' && indicator === 'nfp') indicator = 'private_payrolls';
  // En EE. UU. el trimestral ya es anualizado; en los demás países es otro dato.
  const period = /\bannuali[sz]ed\b/.test(t) && place !== 'us' ? 'ann' : periodOf(t);
  return { indicator, core, place, period, edition: editionOf(t), adjustment: adjustmentOf(t) };
}

const NUM = '[-+−–]?(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?';
const VAL = `(${NUM})(?![\\d,.]*[,.]?\\d)\\s*(%|[kmbt]\\b|bln\\b|mln\\b|trln\\b|billion\\b|million\\b|trillion\\b|thousand\\b)?`;
const UNIT = { '%': '%', k: 'K', thousand: 'K', m: 'M', mln: 'M', million: 'M', b: 'B', bln: 'B', billion: 'B', t: 'T', trln: 'T', trillion: 'T' };
export const MULT = { K: 1e3, M: 1e6, B: 1e9, T: 1e12 };

export function parseValue(raw) {
  const m = new RegExp(`^\\s*${VAL}\\s*$`, 'i').exec(String(raw ?? '').replace(/^\s*[<>≤≥]/, ''));
  if (!m) return null;
  const text = m[1].replace(/,/g, '').replace(/^\+/, '').replace(/^[−–]/, '-');
  const n = Number(text);
  return Number.isFinite(n) ? { n, unit: UNIT[(m[2] || '').toLowerCase()] || '', text } : null;
}

/** Titular sacado de una dirección web: en minúsculas y sin signos. Un «4.7» puede ser «-4.7». */
export function isSlugTitle(title) {
  const s = String(title || '').trim();
  return s.length > 0 && !/[A-Z]/.test(s.slice(1)) && !/[%,:;()'’$-]/.test(s);
}

/** Lecturas «dato» de un titular. Una por cada cifra con etiqueta propia; ninguna si es ambiguo. */
export function readingsOf(title) {
  const s = String(title || '').replace(/\s+/g, ' ');
  const out = [];
  const re = new RegExp(`\\bactual\\b\\s*:?\\s*${VAL}\\s*(\\(([^)]*)\\))?`, 'gi');
  let from = 0;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    // Sin paréntesis, la previsión y el previo van detrás, hasta la siguiente cifra con etiqueta.
    const inside = m[4] || s.slice(re.lastIndex).split(/\bactual\b/i)[0];
    const pick = (k) => { const x = new RegExp(`\\b${k}\\b\\s*:?\\s*${VAL}`, 'i').exec(inside); return x ? parseValue(`${x[1]}${x[2] || ''}`) : null; };
    out.push({ label: s.slice(from, m.index).trim(), actual: parseValue(`${m[1]}${m[2] || ''}`), forecast: pick('forecast'), previous: pick('previous'), slug: false });
    from = m.index + m[0].length;
  }
  if (out.length || /\bactual\b/i.test(s)) return out;
  const paren = [...s.matchAll(new RegExp(`${VAL}\\s*\\((?:expected|forecast|estimate|consensus|est\\.?|exp\\.?)\\s+${VAL}(?:[,;]\\s*(?:prior|previous)\\s+${VAL})?\\s*\\)`, 'gi'))];
  if (paren.length === 1) {
    const [m] = paren;
    out.push({ label: s.slice(0, m.index).trim(), actual: parseValue(`${m[1]}${m[2] || ''}`), forecast: parseValue(`${m[3]}${m[4] || ''}`), previous: m[5] ? parseValue(`${m[5]}${m[6] || ''}`) : null, slug: false });
    return out;
  }
  const vs = s.match(/\b(?:vs|versus)\.?(?=\s)/gi) || [];
  if (vs.length !== 1) return out;
  const m = new RegExp(`${VAL}\\s*((?:[mqy]\\/[mqy]|[mqy] [mqy]|mom|yoy|qoq)\\s+)?(?:vs|versus)\\.?\\s+(poll|forecast|consensus|estimate|flash|prelim|prior|previous)?\\s*(?:of\\s+)?${VAL}\\s*((?:[mqy]\\/[mqy]|[mqy] [mqy]|mom|yoy|qoq)\\s+)?(expected|estimated?|est|exp|forecast|consensus|poll|prior|previous|prelim|flash|in (?:january|february|march|april|may|june|july|august|september|october|november|december))?\\b`, 'i').exec(s);
  if (!m) return out;
  const word = (m[8] || m[4] || '').toLowerCase();
  if (!word) return out;
  const other = parseValue(`${m[5]}${m[6] || ''}`);
  const isPrev = /^(?:prior|previous|prelim|flash|in .*)$/.test(word);
  const label = `${s.slice(0, m.index)} ${m[3] || ''} ${m[7] || ''}`.replace(/\s+/g, ' ').trim();
  // Más de una cifra suelta antes del «vs» (fechas aparte) no permite saber de qué dato es.
  if (new RegExp(`${NUM}\\s*%`).test(s.slice(0, m.index))) return out;
  out.push({ label, actual: parseValue(`${m[1]}${m[2] || ''}`), forecast: isPrev ? null : other, previous: isPrev ? other : null, slug: isSlugTitle(s) });
  return out;
}

const BANKS = [['us', /\b(?:fed|fomc|federal reserve)\b/], ['ez', /\b(?:ecb|european central bank)\b/], ['gb', /\b(?:boe|bank of england)\b/],
  ['jp', /\b(?:boj|bank of japan)\b/], ['ch', /\b(?:snb|swiss national bank)\b/], ['ca', /\b(?:boc|bank of canada)\b/],
  ['au', /\b(?:rba|reserve bank of australia)\b/], ['nz', /\b(?:rbnz|reserve bank of new zealand)\b/]];

/** «RBNZ raises OCR by 25 bps to 3%»: decisión de tipos escrita en prosa. */
export function rateDecisionOf(title) {
  const t = clean(title);
  if (/\b(?:expect|expects|expected|forecast|poll|seen|likely|could|may|might|would|should|will|ahead|preview|odds|bets?|bias|if|when|why|how|what|mortgage|lending|deposit)\b|\?/.test(t)) return null;
  const banks = BANKS.filter(([, re]) => re.test(t));
  if (banks.length !== 1) return null;
  const verb = /\b(?:raise[sd]?|hike[sd]?|lift(?:s|ed)?|increase[sd]?)\b/.test(t) ? 1
    : /\b(?:cuts?|lower(?:s|ed)?|reduce[sd]?)\b/.test(t) ? -1
      : /\b(?:holds?|held|keeps?|kept|leaves?|left|maintain(?:s|ed)?|unchanged|steady)\b/.test(t) ? 0 : null;
  if (verb == null || !/\brates?\b|\bocr\b/.test(t)) return null;
  const m = new RegExp(`\\b(?:to|at)\\s+(?:(${NUM})\\s*%?\\s*(?:-|–|to)\\s*)?(${NUM})\\s*%`).exec(t);
  if (!m) return null;
  return { place: banks[0][0], verb, value: Number(m[2]), text: m[2] };
}

export function same(a, b, unitHint) {
  if (!a || !b) return null;
  let x = a.n; let y = b.n;
  if (a.unit && b.unit && a.unit !== b.unit) {
    if (!MULT[a.unit] || !MULT[b.unit]) return false;
    x *= MULT[a.unit]; y *= MULT[b.unit];
  }
  const pct = (a.unit || b.unit || unitHint) === '%';
  const size = Math.max(Math.abs(x), Math.abs(y));
  const tol = pct ? Math.max(0.2, size >= 10 ? size * 0.03 : 0) : ((a.unit || b.unit) ? size * 0.12 : Math.max(size * 0.03, 1));
  return Math.abs(x - y) <= tol + 1e-9;
}

/** Igual a la precisión publicada: 2,083 y 2,08 son el mismo dato; 0,3 y 0,1 no. */
export function exact(a, b) {
  if (!a || !b) return null;
  if (a.unit && b.unit && a.unit !== b.unit && (!MULT[a.unit] || !MULT[b.unit])) return false;
  const scale = (v, other) => (MULT[v.unit] || MULT[other.unit] || 1);
  // «0%» o «55» son «0,0%» y «55,0»: las agencias quitan los ceros finales. Los importes sí se redondean.
  const least = MULT[a.unit] || MULT[b.unit] ? 0 : 1;
  const step = (v, k) => k * 10 ** -Math.max(least, (v.text.split('.')[1] || '').length);
  const ka = scale(a, b); const kb = scale(b, a);
  return Math.abs(a.n * ka - b.n * kb) <= Math.max(step(a, ka), step(b, kb)) / 2 * (1 + 1e-9) && Math.sign(a.n) * Math.sign(b.n) >= 0;
}

/** Magnitudes que no pueden ser negativas: perder el signo no cambia nada. */
const NEVER_NEGATIVE = new Set(['claims', 'claims_cont', 'jolts', 'unemployment', 'pmi_mfg', 'pmi_svc', 'pmi_comp', 'pmi_cons', 'ism_mfg', 'ism_svc', 'ism_prices',
  'chicago_pmi', 'ivey', 'new_home', 'existing_home', 'starts', 'permits', 'mortgage_approvals', 'nahb', 'umich', 'cb_conf', 'ifo', 'kof', 'nfib', 'watchers']);

/** Un nivel nunca negativo sí puede tener una variación negativa: en porcentaje solo vale el paro. */
function neverNegative(id, unit) {
  return NEVER_NEGATIVE.has(id.indicator) && (unit !== '%' || id.indicator === 'unemployment') && !(id.period && id.indicator !== 'unemployment');
}

/** Un titular sin signos solo sirve para magnitudes que nunca son negativas. */
export function signIsSafe(reading) {
  if (!reading.slug) return true;
  return neverNegative(releaseIdentity(reading.label), reading.actual?.unit) || /\bpmi\b/i.test(reading.label);
}

function formatIn(v, unit) {
  if (!unit || v.unit === unit || !v.unit) return `${v.text}${unit || v.unit || ''}`;
  if (!MULT[v.unit] || !MULT[unit]) return null;
  const n = (v.n * MULT[v.unit]) / MULT[unit];
  return `${Number(n.toPrecision(6))}${unit}`;
}

/** Evalúa una lectura contra un evento. Devuelve { ok, reason, value }. */
export function judgeReading(reading, event) {
  const no = (reason) => ({ ok: false, reason });
  if (!reading?.actual) return no('sin cifra legible');
  const h = releaseIdentity(reading.label);
  const e = releaseIdentity(event.title, event.currency);
  if (!h.indicator || h.indicator !== e.indicator) return no('otro indicador');
  if (h.core !== e.core) return no('otra variante');
  if (!sameAdjustment(h, e)) return no('otro ajuste estacional');
  if (!h.place || h.place !== e.place) return no('otro país o sin país');
  if (h.period === 'mixed' || (h.period && e.period && h.period !== e.period)) return no('otro periodo');
  if (h.period && !e.period) return no('otro periodo');

  const calF = parseValue(event.forecast); const calP = parseValue(event.previous);
  const unit = calF?.unit || calP?.unit || '';
  const { actual, forecast, previous } = reading;
  if (actual.unit && unit && actual.unit !== unit && !(MULT[actual.unit] && MULT[unit])) return no('otra unidad');
  if (actual.unit === '%' && !unit && (calF || calP)) return no('otra unidad');

  if (reading.linkConflict) return no('el título y su enlace dan cifras distintas');
  if (reading.slug) {
    // El consenso no prueba el signo ni el valor: sin el titular completo, esa serie queda vacía.
    if (!neverNegative(e, unit)) return no('titular abreviado: signo sin probar');
    // InvestingLive redacta el enlace antes del dato y repite la previsión (PIB de EE. UU., 25-nov-2026).
    if (forecast && actual.n === forecast.n) return no('titular abreviado que repite la previsión');
  }
  const byF = same(forecast, calF, unit);
  // El previo solo prueba si es el mismo dato publicado; una cifra parecida no prueba nada.
  const byP = exact(previous, calP);
  // Los sondeos difieren algo entre medios: con el mismo previo exacto se admite hasta medio punto.
  const samePrev = Boolean(previous && calP && previous.n === calP.n && Math.abs(calP.n) >= 1);
  const nearF = unit === '%' && forecast && calF && Math.abs(forecast.n - calF.n) <= 0.5;
  if (byF === false && !(samePrev && nearF)) return no('la previsión no coincide');
  // En porcentajes, un sondeo que se aparta más de una décima necesita además el previo exacto.
  if (unit === '%' && byF && byP !== true && Math.abs(forecast.n - calF.n) > 0.1 + 1e-9 && Math.abs(calF.n) < 10) return no('la previsión no coincide');
  // «Prelim» y «final» cambian de nombre según la fuente: solo se cruzan si cuadran previsión y previo.
  if (h.edition && e.edition && h.edition !== e.edition && !(byF && byP)) return no('otra edición');
  if (byF !== true && byP !== true) {
    if (byP === false) return no('el previo no coincide');
    return no('sin prueba');
  }
  // Un previo menor que 1 lo comparten muchas series: solo vale si el titular dice el mismo periodo.
  if (byF !== true && Math.abs(calP.n) < 1 && !(e.period && h.period === e.period)) return no('previo demasiado común');
  // Sin periodo en el titular hace falta la previsión: el previo suelto no distingue mensual de anual.
  // Vale solo si el previo es idéntico y no es una cifra pequeña que comparten varias series.
  if (e.period && !h.period && byF !== true && !samePrev) return no('periodo sin confirmar');

  const ref = Math.max(Math.abs(calF?.n || 0), Math.abs(calP?.n || 0));
  const scaled = actual.unit && unit && MULT[actual.unit] ? (actual.n * MULT[actual.unit]) / MULT[unit] : actual.n;
  if (unit !== '%' && ref > 0 && Math.abs(scaled) > ref * 20) return no('tamaño imposible');
  if (unit === '%' && ref > 0 && Math.abs(scaled) > Math.max(ref * 6, 5)) return no('tamaño imposible');
  const value = formatIn(actual, unit);
  if (value == null) return no('otra unidad');
  return { ok: true, reason: byF ? 'previsión' : 'previo', exact: byF ? exact(forecast, calF) === true : true, value };
}

export function judgeRateDecision(decision, event) {
  const e = releaseIdentity(event.title, event.currency);
  if (e.indicator !== 'policy_rate' || !decision || decision.place !== e.place) return { ok: false, reason: 'otro indicador' };
  const prev = parseValue(event.previous);
  if (!prev) return { ok: false, reason: 'sin prueba' };
  const d = Math.round((decision.value - prev.n) * 1000) / 1000;
  // El BCE anuncia tres tipos y el titular no suele decir cuál: hace falta un titular de dato.
  if (e.place === 'ez') return { ok: false, reason: 'el BCE tiene tres tipos' };
  if (!Number.isInteger(Math.round(d * 1e4) / 2500)) return { ok: false, reason: 'cambio que no es múltiplo de 0,25' };
  if (Math.abs(d) > 1 || Math.sign(d) !== decision.verb) return { ok: false, reason: 'el verbo no cuadra con la cifra' };
  const digits = Math.max((prev.text.split('.')[1] || '').length, (decision.text.split('.')[1] || '').length);
  return { ok: true, reason: 'decisión', value: `${decision.value.toFixed(digits)}%` };
}

/** InvestingLive lleva las cifras también en la dirección: si no son las mismas, una de las dos está mal. */
export function linkDisagrees(reading, url) {
  if (reading.slug || !/investinglive\.com\//i.test(String(url || '')) || !reading.actual) return false;
  const slug = String(url).toLowerCase().split('/').pop();
  if (!/-vs-|-versus-/.test(slug)) return false;
  const want = String(Math.abs(reading.actual.n)).replace('.', '-');
  const digits = reading.actual.text.replace(/^-/, '').replace('.', '-');
  const head = slug.split(/-(?:vs|versus)-/)[0];
  // Borrador de InvestingLive: el enlace repite la previsión como dato y el título lleva ya la cifra buena.
  const tail = slug.split(/-(?:vs|versus)-/)[1] || '';
  const nums = (x) => x.match(/\d+(?:-\d+)?(?:[kmbt])?/g) || [];
  if (nums(head).length && nums(tail).length && nums(head).at(-1) === nums(tail)[0]) return false;
  const has = (x) => new RegExp(`(?:^|-)${x}(?:[kmbt]|bln|mln)?(?:-|$)`).test(head);
  return !/\d/.test(head) ? false : !(has(want) || has(digits));
}

function evidence(n, reading, event, verdict, capturedAt) {
  const official = isSeriesIssuer(n, releaseIdentity(event.title, event.currency));
  return {
    rule: RELEASE_RULE, value: verdict.value, proof: verdict.reason,
    source: n.source || null, source_id: n.source_id || null, official, origin: official ? 'primary' : 'secondary', url: n.url || null, headline: n.title,
    headline_forecast: reading?.forecast ? `${reading.forecast.text}${reading.forecast.unit}` : null,
    headline_previous: reading?.previous ? `${reading.previous.text}${reading.previous.unit}` : null,
    ...(verdict.exact === undefined ? {} : { proof_exact: verdict.exact }),
    published_at: n.published_at, captured_at: capturedAt,
    event_at: event.event_at, calendar_forecast: event.forecast ?? null, calendar_previous: event.previous ?? null,
  };
}

/** Una prueba leída antes de la hora oficial, o antes de que saliera su titular, no vale. */
export function capturedEarly(proof, eventAt) {
  const read = Date.parse(proof?.captured_at || '');
  return Number.isFinite(read) && read < Math.max(Date.parse(eventAt), Date.parse(proof.published_at) || 0);
}

/**
 * Enlaza titulares con la agenda.
 * - El titular más antiguo que pasa la regla fija la cifra. Otro titular posterior no la cambia.
 * - Solo el organismo que publica la serie, con un documento de su web, puede corregirla. La prueba
 *   sustituida se guarda entera, también si corrige más de una vez.
 * - Nada se publica antes de tiempo: el reloj de la captura tiene que haber llegado a la hora oficial
 *   y a la hora del titular. Mientras tanto el titular queda marcado con `figure_pending`.
 */
export function linkReleases(news, events, { capturedAt = new Date().toISOString() } = {}) {
  const rejected = [];
  const clock = Date.parse(capturedAt);
  for (const e of events) if (e.actual != null && (e.actual_evidence?.rule !== RELEASE_RULE || disprovenEvidence(e.actual_evidence) || Date.parse(e.event_at) > clock || capturedEarly(e.actual_evidence, e.event_at))) { e.actual = null; e.news_item_id = null; e.actual_evidence = null; }
  const list = news.filter((n) => !isDisproven(n)).sort((a, b) => Date.parse(a.published_at) - Date.parse(b.published_at));
  // Una hora orientativa (el Banco de Japón no fija la suya) no es hora oficial: no retiene nada.
  const imminent = events.filter((e) => { if (e.time_tentative) return false; const left = Date.parse(e.event_at) - clock; return left > 0 && left <= EARLY_FIGURE_MS; });
  for (const n of list) {
    const at = Date.parse(n.published_at);
    if (!Number.isFinite(at)) continue;
    // Primera pregunta: ¿parece el resultado de un dato que aún no ha salido? Entonces espera, con prueba o sin ella.
    // La segunda, si la cifra merece entrar en la agenda, se contesta más abajo y es más exigente.
    if (at > clock || imminent.some((e) => at >= Date.parse(e.event_at) - EARLY_FIGURE_MS && looksLikeResult(n, e))) n.figure_pending = true; else delete n.figure_pending;
    // Si el titular no trae cifra pero el cuerpo la etiqueta (ACTUAL…), se lee con el titular como nombre.
    const inBody = /\bactual\b/i.test(String(n.body || '')) && !readingsOf(n.title).length;
    const readings = readingsOf(inBody ? `${n.title} ${n.body}` : n.title).map((r) => ({ ...r, linkConflict: linkDisagrees(r, n.url) }));
    const rate = readings.length ? null : rateDecisionOf(n.title);
    if (!readings.length && !rate) continue;
    const jobs = readings.length ? readings.map((r) => ({ r, judge: (e) => judgeReading(r, e), win: MATCH_WINDOW_MS }))
      : [{ r: null, judge: (e) => judgeRateDecision(rate, e), win: RATE_WINDOW_MS }];
    for (const job of jobs) {
      const hits = [];
      for (const e of events) {
        const wait = at - Date.parse(e.event_at);
        if (!Number.isFinite(wait) || wait > job.win || wait < -MATCH_WINDOW_MS) continue;
        const v = job.judge(e);
        if (!v.ok) { if (!/^otro indicador|^otro país/.test(v.reason)) rejected.push({ title: n.title, event: e.title, reason: v.reason }); continue; }
        if (wait < 0) { rejected.push({ title: n.title, event: e.title, reason: 'antes de la hora oficial' }); continue; }
        if (clock < Math.max(at, Date.parse(e.event_at))) { n.figure_pending = true; rejected.push({ title: n.title, event: e.title, reason: 'antes de la hora según el reloj' }); continue; }
        hits.push({ e, v });
      }
      if (hits.length > 1) { rejected.push({ title: n.title, event: hits.map((x) => x.e.title).join(' | '), reason: 'encaja en más de un evento' }); continue; }
      if (!hits.length) continue;
      const { e, v } = hits[0];
      n.calendar_title = e.title;
      if (e.impact === 'High') n.impact = Math.max(n.impact || 1, 4);
      const now = evidence(n, job.r, e, v, capturedAt);
      const old = e.actual_evidence;
      if (e.actual == null) { e.actual = v.value; e.news_item_id = n.id || null; e.actual_evidence = now; }
      else if (now.official && !(Date.parse(old?.issuer_last?.published_at || (old?.official ? old.published_at : '')) >= at)) {
        // La última palabra del emisor se anota aunque repita el valor; así un comunicado anterior que
        // llegue tarde no la deshace.
        const said = { published_at: n.published_at, captured_at: capturedAt, url: n.url || null, headline: n.title, value: v.value };
        if (e.actual === v.value) { e.actual_evidence = { ...old, issuer_last: said }; continue; }
        now.issuer_last = said;
        const { corrected: earlier = [], ...replaced } = old || { value: e.actual };
        now.corrected = [...earlier, { ...replaced, replaced_at: capturedAt }];
        e.actual = v.value; e.news_item_id = n.id || null; e.actual_evidence = now;
      }
    }
  }
  return { rejected };
}
