// Filtro determinista de ruido (acta T20DIC-NOISE, 20-dic-2026).
//
// Problema: las consultas de Google News por palabra clave («Swiss franc», «Schlegel», «Bullock»…)
// y algunos canales de agencia traen páginas que no son noticias: conversores de cripto
// («1 TONY to CHF … Live Exchange Rate - Bleap», «Convert 500 CHF to BTC - Bybit»), artículos de
// «prop trading» y homónimos (moda, deporte). Entraban etiquetados con la divisa y contaban en
// coverage.<CCY>.count_72h, que lee IRIS.
//
// Regla: (1) patrones globales de página no-noticia, válidos para cualquier fuente que no sea oficial;
// (2) guardia temática por fuente: una fuente con `topicGuard` solo publica titulares que
// contengan al menos un término macro/BC de su divisa; (3) desde el lote 2 (27-dic-2026), una fuente con
// `titleGuard`, sea oficial o no, solo publica lo que interesa a esta mesa: un organismo de estadística
// también cuenta defunciones, y un gobierno, autopistas. Sin `titleGuard`, las oficiales no se filtran.
// No cambia puntuación, fichas ni umbrales: solo decide qué titulares son noticia.

import { SOURCES } from './config.js';

export const NOISE_FILTER_VERSION = 'noise-2.0 (2026-12-27)';

// Páginas de cotización/conversión (no son noticias).
// Incluye consultas tipo «USD to CHF Currency Converter» y fichas «(CHF - USD) Exchange Rate».
const CONVERTER_PAGE = /\blive exchange rate\b|^\s*convert\s+[\d.,]+\s+\S+|\bcurrency converter\b|\bconvert(?:er)?\s+\d[\d.,]*\s+[A-Za-z]{3}\s+to\s+[A-Za-z]{3}\b|\([A-Z]{3}\s*[-–/]\s*[A-Z]{3}\)\s+exchange rate\b/i;
// Publicador final del titular de Google News («… - Bleap»).
const CRYPTO_PUBLISHER = /\s-\s*(bleap|bybit|binance|coinbase|coingecko|coinmarketcap|kraken|mexc|okx|kucoin|gate\.io|bitget|crypto\.com|htx|bingx|changelly|currency\.com)\s*$/i;
// Contenido de «prop trading» / retos de cuentas fondeadas.
// «SNB Capital» es un banco saudí, no el banco central suizo.
const OTHER_SNB = /\bsnb capital\b|\bsaudi national bank\b/i;
const PROP_TRADING = /\bprop(?:\s|-)?(?:firm|trading)\b|\bfunded account\b/i;

export const GLOBAL_NOISE_PATTERNS = Object.freeze([
  { id: 'converter_page', regex: CONVERTER_PAGE },
  { id: 'crypto_publisher', regex: CRYPTO_PUBLISHER },
  { id: 'prop_trading', regex: PROP_TRADING },
  { id: 'other_snb', regex: OTHER_SNB },
]);

const SOURCE_BY_ID = new Map(SOURCES.map((s) => [s.id, s]));

/**
 * Devuelve el id de la regla que descarta el titular, o null si es noticia.
 * @param {object} item  titular (title, source_type, source_id)
 * @param {object} [source] definición de la fuente (config.SOURCES); si falta se busca por source_id
 */
export function noiseReason(item, source) {
  if (!item?.title) return null;
  const src = source || SOURCE_BY_ID.get(item.source_id) || null;
  const type = item.source_type || src?.type;
  const title = String(item.title);
  if (src?.titleGuard && !src.titleGuard.test(type === 'oficial' ? title : `${title} ${item.body || ''}`)) return 'off_topic';
  if (type === 'oficial') return null;
  for (const rule of GLOBAL_NOISE_PATTERNS) {
    if (rule.regex.test(title)) return rule.id;
  }
  if (src?.topicGuard instanceof RegExp && !src.topicGuard.test(`${title} ${item.body || ''}`)) {
    return 'off_topic';
  }
  return null;
}

export function isNoiseItem(item, source) {
  return noiseReason(item, source) !== null;
}

/** Separa titulares en { kept, dropped, reasons } para registrar cuántos se filtraron y por qué. */
export function splitNoise(items = [], source) {
  const kept = [];
  const reasons = {};
  let dropped = 0;
  for (const it of items) {
    const why = noiseReason(it, source);
    if (why) {
      dropped += 1;
      reasons[why] = (reasons[why] || 0) + 1;
    } else {
      kept.push(it);
    }
  }
  return { kept, dropped, reasons };
}
