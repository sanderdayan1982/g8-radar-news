/**
 * Cifras leídas en la serie del organismo que las publica (lote 2, 27-dic-2026).
 *
 * Completa la agenda sin esperar a un titular y confirma o corrige lo que contó una agencia.
 * Una cifra entra solo si: la serie está en la tabla SERIES, el periodo es el que toca a esa cita, el
 * organismo la publicó a la hora oficial o después, y su dato anterior cuadra con el previo de la agenda.
 * `primary` = la web del propio organismo. `secondary` = FRED, que copia la serie: rellena, nunca corrige.
 * Reglas completas: docs/LOTE2_REGLAS.md
 */
import { execFile } from 'node:child_process';
import { UA } from './config.js';
import { decodeEntities, parseNaiveInTimeZone } from './enrich.js';
import { MULT, RELEASE_RULE, exact, parseValue, same } from './releaseMatch.js';

const MIN = 60_000;
const H = 60 * MIN;
/** Hasta cuándo se busca una cifra, y desde cuándo basta con mirar una vez cada media hora. */
export const OFFICIAL_WINDOW_MS = 72 * H;
const EAGER_MS = 3 * H;

const fred = (id, how, lag, x = {}) => ({ via: 'fred', id, how, lag, ...x });
const statcan = (pid, coord, how, lag, x = {}) => ({ via: 'statcan', id: `${pid}|${`${coord}${'.0'.repeat(10)}`.split('.').slice(0, 10).join('.')}`, how, lag, ...x });
const ons = (path, how, lag, x = {}) => ({ via: 'ons', id: path, how, lag, ...x });
const eurostat = (query, lag, x = {}) => ({ via: 'eurostat', id: query, how: 'level', lag, ...x });
const census = (id, how, x = {}) => ({ via: 'census', id, how, lag: 1, ...x });
const bea = (doc, row, x = {}) => ({ via: 'bea', id: doc, row, how: 'level', lag: 1, ...x });
const ecb = (key, lag) => ({ via: 'ecb', id: key, how: 'level', lag });
const bfs = (page) => ({ via: 'bfs', id: page, how: 'level', lag: 1 });

