/**
 * Estado de la agenda (lote 1, 27-dic-2026). Sin una agenda al día que cubra las próximas 48 h,
 * el riesgo «bajo» de una divisa no está comprobado y no se publica como bajo.
 *
 * UP_TO_DATE   leída hace 2 h o menos y cubre las próximas 48 h
 * VALID_COPY   la última lectura falló o es algo antigua; la copia tiene 24 h o menos y cubre 48 h
 * STALE        copia de más de 24 h, o de una semana ya terminada
 * NO_COVERAGE  no hay agenda, o la semana siguiente todavía no está publicada
 */
import { CB_SOURCE, officialScheduleThrough } from './cbMeetings.js';

export const AGENDA_HORIZON_H = 48;
export const AGENDA_FRESH_H = 2;
export const AGENDA_COPY_MAX_H = 24;
const H = 3_600_000;

/**
 * La agenda semanal llega hasta el sábado. Entre el cierre del viernes y las 21:00 UTC del domingo
 * no hay publicaciones del G8, así que cubre hasta el domingo a las 21:00 UTC.
 */
export function agendaCoveredUntil(events) {
  const last = Math.max(...(events || []).filter((e) => e?.source !== CB_SOURCE).map((e) => Date.parse(e.event_at)).filter(Number.isFinite));
  if (!Number.isFinite(last)) return null;
  const d = new Date(last);
  const sunday = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + ((7 - d.getUTCDay()) % 7), 21);
  return sunday > last ? sunday : sunday + 7 * 24 * H;
}

export function agendaStatus({ events = [], fetchedAt = null, failed = false, nowMs = Date.now() } = {}) {
  const coveredUntil = agendaCoveredUntil(events);
  const age = nowMs - Date.parse(fetchedAt || '');
  const count = events.filter((e) => e?.source !== CB_SOURCE).length;
  let state;
  if (!count || coveredUntil == null) state = 'NO_COVERAGE';
  else if (coveredUntil <= nowMs || !(age <= AGENDA_COPY_MAX_H * H)) state = 'STALE';
  else if (coveredUntil < nowMs + AGENDA_HORIZON_H * H) state = 'NO_COVERAGE';
  else if (failed || age > AGENDA_FRESH_H * H) state = 'VALID_COPY';
  else state = 'UP_TO_DATE';
  return {
    state,
    confirmed: state === 'UP_TO_DATE' || state === 'VALID_COPY',
    events: count,
    fetched_at: fetchedAt,
    covered_until: coveredUntil == null ? null : new Date(coveredUntil).toISOString(),
    horizon_h: AGENDA_HORIZON_H,
    cb_schedule_through: officialScheduleThrough(),
  };
}

const FIGURE_TTL_MS = 45 * 24 * H;

/** Registro de cifras: guarda cada una con su prueba aunque el titular caduque. */
export function updateLedger(previous, events, now = new Date().toISOString()) {
  const rows = new Map((previous?.figures || []).filter((f) => Date.parse(now) - Date.parse(f.event_at) <= FIGURE_TTL_MS).map((f) => [f.id, f]));
  for (const e of events || []) {
    if (e?.actual == null || !e.actual_evidence) continue;
    rows.set(e.id, { id: e.id, currency: e.currency, title: e.title, event_at: e.event_at, actual: e.actual, forecast: e.forecast ?? null, previous: e.previous ?? null, evidence: e.actual_evidence });
  }
  const figures = [...rows.values()].sort((a, b) => Date.parse(b.event_at) - Date.parse(a.event_at) || a.id.localeCompare(b.id));
  return { schema: 'radar-figures-ledger/v1', keep_days: 45, figures };
}

/** El registro, con la forma de eventos de agenda, para que carryActuals recupere las cifras probadas. */
export function ledgerAsEvents(ledger) {
  return (ledger?.figures || []).map((f) => ({ id: f.id, currency: f.currency, title: f.title, event_at: f.event_at, actual: f.actual, actual_evidence: f.evidence }));
}
