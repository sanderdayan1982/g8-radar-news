/**
 * Decisiones de tipos de los ocho bancos centrales, de sus calendarios oficiales.
 * Sirven para que un fin de semana la agenda no pierda una decisión que ya está anunciada.
 * Fecha = día del anuncio, hora local del banco. Si la agenda semanal ya trae la decisión, manda ella.
 *
 * Contrastado el 27-dic-2026 con las webs de Fed, BCE, BoE, BoJ y SNB. RBA, BoC y RBNZ no admiten
 * lectura por programa: sus fechas son las verificadas a mano el 16-oct-2026 para el Macro Pipeline (RBA, al publicarse).
 * Fed: calendario revisado el 12-nov-2026; la reunión del 26-27 de octubre de 2027 no anuncia tipos.
 */
import { createHash } from 'node:crypto';
import { parseNaiveInTimeZone } from './enrich.js';
import { releaseIdentity } from './releaseMatch.js';

export const CB_SOURCE = 'official-cb-schedule';

export const CB_SCHEDULE = Object.freeze({
  USD: { title: 'Federal Funds Rate', time: '14:00', tz: 'America/New_York', url: 'https://www.federalreserve.gov/newsevents/pressreleases/monetary20261112a.htm',
    dates: ['2027-01-27', '2027-03-17', '2027-04-28', '2027-06-09', '2027-07-28', '2027-09-15', '2027-11-17', '2028-01-26'] },
  EUR: { title: 'Main Refinancing Rate', time: '14:15', tz: 'Europe/Berlin', url: 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html',
    dates: ['2027-02-04', '2027-03-18', '2027-04-29', '2027-06-10', '2027-07-22', '2027-09-09', '2027-10-28', '2027-12-16'] },
  GBP: { title: 'Official Bank Rate', time: '12:00', tz: 'Europe/London', url: 'https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates',
    dates: ['2027-02-04', '2027-03-18', '2027-04-29', '2027-06-17', '2027-07-29', '2027-09-16', '2027-11-04', '2027-12-16'] },
  JPY: { title: 'BOJ Policy Rate', time: '12:00', tz: 'Asia/Tokyo', tentative: true, url: 'https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm',
    dates: ['2027-01-22', '2027-03-18', '2027-04-28', '2027-06-11', '2027-07-22', '2027-09-22', '2027-10-29', '2027-12-17'] },
  CHF: { title: 'SNB Policy Rate', time: '09:30', tz: 'Europe/Zurich', url: 'https://www.snb.ch/en/services-events/digital-services/event-schedule',
    dates: ['2027-03-18', '2027-06-24', '2027-09-23', '2027-12-16'] },
  CAD: { title: 'Overnight Rate', time: '09:45', tz: 'America/Toronto', url: 'https://www.bankofcanada.ca/2026/07/bank-canada-publishes-2027-schedule-policy-interest-rate-announcements-other-major-publications/',
    dates: ['2027-01-27', '2027-03-03', '2027-04-28', '2027-06-02', '2027-07-21', '2027-09-08', '2027-10-27', '2027-12-08'] },
  AUD: { title: 'Cash Rate', time: '14:30', tz: 'Australia/Sydney', url: 'https://www.rba.gov.au/schedules-events/board-meeting-schedules.html',
    dates: ['2027-02-09', '2027-03-23', '2027-05-04', '2027-06-22', '2027-08-10', '2027-09-28', '2027-11-02', '2027-12-14'] },
  NZD: { title: 'Official Cash Rate', time: '14:00', tz: 'Pacific/Auckland', url: 'https://www.rbnz.govt.nz/news-and-events/how-we-release-information/ocr-decision-dates-and-financial-stability-report-dates-to-feb-2028',
    dates: ['2027-02-10', '2027-03-17', '2027-05-05', '2027-06-16', '2027-08-04', '2027-09-15', '2027-10-27', '2027-12-08', '2028-02-09'] },
});

const DAY = 86_400_000;

/** Decisiones oficiales entre ayer y los próximos ocho días. */
export function officialMeetings(nowMs = Date.now()) {
  const out = [];
  for (const [currency, bank] of Object.entries(CB_SCHEDULE)) {
    for (const date of bank.dates) {
      const ms = parseNaiveInTimeZone(`${date}T${bank.time}:00`, bank.tz);
      if (ms < nowMs - DAY || ms > nowMs + 8 * DAY) continue;
      const event_at = new Date(ms).toISOString();
      out.push({
        id: createHash('sha1').update(`${CB_SOURCE}|${currency}|${date}`).digest('hex').slice(0, 16),
        title: bank.title, currency, event_at, impact: 'High',
        forecast: null, previous: null, actual: null, news_item_id: null, prealerted: 0,
        source: CB_SOURCE, source_url: bank.url, time_tentative: bank.tentative === true,
      });
    }
  }
  return out;
}

/** Añade las decisiones oficiales que la agenda semanal todavía no trae. */
export function withOfficialMeetings(events, nowMs = Date.now()) {
  const weekly = (events || []).filter((e) => e?.source !== CB_SOURCE);
  const extra = officialMeetings(nowMs).filter((m) => !weekly.some((e) => e.currency === m.currency
    && Math.abs(Date.parse(e.event_at) - Date.parse(m.event_at)) <= 1.5 * DAY
    && releaseIdentity(e.title, e.currency).indicator === 'policy_rate'));
  return [...weekly, ...extra].sort((a, b) => Date.parse(a.event_at) - Date.parse(b.event_at));
}

/** Último día cubierto por los ocho calendarios a la vez. */
export function officialScheduleThrough() {
  return Object.values(CB_SCHEDULE).map((b) => b.dates[b.dates.length - 1]).sort()[0];
}