const HICP = 'prc_hicp_minr?geo=EA&coicop18=';
/** Cada cita de la agenda, con su serie. Varias entradas: se prueban en orden, primero la del organismo. */
export const SERIES = Object.freeze({
  'USD|CPI m/m': [fred('CPIAUCSL', 'pct1', 1)],
  'USD|Core CPI m/m': [fred('CPILFESL', 'pct1', 1)],
  'USD|CPI y/y': [fred('CPIAUCNS', 'pct12', 1)],
  'USD|Core CPI y/y': [fred('CPILFENS', 'pct12', 1)],
  'USD|PPI m/m': [fred('PPIFIS', 'pct1', 1)],
  'USD|Core PPI m/m': [fred('PPIFES', 'pct1', 1)],
  'USD|Average Hourly Earnings m/m': [fred('CES0500000003', 'pct1', 1)],
  'USD|Unemployment Rate': [fred('UNRATE', 'level', 1)],
  'USD|Non-Farm Employment Change': [fred('PAYEMS', 'diff', 1, { mult: 1e3 })],
  'USD|JOLTS Job Openings': [fred('JTSJOL', 'level', 2, { mult: 1e3 })],
  'USD|Unemployment Claims': [fred('ICSA', 'level', 0, { freq: 'W' })],
  'USD|Core PCE Price Index m/m': [bea('pio', 'PCE price index excluding food and energy'), fred('PCEPILFE', 'pct1', 1)],
  'USD|Personal Income m/m': [bea('pio', 'Current-dollar personal income'), fred('PI', 'pct1', 1)],
  'USD|Personal Spending m/m': [bea('pio', 'Current-dollar PCE'), fred('PCE', 'pct1', 1)],
  'USD|Advance GDP q/q': [bea('gdp', 'Real GDP', { freq: 'Q', edition: 'Advance' })],
  'USD|Prelim GDP q/q': [bea('gdp', 'Real GDP', { freq: 'Q', edition: 'Second' })],
  'USD|Final GDP q/q': [bea('gdp', 'Real GDP', { freq: 'Q', edition: 'Third' })],
  'USD|Retail Sales m/m': [census('retail_sales', 'change'), fred('RSAFS', 'pct1', 1)],
  'USD|Core Retail Sales m/m': [fred('RSFSXMV', 'pct1', 1)],
  'USD|Durable Goods Orders m/m': [census('durable_goods', 'change'), fred('DGORDER', 'pct1', 1)],
  'USD|Core Durable Goods Orders m/m': [fred('ADXTNO', 'pct1', 1)],
  'USD|Factory Orders m/m': [census('mfg_orders', 'change', { lag: 2 }), fred('AMTMNO', 'pct1', 2)],
  'USD|Construction Spending m/m': [census('construction_value', 'change', { lag: 2 }), fred('TTLCONS', 'pct1', 2)],
  'USD|Business Inventories m/m': [census('business_sales', 'change', { lag: 2 })],
  'USD|New Home Sales': [census('home_sales', 'annual_rate'), fred('HSN1F', 'level', 1, { mult: 1e3 })],
  'USD|Housing Starts': [census('housing_starts', 'annual_rate'), fred('HOUST', 'level', 1, { mult: 1e3 })],
  'USD|Building Permits': [fred('PERMIT', 'level', 1, { mult: 1e3 })],
  'USD|Industrial Production m/m': [fred('INDPRO', 'pct1', 1)],
  'USD|Capacity Utilization Rate': [fred('TCU', 'level', 1)],
  'USD|Import Prices m/m': [fred('IR', 'pct1', 1)],
  'USD|Philly Fed Manufacturing Index': [fred('GACDFSA066MSFRBPHI', 'level', 0)],
  'USD|Empire State Manufacturing Index': [fred('GACDISA066MSFRBNY', 'level', 0)],
  'USD|Trade Balance': [census('intl_trade', 'level', { lag: 2 }), fred('BOPGSTB', 'level', 2, { mult: 1e6 })],
  'USD|Federal Budget Balance': [fred('MTSDS133FMS', 'level', 1, { mult: 1e6 })],
  'USD|HPI m/m': [fred('HPIPONM226S', 'pct1', 2)],
  'USD|S&P/CS Composite-20 HPI y/y': [fred('SPCS20RNSA', 'pct12', 2)],
  'USD|Goods Trade Balance': [census('adv_intl_trade', 'level')],
  'USD|Prelim Wholesale Inventories m/m': [census('adv_mwts', 'change')],
  'USD|Final Wholesale Inventories m/m': [census('wholesale', 'change', { lag: 2 })],

  'CAD|CPI m/m': [statcan(18100004, '2.2', 'pct1', 1)],
  'CAD|Median CPI y/y': [statcan(18100256, '1.2', 'level', 1)],
  'CAD|Trimmed CPI y/y': [statcan(18100256, '1.3', 'level', 1)],
  'CAD|Core CPI m/m': [statcan(18100256, '1.5', 'pct1', 1)],
  'CAD|Employment Change': [statcan(14100287, '1.3.1.1.1.1', 'diff', 1, { mult: 1e3 })],
  'CAD|Unemployment Rate': [statcan(14100287, '1.7.1.1.1.1', 'level', 1)],
  'CAD|GDP m/m': [statcan(36100434, '1.1.1.1', 'pct1', 2)],
  'CAD|Retail Sales m/m': [statcan(20100056, '1.1.1.2', 'pct1', 2)],
  'CAD|Manufacturing Sales m/m': [statcan(16100047, '1.1.2.1', 'pct1', 2)],
  'CAD|Wholesale Sales m/m': [statcan(20100074, '1.46.2', 'pct1', 2)],
  'CAD|Trade Balance': [statcan(12100011, '1.3.2.2.1', 'level', 2, { mult: 1e6 })],
  'CAD|Current Account': [statcan(36100018, '1.3.1', 'level', 1, { mult: 1e6, freq: 'Q' })],
  'CAD|Foreign Securities Purchases': [statcan(36100028, '1.1.1', 'level', 2, { mult: 1e6 })],
  'CAD|IPPI m/m': [statcan(18100265, '1.1', 'pct1', 1)],
  'CAD|RMPI m/m': [statcan(18100268, '1.1', 'pct1', 1)],
  'CAD|NHPI m/m': [statcan(18100205, '1.1', 'pct1', 1)],

  'GBP|CPI y/y': [ons('economy/inflationandpriceindices/timeseries/d7g7/mm23', 'level', 1)],
  'GBP|Core CPI y/y': [ons('economy/inflationandpriceindices/timeseries/dko8/mm23', 'level', 1)],
  'GBP|RPI y/y': [ons('economy/inflationandpriceindices/timeseries/czbh/mm23', 'level', 1)],
  'GBP|Retail Sales m/m': [ons('businessindustryandtrade/retailindustry/timeseries/j5ec/drsi', 'level', 1)],
  'GBP|GDP m/m': [ons('economy/grossdomesticproductgdp/timeseries/ecyx/mgdp', 'level', 2)],
  'GBP|Prelim GDP q/q': [ons('economy/grossdomesticproductgdp/timeseries/ihyq/pn2', 'level', 1, { freq: 'Q' })],
  'GBP|Final GDP q/q': [ons('economy/grossdomesticproductgdp/timeseries/ihyq/qna', 'level', 1, { freq: 'Q' })],
  'GBP|Unemployment Rate': [ons('employmentandlabourmarket/peoplenotinwork/unemployment/timeseries/mgsx/lms', 'level', 3)],
  'GBP|Average Earnings Index 3m/y': [ons('employmentandlabourmarket/peopleinwork/earningsandworkinghours/timeseries/kac3/lms', 'level', 2)],
  'GBP|Index of Services 3m/3m': [ons('economy/grossdomesticproductgdp/timeseries/ed3p/mgdp', 'level', 2)],
  'GBP|Claimant Count Change': [ons('employmentandlabourmarket/peoplenotinwork/outofworkbenefits/timeseries/bcjd/unem', 'diff', 1, { mult: 1e3 })],
  'GBP|Industrial Production m/m': [ons('economy/economicoutputandproductivity/output/timeseries/k27q/diop', 'level', 2)],
  'GBP|Manufacturing Production m/m': [ons('economy/economicoutputandproductivity/output/timeseries/k27y/diop', 'level', 2)],
  'GBP|Goods Trade Balance': [ons('economy/nationalaccounts/balanceofpayments/timeseries/boki/mret', 'level', 2, { mult: 1e6 })],
  'GBP|Current Account': [ons('economy/nationalaccounts/balanceofpayments/timeseries/hbop/pnbp', 'level', 1, { mult: 1e6, freq: 'Q' })],
  'GBP|Public Sector Net Borrowing': [ons('economy/governmentpublicsectorandtaxes/publicsectorfinance/timeseries/j5ii/pusf', 'level', 1, { mult: -1e6 })],
  'GBP|Prelim Business Investment q/q': [ons('economy/grossdomesticproductgdp/timeseries/npel/cxnv', 'pct1', 1, { freq: 'Q' })],
  'GBP|Revised Business Investment q/q': [ons('economy/grossdomesticproductgdp/timeseries/npel/cxnv', 'pct1', 1, { freq: 'Q' })],

  'EUR|CPI Flash Estimate y/y': [eurostat(`${HICP}TOTAL&unit=RCH_A`, 0, { early: true })],
  'EUR|Core CPI Flash Estimate y/y': [eurostat(`${HICP}TOT_X_NRG_FOOD&unit=RCH_A`, 0, { early: true })],
  'EUR|Final CPI y/y': [eurostat(`${HICP}TOTAL&unit=RCH_A`, 1)],
  'EUR|Final Core CPI y/y': [eurostat(`${HICP}TOT_X_NRG_FOOD&unit=RCH_A`, 1)],
  'EUR|Unemployment Rate': [eurostat('une_rt_m?geo=EA21&s_adj=SA&age=TOTAL&sex=T&unit=PC_ACT', 1, { early: true })],
  'EUR|Industrial Production m/m': [eurostat('sts_inpr_m?geo=EA21&s_adj=SCA&nace_r2=B-D&unit=PCH_PRE', 2)],
  'EUR|Retail Sales m/m': [eurostat('sts_trtu_m?geo=EA21&s_adj=SCA&nace_r2=G47&indic_bt=VOL_SLS&unit=PCH_PRE', 2)],
  'EUR|PPI m/m': [eurostat('sts_inppd_m?geo=EA21&s_adj=NSA&nace_r2=B-E36&unit=PCH_PRE', 2)],
  'EUR|Flash Employment Change q/q': [eurostat('namq_10_pe?geo=EA21&s_adj=SCA&na_item=EMP_DC&unit=PCH_PRE_PER', 1, { freq: 'Q' })],
  'EUR|Final Employment Change q/q': [eurostat('namq_10_pe?geo=EA21&s_adj=SCA&na_item=EMP_DC&unit=PCH_PRE_PER', 1, { freq: 'Q' })],
  'EUR|M3 Money Supply y/y': [ecb('BSI/M.U2.Y.V.M30.X.I.U2.2300.Z01.A', 1)],
  'EUR|Private Loans y/y': [ecb('BSI/M.U2.Y.U.A20T.A.I.U2.2250.Z01.A', 1)],

  'CHF|CPI m/m': [bfs('konsumentenpreise')],
  'CHF|PPI m/m': [bfs('themen/preise/produzenten-importpreise')],
});

