/**
 * RM-1 · ¿Este titular trae el resultado de un dato que está a punto de salir?
 *
 * Es otra pregunta que la de releaseMatch.js. Allí se decide si una cifra merece entrar en la agenda y
 * hace falta prueba. Aquí basta con que el texto parezca el resultado de ese dato: si lo parece, el
 * titular espera a la hora oficial. No hace falta que traiga previsión ni que la previsión coincida.
 * Una previsión («expected 190K, prior 181K») y la noticia de otro dato salen con normalidad.
 */
import { indicatorPattern, placesOf, releaseIdentity } from './releaseMatch.js';

/** Los minutos antes de la hora oficial en los que un titular con la cifra se da por adelantado. */
export const EARLY_FIGURE_MS = 15 * 60_000;

/** Formas corrientes de nombrar el dato que no bastan para rellenar la agenda, pero sí para esperar. */
const LOOSE = {
  policy_rate: /\b(?:fed(?:eral)? funds|target range|bank rate|deposit (?:facility )?rate|(?:interest|policy|key) rate decision)\b/,
  nfp: /\bpayrolls?\b|\bjobs (?:report|growth|added|gains?)\b|\b(?:adds?|added|loses?|lost|sheds?)\b.{0,20}\bjobs\b/,
  adp: /\bprivate (?:payrolls?|sector jobs|employers)\b/,
  employment: /\bemployment\b|\bjobs\b/,
  unemployment: /\b(?:unemployment|jobless(?! claims))\b/,
  claims: /\bjobless claims\b/,
  cpi: /\b(?:inflation|consumer prices?|hicp)\b/, hicp: /\b(?:inflation|consumer prices?|cpi)\b/,
  pce: /\bpce\b/, ppi: /\b(?:producer|factory|wholesale) (?:prices?|inflation)\b/,
  gdp: /\b(?:economy|economic growth)\b/, retail: /\bretail\b/,
  trade: /\btrade (?:deficit|surplus|gap)\b/, goods_trade: /\btrade (?:deficit|surplus|gap)\b/,
};
const BANK = { us: /\b(?:fed|fomc|federal reserve)\b/, ez: /\b(?:ecb|european central bank)\b/, gb: /\b(?:boe|bank of england)\b/, jp: /\b(?:boj|bank of japan)\b/,
  ch: /\b(?:snb|swiss national bank)\b/, ca: /\b(?:boc|bank of canada)\b/, au: /\b(?:rba|reserve bank of australia)\b/, nz: /\b(?:rbnz|reserve bank of new zealand)\b/ };
const DECISION = /\b(?:decid(?:es|ed)|vote[sd]?|agree[sd]) (?:\S+ )?to (?:raise|hike|lift|increase|cut|lower|reduce|hold|keep|leave|maintain)\b|\bstands? pat\b|\b\d+[- ]?(?:bps?|basis[- ]points?)(?: rate)? (?:cut|hike|rise|increase|reduction)\b|\b(?:raise[sd]|hike[sd]|lift(?:s|ed)|increase[sd]|cuts?|lower(?:s|ed)|reduce[sd]|holds?|held|keeps?|kept|leaves?|left|maintain(?:s|ed)|unchanged|steady|slash(?:es|ed)|trim(?:s|med)|deliver(?:s|ed)|pause[sd]|makes? no change)\b.*\b(?:rates?|ocr|bps?|basis points?)\b|\b(?:rates?|ocr)\b.*\b(?:unchanged|on hold|steady|raised|cut|hiked|lowered|to \d)/;
const EXPECTATION = /\b(?:expect\w*|forecasts?|seen|poll|likely|could|may|might|would|should|will|preview|odds|bets?|if|when|why|how|what|to (?:hold|cut|raise|hike|keep|leave|lower|maintain))\b|\?/;

/** Resultado contado con palabras, sin cifra. */
const OUTCOME = /\b(?:beats?|misses|missed|tops|topped|unexpectedly|surprisingly|comes? in|came in|(?:more|less|higher|lower|stronger|weaker|hotter|cooler|softer|firmer|faster|slower|better|worse|above|below)(?: than)? (?:(?:the )?(?:expected|forecasts?|estimates?|estimated|expectations|consensus|anticipated)))\b/;

/** Lo que viene detrás de «antes de…» nombra el dato que se espera, no lo cuenta. */
const AWAITED = /\b(?:ahead of|before|awaits?|awaiting|until|eyes|eyeing|braces? for|looks? to|due|countdown to)\b.*$/;

