/**
 * Lectores de las fuentes del lote 2 que no son un RSS corriente (27-dic-2026).
 * Cada uno devuelve titulares { title, url, body, published_at } sacados del propio organismo.
 */
import { decodeEntities, parseNaiveInTimeZone, parseRss } from './enrich.js';
import { parseBfs, parseCensus } from './officialFigures.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthName = (period) => `${MONTHS[Number(period.slice(5, 7)) - 1]} ${period.slice(0, 4)}`;
const signed = (v, d = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}`;
const iso = (s) => { const t = Date.parse(s || ''); return Number.isFinite(t) ? new Date(t).toISOString() : null; };

/** Listas con fecha y enlace: notas del BEA y comunicados del Tesoro de EE. UU. */
export function parseDatedLinks(html, base) {
  const out = [];
  const block = /<tr class="release-row">[\s\S]*?<\/tr>|<time datetime=[\s\S]*?<\/h3>/g;
  for (const row of String(html).match(block) || []) {
    const a = /<a href="?([^"\s>]+)"?[^>]*>([\s\S]*?)<\/a>/.exec(row);
    const at = iso(/datetime="?([^"\s>]+)/.exec(row)?.[1]);
    const title = decodeEntities(a?.[2]);
    if (!a || !at || !title) continue;
    out.push({ title, url: new URL(a[1], base).href, body: '', published_at: at });
  }
  return out;
}

/** Oficina de estadística suiza: la nota está en alemán; el titular se compone en inglés con su cifra. */
export function parseSwissPrices(html) {
  return parseBfs(html).items.filter((x) => Number.isFinite(x.value)).map((x) => ({
    title: `Swiss ${x.cpi ? 'CPI' : 'producer and import prices'}, ${monthName(x.period)}: ${signed(x.value)}% m/m${x.yoy == null ? '' : `, ${signed(x.yoy)}% y/y`}`,
    url: x.url, body: '', published_at: x.published_at,
  }));
}

/** Depósitos a la vista del SNB. Es un dato semanal: por sí solo no prueba una intervención. */
export function parseSnbDeposits(csv) {
  const rows = {};
  for (const m of String(csv).matchAll(/"(\d{4}-\d{2}-\d{2})";"(GI|UEB|TG)";"(\d+)"/g)) (rows[m[1]] ??= {})[m[2]] = Number(m[3]);
  const days = Object.keys(rows).filter((d) => rows[d].TG).sort();
  const last = days.at(-1); const prev = days.at(-2);
  const at = /"PublishingDate";"(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})"/.exec(csv);
  if (!last || !prev || !at) return [];
  const bn = (v) => v / 1000;
  const [, month, day] = last.split('-');
  const weekly = Date.parse(last) - Date.parse(prev) === 7 * 86_400_000;
  const published = parseNaiveInTimeZone(`${at[1]}T${at[2]}`, 'Europe/Zurich');
  if (!Number.isFinite(published)) return [];
  return [{
    title: `SNB sight deposits, week ending ${Number(day)} ${MONTHS[Number(month) - 1]} ${last.slice(0, 4)}: CHF ${bn(rows[last].TG).toFixed(1)}bn (${signed(bn(rows[last].TG - rows[prev].TG))}bn ${weekly ? 'on the week' : `since ${prev}`})`,
    url: `https://data.snb.ch/en/topics/snb/cube/snbgwdchfsgw?week=${last}`,
    body: `Domestic banks CHF ${bn(rows[last].GI).toFixed(1)}bn, other CHF ${bn(rows[last].UEB).toFixed(1)}bn. Weekly data: not evidence of intervention on its own.`,
    published_at: new Date(published).toISOString(),
  }];
}

/** Canal completo del SNB. Los avisos de su portal de datos y de la web-TV no llevan contenido propio. */
export function parseSnbAll(xml) {
  const out = [];
  for (const r of parseRss(xml)) {
    const m = /^(\d{4}-\d{2}-\d{2}) - (Data portal|Web-TV|[A-Z][\w -]*?)\s+- ([\s\S]+)$/.exec(r.title);
    if (m && /^(?:Data portal|Web-TV)$/.test(m[2])) continue;
    out.push(m ? { ...r, title: `${m[1]} - ${m[3].trim()}` } : r);
  }
  return out;
}

/** Qué mide el porcentaje cuando el nombre del informe no lo dice. */
const CENSUS_MEASURE = { business_sales: 'inventories', wholesale: 'inventories', durable_goods: 'new orders', mfg_orders: 'new orders', housing_starts: 'housing starts' };

/** Sala de indicadores del Census: un titular por indicador, con su mes y su variación. */
export function parseCensusNews(xml) {
  const out = [];
  for (const [id, r] of Object.entries(parseCensus(xml))) {
    const [period, value] = Object.entries(r.by.change).find(([k]) => /^\d{4}-\d{2}$/.test(k)) || [];
    // Formación de empresas no es un dato macro. En comercio exterior la variación es la del déficit: se omite.
    if (!period || !Number.isFinite(value) || !r.released || /formation|vacancies/i.test(r.title)) continue;
    const rate = r.by.annual_rate[period];
    const what = CENSUS_MEASURE[id] ? `${CENSUS_MEASURE[id]} ` : '';
    const figure = /trade/.test(id) ? '' : `: ${what}${signed(value)}% m/m${rate ? `, annual rate ${rate.toLocaleString('en-US')}` : ''}`;
    out.push({ title: `US ${r.title.replace(/^U\.S\. /, '')}, ${monthName(period)}${figure}`, url: r.url, body: '', published_at: r.released });
  }
  return out;
}

export const FEED_READERS = {
  dated_links: (text, source) => parseDatedLinks(text, source.url),
  swiss_prices: parseSwissPrices,
  snb_deposits: parseSnbDeposits,
  snb_all: parseSnbAll,
  census: parseCensusNews,
};