export const seriesFor = (e) => SERIES[`${e?.currency}|${e?.title}`] || null;
/** FRED copia la serie; el BCE es el organismo, pero su servicio no dice a qué hora publicó. Los dos solo rellenan. */
export const isPrimary = (s) => s.via !== 'fred' && s.via !== 'ecb';

// ---------------------------------------------------------------- periodos
export function shiftPeriod(period, n) {
  const q = /^(\d{4})-Q([1-4])$/.exec(period);
  if (q) { const k = Number(q[1]) * 4 + Number(q[2]) - 1 + n; return `${Math.floor(k / 4)}-Q${(((k % 4) + 4) % 4) + 1}`; }
  const m = /^(\d{4})-(\d{2})$/.exec(period);
  if (m) { const k = Number(m[1]) * 12 + Number(m[2]) - 1 + n; return `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')}`; }
  return new Date(Date.parse(`${period}T00:00:00Z`) + n * 7 * 24 * H).toISOString().slice(0, 10);
}

/** El periodo que toca publicar en esa cita. */
export function expectedPeriod(event, series) {
  const d = new Date(event.event_at);
  if (series.freq === 'W') {
    // Las solicitudes de paro cierran el sábado anterior, al menos cuatro días antes de salir.
    const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - 4));
    x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 1) % 7));
    return x.toISOString().slice(0, 10);
  }
  if (series.freq === 'Q') return shiftPeriod(`${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3) + 1}`, -series.lag);
  // Algunos datos del euro salen a final de mes o en los primeros días del siguiente.
  const lag = series.early && d.getUTCDate() < 15 ? series.lag + 1 : series.lag;
  return shiftPeriod(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`, -lag);
}

/** Valor de un periodo, con la transformación que usa la agenda. */
export function valueAt(points, period, how) {
  const v = (p) => (Number.isFinite(points[p]) ? points[p] : NaN);
  const x = v(period);
  if (how === 'pct1') return (x / v(shiftPeriod(period, -1)) - 1) * 100;
  if (how === 'pct12') return (x / v(shiftPeriod(period, -12)) - 1) * 100;
  if (how === 'diff') return x - v(shiftPeriod(period, -1));
  return x;
}

// ---------------------------------------------------------------- lectores
async function get(url, { json = false, body = null, timeoutMs = 10_000 } = {}) {
  const res = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: { 'User-Agent': UA, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return json ? res.json() : res.text();
}

/**
 * FRED no contesta a un programa que se presenta como un navegador (29-dic-2026: todas las lecturas del
 * actualizador agotaban el tiempo). Se lee con curl y con su propio nombre, como en los otros paneles.
 */
function getPlain(url, timeoutSec = 20) {
  return new Promise((resolve, reject) => {
    execFile('curl', ['-sS', '--fail', '-m', String(timeoutSec), url], { maxBuffer: 8 * 1024 * 1024 }, (err, out, said) => {
      if (err) reject(new Error(String(said || err.message).trim().slice(0, 80))); else resolve(out);
    });
  });
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function getFred(url) {
  try { return await getPlain(url); } catch { await pause(2_000); return getPlain(url); }
}

const MONTHS_EN = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTHS_DE = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
const monthPeriod = (name, year, names) => { const k = names.indexOf(String(name).toLowerCase()); return k < 0 ? null : `${year}-${String(k + 1).padStart(2, '0')}`; };
const num = (s) => { const t = String(s ?? '').replace(/[−–]/g, '-').replace(/[,+\s%*°]/g, ''); return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN; };

export function parseFredCsv(text, freq) {
  const [head, ...rows] = String(text).trim().split(/\r?\n/).map((l) => l.split(','));
  const out = {};
  head.slice(1).forEach((id, k) => {
    out[id] = { points: {} };
    for (const r of rows) {
      const v = num(r[k + 1]);
      if (!Number.isFinite(v)) continue;
      out[id].points[freq === 'W' ? r[0] : r[0].slice(0, 7)] = v;
    }
  });
  return out;
}

async function readFred(list) {
  const out = {};
  for (const freq of new Set(list.map((s) => s.freq || 'M'))) {
    const ids = [...new Set(list.filter((s) => (s.freq || 'M') === freq).map((s) => s.id))];
    const since = new Date(Date.now() - 500 * 24 * H).toISOString().slice(0, 10);
    // La descarga admite una docena de series: se piden de diez en diez, una petición tras otra.
    const parsed = {};
    for (let k = 0; k < ids.length; k += 10) Object.assign(parsed, parseFredCsv(await getFred(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${ids.slice(k, k + 10).join(',')}&cosd=${since}`), freq));
    for (const id of ids) if (parsed[id]) out[id] = { ...parsed[id], source: 'FRED (St. Louis Fed)', source_id: 'fred', url: `https://fred.stlouisfed.org/series/${id}` };
  }
  return out;
}