const EXPECT_WORD = '(?:expected|expectations?|exp|forecasts?|f\\/c|fcst|est|estimated?|estimates?|consensus|cons|seen|poll|survey|median|prior|previous|prev|last|flash|prelim|revised from)';
const FIGURE = /[-+−–]?\$?£?€?¥?\d+(?:,\d{3})*(?:\.\d+)?/g;

/** ¿Queda alguna cifra que no sea previsión, dato previo, fecha, hora o plazo? */
export function hasOwnFigure(text) {
  const t = String(text || '').toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm|gmt|utc|et|est|cet|bst|jst)?\b|\b\d{1,2}\s*(?:am|pm)\b|\b\d{4}\s*(?:gmt|utc)\b/g, ' ')
    .replace(/\b(?:19|20)\d{2}\b(?!\s*[%kmbt]\b|\.\d)/g, ' ')
    .replace(/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?\b(?!\s*%|\.\d|\s*[kmbt]\b)|\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/g, ' ')
    .replace(/\bq[1-4]\b|\b[1-4]q\b|\b\d+(?:st|nd|rd|th)\b|\bs ?& ?p ?500\b|\bg ?(?:7|8|10|20)\b/g, ' ')
    .replace(/\b\d+[- ]?(?:seconds?|minutes?|mins?|hours?|hrs?|days?|weeks?|w|wk|months?|years?|yr|y)\b(?!\/)/g, ' ')
    .replace(/\b\d+ (?:things|charts?|reasons|takeaways|questions|economists|analysts|key)\b/g, ' ');
  for (const m of t.matchAll(FIGURE)) {
    const before = t.slice(0, m.index); const after = t.slice(m.index + m[0].length);
    if (new RegExp(`\\b${EXPECT_WORD}\\.?(?:\\s+(?:at|of|to be|is|was|for|a|an|around|near|about|month|week|reading|figure))*\\s*[:=(]?\\s*$`).test(before)) continue;
    // «190K expected» es la previsión; en «181K expected 190K» la palabra va con la cifra siguiente.
    if (new RegExp(`^\\s*(?:%|[kmbt]\\b|bln\\b|mln\\b|billion\\b|million\\b)?\\s*(?:[mqy]\\/[mqy]\\s*)?\\(?${EXPECT_WORD}\\b(?!\\.?\\s*(?:at|of|:|=)?\\s*[-+−–]?\\$?\\d)`).test(after)) continue;
    return true;
  }
  return false;
}

function names(text, event, id) {
  const t = text.toLowerCase();
  const places = placesOf(text);
  if (places.length && !places.includes(id.place)) return false;
  if (id.indicator === 'policy_rate' && BANK[id.place]?.test(t) && DECISION.test(t)) return !EXPECTATION.test(t.replace(/\b(?:decid(?:es|ed)|vote[sd]?|agree[sd]) (?:\S+ )?to \w+/g, ' ').replace(/,? (?:as|in line with) (?:widely )?(?:expected|expectations|forecasts?)|\b(?:vs|versus)\b.*$|\([^)]*\)/g, ' '));
  // Sin país ni previsión propia, «inflation» o «jobs» a secas no señalan a nadie.
  if (LOOSE[id.indicator]?.test(t) && places.length) return true;
  if (id.indicator?.startsWith('~')) return id.indicator.slice(1).split('_').every((w) => t.includes(w));
  return indicatorPattern(id.indicator)?.test(releaseText(text)) || releaseIdentity(text).indicator === id.indicator;
}
const releaseText = (s) => s.toLowerCase().replace(/\bnon[- ]?farm\b/g, 'nonfarm').replace(/\s+/g, ' ');

/** `event` es un dato cuya hora oficial no ha llegado. */
export function looksLikeResult(item, event) {
  const id = releaseIdentity(event.title, event.currency);
  if (!id.indicator || !id.place) return false;
  // Sin previsión ni previo (la agenda de respaldo de los bancos centrales) basta con que sea una serie
  // conocida. Los discursos y las ruedas de prensa no lo son, y sus titulares salen con normalidad.
  if (event.forecast == null && event.previous == null && id.indicator.startsWith('~')) return false;
  const title = String(item.title || ''); const body = String(item.body || '');
  const parts = [title, ...body.split(/\n+|(?<=[.!?;])\s+/)];
  if (body && names(title, event, id)) parts.push(...parts.slice(1).map((p) => `${title.replace(FIGURE, ' ')} ${p}`));
  return parts.some((raw) => {
    const cut = raw.toLowerCase().replace(AWAITED, ' ');
    // Mantiene las mayúsculas: los países cortos se leen igual en minúsculas.
    if (!cut.trim() || !names(cut, event, id)) return false;
    if (id.indicator === 'policy_rate' && DECISION.test(cut)) return true;
    return hasOwnFigure(cut) || OUTCOME.test(cut);
  });
}
