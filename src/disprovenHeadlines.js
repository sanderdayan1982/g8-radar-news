/**
 * Titulares que dieron una cifra que el propio organismo desmiente. No rellenan nada, ni al
 * regenerar el registro. Cada uno lleva el documento que lo prueba.
 */
export const DISPROVEN = Object.freeze([
  {
    headline: 'Us gdp 2nd estimate for the 3rd quarter 3.5 vs 3.5 estimate',
    date: '2026-11-25',
    reason: 'El BEA publicó +4,3 %; el enlace del titular repetía la previsión',
    url: 'https://www.bea.gov/news/2026/gdp-second-estimate-and-corporate-profits-3rd-quarter-2026',
  },
  {
    headline: 'US GDP PRICE INDEX ACTUAL 2.3% (FORECAST 2.3%, PREVIOUS 2.3%) $MACRO',
    date: '2026-11-25',
    reason: 'Con el PIB nominal (+6,2 %) y el real (+4,3 %) del BEA, el índice queda entre 1,7 % y 1,9 %',
    url: 'https://www.bea.gov/news/2026/gdp-second-estimate-and-corporate-profits-3rd-quarter-2026',
  },
]);

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9.%-]+/g, ' ').trim();
const KEYS = new Set(DISPROVEN.map((x) => `${x.date}|${norm(x.headline)}`));

export function isDisproven(item) {
  return KEYS.has(`${String(item?.published_at || '').slice(0, 10)}|${norm(item?.title)}`);
}