export function parseStatcan(rows) {
  const out = {};
  for (const r of rows || []) {
    const o = r?.object;
    if (r?.status !== 'SUCCESS' || !o) continue;
    const points = {}; const releases = {};
    for (const p of o.vectorDataPoint || []) {
      const v = num(p.value);
      if (!Number.isFinite(v)) continue;
      const key = o.quarterly ? `${p.refPer.slice(0, 4)}-Q${Math.floor((Number(p.refPer.slice(5, 7)) - 1) / 3) + 1}` : p.refPer.slice(0, 7);
      points[key] = v;
      const at = parseNaiveInTimeZone(p.releaseTime, 'America/Toronto');
      if (Number.isFinite(at)) releases[key] = new Date(at).toISOString();
    }
    out[`${o.productId}|${o.coordinate}`] = { points, releases };
  }
  return out;
}

async function readStatcan(list) {
  const ids = [...new Set(list.map((s) => s.id))];
  const quarterly = new Set(list.filter((s) => s.freq === 'Q').map((s) => s.id));
  const rows = await get('https://www150.statcan.gc.ca/t1/wds/rest/getDataFromCubePidCoordAndLatestNPeriods', {
    json: true, body: ids.map((id) => ({ productId: Number(id.split('|')[0]), coordinate: id.split('|')[1], latestN: 4 })),
  });
  for (const r of rows) if (r?.object && quarterly.has(`${r.object.productId}|${r.object.coordinate}`)) r.object.quarterly = true;
  const out = parseStatcan(rows);
  for (const [id, r] of Object.entries(out)) Object.assign(r, { source: 'Statistics Canada', source_id: 'statcan-wds', url: `https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=${id.split('|')[0]}01` });
  return out;
}

