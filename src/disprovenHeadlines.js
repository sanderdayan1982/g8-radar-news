/**
 * Titulares que dieron una cifra que el propio organismo desmiente, o de otro componente. No rellenan
 * nada, ni al regenerar el registro, ni al recuperar de él una cifra ya guardada. Cada uno lleva el documento que lo prueba.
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
  {
    headline: 'UK AVERAGE EARNINGS (EX-BONUS) ACTUAL 3.5% (FORECAST 3.6%, PREVIOUS 3.7%) $MACRO',
    date: '2026-11-17',
    reason: 'Salario sin primas; la cita sigue el total, que la ONS publicó ese día en 3,6 %',
    issuer_first_value: '3.6%',
    url: 'https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/employmentandemployeetypes/bulletins/averageweeklyearningsingreatbritain/november2026',
  },
  {
    headline: 'UK AVERAGE EARNINGS (EX-BONUS) ACTUAL 3.4% (FORECAST 3.4%, PREVIOUS 3.5%) $MACRO',
    date: '2026-12-15',
    reason: 'Salario sin primas; la cita sigue el total, que la ONS publicó ese día en 3,3 %',
    issuer_first_value: '3.3%',
    url: 'https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/employmentandemployeetypes/bulletins/averageweeklyearningsingreatbritain/december2026',
  },
]);

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9.%-]+/g, ' ').trim();
const KEYS = new Map(DISPROVEN.map((x) => [`${x.date}|${norm(x.headline)}`, x]));

export function isDisproven(item) {
  return KEYS.has(`${String(item?.published_at || '').slice(0, 10)}|${norm(item?.title)}`);
}

/** La cifra guardada que se apoya en uno de esos titulares, con su motivo; null si la prueba vale. */
export function disprovenEvidence(v) {
  return KEYS.get(`${String(v?.published_at || '').slice(0, 10)}|${norm(v?.headline)}`) || null;
}