export function parseOns(doc) {
  const points = {}; const releases = {};
  for (const m of [...(doc?.months || []).slice(-15), ...(doc?.quarters || []).slice(-6)]) {
    const key = m.quarter ? `${m.year}-${m.quarter}` : monthPeriod(m.month, m.year, MONTHS_EN);
    const v = num(m.value);
    if (!key || !Number.isFinite(v)) continue;
    points[key] = v;
    if (m.updateDate) releases[key] = m.updateDate;
  }
  return { points, releases, released: doc?.description?.releaseDate || null, day: true, title: doc?.description?.title || null };
}

async function readOns(list) {
  const out = {};
  await Promise.all([...new Set(list.map((s) => s.id))].map(async (path) => {
    const url = `https://www.ons.gov.uk/${path}`;
    out[path] = { ...parseOns(await get(`${url}/data`, { json: true })), source: 'ONS', source_id: 'ons-series', url };
  }));
  return out;
}

export function parseEurostat(doc) {
  const dims = doc?.id || Object.keys(doc?.dimension || {});
  if (!dims.includes('time') || dims.some((d, k) => d !== 'time' && doc.size[k] !== 1)) return null;
  const points = {};
  for (const [label, k] of Object.entries(doc.dimension.time.category.index)) {
    const v = doc.value?.[k];
    if (Number.isFinite(v)) points[label] = v;
  }
  const at = Date.parse(doc.updated);
  return { points, released: Number.isFinite(at) ? new Date(at).toISOString() : null, title: doc.label || null };
}

async function readEurostat(list) {
  const out = {};
  await Promise.all([...new Set(list.map((s) => s.id))].map(async (id) => {
    const parsed = parseEurostat(await get(`https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/${id}&format=JSON&lang=EN&lastTimePeriod=5`, { json: true }));
    if (parsed) out[id] = { ...parsed, source: 'Eurostat', source_id: 'eurostat-data', url: `https://ec.europa.eu/eurostat/databrowser/view/${id.split('?')[0]}/default/table` };
  }));
  return out;
}

/** Sala de indicadores del Census: «November 2026: -1.6° % Change» y, en vivienda, la tasa anual del texto. */
export function parseCensus(xml) {
  const out = {};
  for (const block of String(xml).match(/<item>[\s\S]*?<\/item>/g) || []) {
    const tag = (t) => (new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`).exec(block)?.[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '');
    const text = decodeEntities(tag('description').replace(/<br>/g, ' ¶ '));
    const change = {};
    for (const m of text.matchAll(/([A-Z][a-z]+) (20\d{2})(?: \(r\))?: ([-+−]?[\d.,]+)[*°]*\s*% Change/g)) change[monthPeriod(m[1], m[2], MONTHS_EN)] ??= num(m[3]);
    const annual_rate = {};
    const a = /in ([A-Z][a-z]+) (20\d{2}) were at a seasonally adjusted annual rate of ([\d,]+)\b[\s\S]*?revised ([A-Z][a-z]+) (20\d{2}) estimate of ([\d,]+)/.exec(text);
    if (a) { annual_rate[monthPeriod(a[1], a[2], MONTHS_EN)] = num(a[3]); annual_rate[monthPeriod(a[4], a[5], MONTHS_EN)] = num(a[6]); }
    // Balanza: el texto da el saldo y sus dos meses; el año sale de la lista de variaciones.
    const level = {};
    const t = /trade (deficit|surplus) in goods(?: and services)? \w+ to \$([\d,.]+) (billion|million) in ([A-Z][a-z]+) from \$([\d,.]+) (billion|million) in ([A-Z][a-z]+)/.exec(text);
    if (t) {
      const amount = (n, unit) => (t[1] === 'deficit' ? -1 : 1) * num(n) * (unit === 'billion' ? 1e9 : 1e6);
      const month = (name) => Object.keys(change).find((k) => k === monthPeriod(name, k.slice(0, 4), MONTHS_EN));
      for (const [name, n, unit] of [[t[4], t[2], t[3]], [t[7], t[5], t[6]]]) if (month(name)) level[month(name)] = amount(n, unit);
    }
    const at = Date.parse(tag('pubDate'));
    out[tag('guid').trim()] = { by: { change, annual_rate, level }, released: Number.isFinite(at) ? new Date(at).toISOString() : null, title: decodeEntities(tag('title')), url: decodeEntities(tag('link')) };
  }
  return out;
}

async function readCensus() {
  const out = parseCensus(await get('https://www.census.gov/economic-indicators/indicator.xml'));
  for (const r of Object.values(out)) Object.assign(r, { source: 'US Census Bureau', source_id: 'census' });
  return out;
}

/** Portal de datos del BCE: una fila por mes. Su sello es el de la descarga, así que no prueba la hora de publicación. */
export function parseEcb(text) {
  const [head, ...rows] = String(text).trim().split(/\r?\n/).map((l) => l.split(','));
  const t = head.indexOf('TIME_PERIOD'); const v = head.indexOf('OBS_VALUE');
  const points = {};
  if (t > 0 && v > 0) for (const r of rows) if (/^\d{4}-\d{2}$/.test(r[t]) && Number.isFinite(num(r[v]))) points[r[t]] = num(r[v]);
  return { points };
}

async function readEcb(list) {
  const out = {};
  await Promise.all([...new Set(list.map((s) => s.id))].map(async (key) => {
    const parsed = parseEcb(await get(`https://data-api.ecb.europa.eu/service/data/${key}?lastNObservations=4&format=csvdata`));
    out[key] = { ...parsed, source: 'ECB Data Portal', source_id: 'ecb-data', url: `https://data.ecb.europa.eu/data/datasets/${key.replace('/', '/BSI.')}` };
  }));
  return out;
}

const cells = (row) => [...row.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((m) => decodeEntities(m[1]));

/** Tablas de las notas del BEA: ingresos y gasto (mes anterior y mes) y PIB (una columna por estimación). */
export function parseBea(html, kind) {
  const rows = {};
  let edition = null;
  let months = null;
  for (const table of String(html).match(/<table[\s\S]*?<\/table>/g) || []) {
    const list = (table.match(/<tr[\s\S]*?<\/tr>/g) || []).map(cells).map((r) => r.map((c) => c.trim()));
    const head = list.find((r) => (kind === 'gdp' ? r.some((c) => /Estimate$/.test(c)) : r.filter((c) => monthPeriod(c.split(' ')[0], '2026', MONTHS_EN)).length >= 2));
    if (!head) continue;
    if (kind === 'gdp') edition = head.filter((c) => /Estimate$/.test(c)).at(-1).split(' ')[0];
    else months = head.filter((c) => monthPeriod(c.split(' ')[0], '2026', MONTHS_EN)).map((c) => c.split(' ')[0]);
    for (const r of list) {
      const values = r.slice(1).filter((c) => c !== '').map(num);
      if (r[0] && values.length >= 1 && values.every(Number.isFinite)) rows[r[0]] ??= values;
    }
    break;
  }
  return { rows, edition, months };
}

async function readBea(list) {
  const index = await get('https://www.bea.gov/news/current-releases');
  const out = {};
  for (const kind of new Set(list.map((s) => s.id))) {
    const re = kind === 'gdp' ? /^GDP \((?:Advance|Second|Third) Estimate\).*?([1-4])(?:st|nd|rd|th) Quarter.*?(20\d{2})/ : /^Personal Income and Outlays, ([A-Z][a-z]+) (20\d{2})/;
    for (const row of index.match(/<tr class="release-row">[\s\S]*?<\/tr>/g) || []) {
      const a = /<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(row);
      const title = decodeEntities(a?.[2]);
      const m = re.exec(title);
      if (!m) continue;
      const url = new URL(a[1], 'https://www.bea.gov').href;
      const parsed = parseBea(await get(url), kind);
      out[kind] = {
        ...parsed, title, url, source: 'BEA', source_id: 'bea',
        period: kind === 'gdp' ? `${m[2]}-Q${m[1]}` : monthPeriod(m[1], m[2], MONTHS_EN),
        released: new Date(Date.parse(/datetime="([^"]+)"/.exec(row)?.[1] || '')).toISOString(),
      };
      break;
    }
  }
  return out;
}

/** Oficina de estadística suiza: una página por índice, con la nota de cada mes (texto en alemán). */
export function parseBfs(html) {
  const points = {}; const releases = {}; const items = [];
  for (const m of String(html).matchAll(/<a[^>]+href="(\/de\/news\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const at = Date.parse(/datetime="([^"]+)"/.exec(m[2])?.[1] || '');
    const t = decodeEntities(m[2]);
    const p = /(Landesindex der Konsumentenpreise|Produzenten- und Importpreisindex) im ([A-Za-zä]+) (20\d{2})/.exec(t);
    const period = p && monthPeriod(p[2], p[3], MONTHS_DE);
    if (!period || !Number.isFinite(at)) continue;
    const said = t.slice(t.indexOf(p[0]) + p[0].length);
    const first = said.split(/\.\s/)[0];
    const change = /um (\d+,\d+)\s*%/.exec(first);
    const verb = /\b(?:sank|sanken|fiel|ging|gingen|reduzierte|verringerte|nahm(?:en)? [^.]*ab)\b/.test(first) ? -1
      : /\b(?:stieg|stiegen|erhöhte|nahm(?:en)? [^.]*zu)\b/.test(first) ? 1 : /\b(?:unverändert|stabil)\b/.test(first) ? 0 : null;
    const value = !/Vormonat/.test(first) || verb == null ? NaN : verb === 0 && !change ? 0 : change && verb ? verb * Number(change[1].replace(',', '.')) : NaN;
    if (Number.isFinite(value)) points[period] = value;
    releases[period] = new Date(at).toISOString();
    const yoy = /Vorjahresmonat[^.]*?([+\-−–]?\d+,\d+)\s*%/.exec(said);
    items.push({ cpi: /^Landes/.test(p[1]), period, value, yoy: yoy ? Number(yoy[1].replace(/[−–]/, '-').replace(',', '.')) : null, url: new URL(m[1], 'https://statistik.admin.ch').href, published_at: new Date(at).toISOString() });
  }
  return { points, releases, items };
}

async function readBfs(list) {
  const out = {};
  await Promise.all([...new Set(list.map((s) => s.id))].map(async (page) => {
    const url = `https://statistik.admin.ch/de/${page}`;
    const parsed = parseBfs(await get(url));
    out[page] = { ...parsed, source: 'Swiss Federal Statistical Office', source_id: 'bfs', url };
  }));
  return out;
}

export const READERS = { fred: readFred, statcan: readStatcan, ons: readOns, eurostat: readEurostat, census: readCensus, ecb: readEcb, bea: readBea, bfs: readBfs };

// ---------------------------------------------------------------- juicio
/** Lo que dice una lectura para esa cita: valor, dato anterior y hora de publicación. */
export function readingFor(series, doc, event) {
  const period = expectedPeriod(event, series);
  if (series.via === 'bea') {
    const row = doc.rows?.[series.row];
    if (!row || doc.period !== period) return { period, value: NaN };
    if (series.edition && doc.edition !== series.edition) return { period, value: NaN };
    return { period, value: row.at(-1), previous: row.length > 1 ? row.at(-2) : NaN, released: doc.released };
  }
  const points = doc.by ? doc.by[series.how] : doc.points;
  const how = doc.by ? 'level' : series.how;
  const k = series.mult || 1;
  const isRate = how === 'pct1' || how === 'pct12';
  const value = valueAt(points || {}, period, how) * (isRate ? 1 : k);
  const previous = valueAt(points || {}, shiftPeriod(period, -1), how) * (isRate ? 1 : k);
  return { period, value, previous, released: doc.releases?.[period] || doc.released || null, day: doc.day === true };
}

/** Escribe el número con la unidad y los decimales que usa la agenda en esa cita. */
export function inCalendarUnits(value, sample) {
  const unit = sample.unit;
  const digits = (sample.text.split('.')[1] || '').length;
  const scaled = value / (MULT[unit] || 1);
  // El redondeo de la mitad se hace en decimal: 0,25 % es 0,3 %, no 0,2 %.
  const shown = (Math.sign(scaled) * Math.round((Math.abs(scaled) + 1e-9) * 10 ** digits)) / 10 ** digits;
  return parseValue(`${(shown === 0 ? 0 : shown).toFixed(digits)}${unit === 'T' ? 't' : unit}`);
}

/** Fecha civil de Londres (R71-02): en verano su medianoche son las 23:00 UTC del día anterior. */
const londonDay = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Europe/London' });

export function judgeOfficial(series, doc, event, clock) {
  const no = (reason) => ({ ok: false, reason });
  const samples = [event.previous, event.forecast].map(parseValue).filter(Boolean);
  const calP = parseValue(event.previous);
  if (!calP) return no('la agenda no trae previo con que comprobar');
  const r = readingFor(series, doc, event);
  if (!Number.isFinite(r.value)) return no(`el organismo aún no publica ${r.period}`);
  const at = Date.parse(event.event_at);
  const rel = Date.parse(r.released || '');
  if (isPrimary(series)) {
    if (!Number.isFinite(rel)) return no('sin hora de publicación');
    // La ONS da solo el día, a medianoche de Londres: en verano son las 23:00 UTC del día anterior.
    // Los demás sellan el minuto exacto (las 35 lecturas del historial): ni un segundo de margen (R70-02).
    if (r.day ? londonDay(rel) < londonDay(at) : rel < at) return no('la serie todavía no se ha actualizado');
    if (rel > clock) return no('antes de la hora según el reloj');
  }
  // Los decimales salen de la cita: el más fino de previo y previsión.
  const sample = samples.sort((a, b) => (b.text.split('.')[1] || '').length - (a.text.split('.')[1] || '').length)[0];
  const value = inCalendarUnits(r.value, { ...sample, unit: calP.unit || sample.unit });
  const previous = Number.isFinite(r.previous) ? inCalendarUnits(r.previous, { ...sample, unit: calP.unit || sample.unit }) : null;
  const previousExact = exact(previous, calP) === true;
  // El organismo revisa su dato anterior a menudo: con serie, periodo y hora probados basta que el tamaño
  // sea posible. FRED no da la hora de publicación, así que su dato anterior sí tiene que cuadrar.
  const near = calP.unit === '%' ? previous && Math.abs(previous.n - calP.n) <= 0.1 + 1e-9 : same(previous, calP, calP.unit) === true;
  if (!isPrimary(series) && !previousExact && !near) return no('el dato anterior no cuadra con la agenda');
  const ref = Math.max(...samples.map((x) => Math.abs(x.n)));
  if (ref > 0 && Math.abs(value.n) > (calP.unit === '%' ? Math.max(ref * 6, 8) : ref * 20)) return no('tamaño imposible');
  return { ok: true, value: `${value.text}${value.unit}`, previous: previous ? `${previous.text}${previous.unit}` : null, previousExact, period: r.period, published: new Date(!isPrimary(series) ? clock : r.day ? Math.max(at, rel) : rel).toISOString(), released: r.released || null, basis: !isPrimary(series) ? 'observed' : r.day ? 'scheduled' : 'issuer' };
}

/** Citas a las que toca mirar en este ciclo. */
export function officialDue(events, now = Date.now()) {
  return (events || []).filter((e) => {
    const wait = now - Date.parse(e.event_at);
    const list = seriesFor(e);
    if (!list || !(wait >= 0) || wait > OFFICIAL_WINDOW_MS) return false;
    const v = e.actual_evidence;
    const pending = e.actual == null || (!v?.official && !v?.issuer_last && list.some(isPrimary));
    return pending && (wait <= EAGER_MS || Math.floor(now / MIN) % 30 < 5);
  });
}

/**
 * Completa y confirma la agenda. Un organismo caído no afecta a los demás ni al resto del ciclo.
 * Un valor distinto al de la agencia solo lo corrige el organismo, y solo si su dato anterior es
 * idéntico al previo de la agenda; si no lo es, se anota el desacuerdo y no se toca nada.
 */
export async function fillOfficialFigures(events, { now = Date.now(), readers = READERS, clock = null, history = [] } = {}) {
  // En orden de cita, venga como venga la lista: la primera que ya salió cierra el periodo (R71-03).
  const due = [...officialDue(events, now)].sort((a, b) => Date.parse(a.event_at) - Date.parse(b.event_at));
  const report = { checked: due.length, filled: 0, confirmed: 0, corrected: 0, notes: [] };
  if (!due.length) return report;
  const wanted = {};
  for (const e of due) for (const s of seriesFor(e)) if (e.actual == null || isPrimary(s)) (wanted[s.via] ??= []).push(s);
  const docs = {};
  await Promise.all(Object.entries(wanted).map(async ([via, list]) => {
    try { docs[via] = await readers[via](list); } catch (err) { report.notes.push(`${via}: ${String(err?.message || err).slice(0, 80)}`); }
  }));
  const read = clock ?? Date.now();
  const capturedAt = new Date(read).toISOString();
  // La agenda a veces repite la cita con otra fecha: un periodo que ya salió no rellena una segunda casilla.
  const known = [...events, ...history];
  const already = (e, s) => known.find((x) => x !== e && x.id !== e.id && x.actual != null && x.currency === e.currency && x.title === e.title
    && Date.parse(x.event_at) < Date.parse(e.event_at) && expectedPeriod(x, s) === expectedPeriod(e, s));
  for (const e of due) {
    for (const s of seriesFor(e)) {
      if (e.actual != null && !isPrimary(s)) continue;
      const before = e.actual == null && already(e, s);
      if (before) { report.notes.push(`${e.currency} ${e.title}: ${expectedPeriod(e, s)} ya salió el ${before.event_at.slice(0, 10)}`); break; }
      const doc = docs[s.via]?.[s.id];
      if (!doc) continue;
      const v = judgeOfficial(s, doc, e, read);
      if (!v.ok) { report.notes.push(`${e.currency} ${e.title}: ${v.reason}`); continue; }
      // Si el organismo publicó cuando ya había pasado la hora de una cita posterior del mismo periodo, la cifra es de esa.
      const moved = e.actual == null && isPrimary(s) && known.find((x) => x.id !== e.id && x.currency === e.currency && x.title === e.title
        && Date.parse(x.event_at) > Date.parse(e.event_at) && Date.parse(x.event_at) <= Date.parse(v.published) && expectedPeriod(x, s) === expectedPeriod(e, s));
      if (moved) { report.notes.push(`${e.currency} ${e.title}: la cita pasó al ${moved.event_at.slice(0, 16)}`); break; }
      const proof = {
        rule: RELEASE_RULE, value: v.value, proof: isPrimary(s) ? 'documento' : 'serie',
        source: doc.source, source_id: doc.source_id, official: isPrimary(s), origin: isPrimary(s) ? 'primary' : 'secondary',
        url: doc.url, headline: `${doc.title || e.title}, ${v.period}`, headline_forecast: null, headline_previous: v.previous,
        proof_exact: v.previousExact, period: v.period, issuer_released: v.released, published_basis: v.basis,
        published_at: v.published, captured_at: capturedAt,
        event_at: e.event_at, calendar_forecast: e.forecast ?? null, calendar_previous: e.previous ?? null,
      };
      const said = { published_at: v.published, captured_at: capturedAt, url: doc.url, headline: proof.headline, value: v.value };
      if (e.actual == null) {
        e.actual = v.value; e.news_item_id = null; e.actual_evidence = proof; report.filled += 1;
      } else if (exact(parseValue(e.actual), parseValue(v.value)) === true) {
        e.actual_evidence = { ...e.actual_evidence, issuer_last: said }; report.confirmed += 1;
      } else if (v.previousExact) {
        const { corrected: earlier = [], ...replaced } = e.actual_evidence || { value: e.actual };
        e.actual_evidence = { ...proof, issuer_last: said, corrected: [...earlier, { ...replaced, replaced_at: capturedAt }] };
        e.actual = v.value; e.news_item_id = null; report.corrected += 1;
      } else {
        report.notes.push(`${e.currency} ${e.title}: ${doc.source} dice ${v.value} y la agenda tiene ${e.actual}; su dato anterior no es idéntico, no se corrige`);
      }
      break;
    }
  }
  return report;
}
