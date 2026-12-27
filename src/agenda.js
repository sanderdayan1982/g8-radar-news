/**
 * Estado de la agenda (lote 1, 27-dic-2026). Sin una agenda al día que cubra las próximas 48 h,
 * el riesgo «bajo» de una divisa no está comprobado y no se publica como bajo.
 *
 * UP_TO_DATE   leída hace 2 h o menos y cubre las próximas 48 h
 * VALID_COPY   la última lectura falló o es algo antigua; la copia tiene 24 h o menos y cubre 48 h
 * STALE        copia de más de 24 h, o de una semana ya terminada
 * NO_COVERAGE  no hay agenda, la semana siguiente todavía no está publicada, o la lista llegó cortada
 */
import { capturedEarly } from './releaseMatch.js';
import { disprovenEvidence } from './disprovenHeadlines.js';
import { CB_SOURCE, officialScheduleThrough } from './cbMeetings.js';

export const AGENDA_HORIZON_H = 48;
export const AGENDA_FRESH_H = 2;
export const AGENDA_COPY_MAX_H = 24;
const H = 3_600_000;

/**
 * Citas que estaban en la lectura anterior, aún no han pasado y ya no están ni con otra hora.
 * No se borran: siguen avisando con `unverified` hasta que reaparecen, cambian de hora o caducan
 * (24 h después de su hora). Si falta una parte grande de lo que quedaba, la lista llegó cortada.
 */
export const MASSIVE_LOSS_SHARE = 0.25;
export function keepUnexplained(events, previous, nowMs = Date.now()) {
  const ids = new Set(events.map((e) => e.id));
  const prev = (previous || []).filter((e) => e?.source !== CB_SOURCE);
  const prevIds = new Set(prev.map((e) => e.id));
  const added = events.filter((e) => !prevIds.has(e.id));
  const due = prev.filter((e) => Date.parse(e.event_at) > (e.unverified ? nowMs - 24 * H : nowMs));
  const missing = [];
  for (const e of due) {
    if (ids.has(e.id)) continue;
    const moved = added.findIndex((x) => x.currency === e.currency && x.title === e.title);
    if (moved >= 0) { added.splice(moved, 1); continue; }
    missing.push({ ...e, unverified: true });
  }
  const future = due.filter((e) => Date.parse(e.event_at) > nowMs).length;
  const lost = missing.filter((e) => Date.parse(e.event_at) > nowMs).length;
  return {
    events: [...events, ...missing].sort((a, b) => Date.parse(a.event_at) - Date.parse(b.event_at)),
    missing,
    massive: lost >= 3 && lost / future >= MASSIVE_LOSS_SHARE,
  };
}

/**
 * La agenda semanal llega hasta el viernes o el sábado (así acaban las ocho semanas del historial,
 * festivos incluidos). Una lista que acaba antes está cortada y solo cubre hasta su última fila. Entre
 * el cierre del viernes y las 21:00 UTC del domingo no hay publicaciones del G8, así que una semana
 * completa cubre hasta el domingo a las 21:00 UTC.
 */
export function agendaCoveredUntil(events) {
  const last = Math.max(...(events || []).filter((e) => e?.source !== CB_SOURCE).map((e) => Date.parse(e.event_at)).filter(Number.isFinite));
  if (!Number.isFinite(last)) return null;
  const d = new Date(last);
  if (d.getUTCDay() > 0 && d.getUTCDay() < 5) return last;
  const sunday = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + ((7 - d.getUTCDay()) % 7), 21);
  return sunday > last ? sunday : sunday + 7 * 24 * H;
}

const IMPORTANT = new Set(['High', 'Medium']);

function coveredUntilIsCut(events) {
  const until = agendaCoveredUntil(events);
  return until != null && new Date(until).getUTCDay() !== 0;
}

export function agendaStatus({ events = [], missing = [], massive = false, fetchedAt = null, failed = false, nowMs = Date.now() } = {}) {
  const coveredUntil = agendaCoveredUntil(events);
  const age = nowMs - Date.parse(fetchedAt || '');
  const count = events.filter((e) => e?.source !== CB_SOURCE).length;
  let state;
  if (!count || coveredUntil == null) state = 'NO_COVERAGE';
  else if (coveredUntil <= nowMs || !(age <= AGENDA_COPY_MAX_H * H)) state = 'STALE';
  else if (massive || coveredUntil < nowMs + AGENDA_HORIZON_H * H) state = 'NO_COVERAGE';
  else if (failed || age > AGENDA_FRESH_H * H) state = 'VALID_COPY';
  else state = 'UP_TO_DATE';
  return {
    state,
    confirmed: state === 'UP_TO_DATE' || state === 'VALID_COPY',
    events: count,
    partial: massive || coveredUntilIsCut(events),
    // Divisas con una cita próxima desaparecida sin explicación: su riesgo no está confirmado.
    unverified_currencies: [...new Set(missing.filter((e) => IMPORTANT.has(e.impact) && Date.parse(e.event_at) <= nowMs + AGENDA_HORIZON_H * H).map((e) => e.currency))].sort(),
    fetched_at: fetchedAt,
    covered_until: coveredUntil == null ? null : new Date(coveredUntil).toISOString(),
    horizon_h: AGENDA_HORIZON_H,
    cb_schedule_through: officialScheduleThrough(),
  };
}

const FIGURE_TTL_MS = 45 * 24 * H;

/**
 * ¿Son la misma publicación con otra hora? (R71-01) Misma divisa y cita, a un día como mucho, misma cifra, y además
 * el mismo previo o una prueba posterior a la segunda hora. Dos decisiones seguidas traen previos distintos: no se juntan.
 */
function sameRelease(a, b) {
  if (a.currency !== b.currency || a.title !== b.title || Math.abs(Date.parse(a.event_at) - Date.parse(b.event_at)) > 24 * H) return false;
  if (![b.actual, ...(b.evidence.corrected || []).map((c) => c.value)].includes(a.actual)) return false;
  return (a.previous != null && a.previous === b.previous) || Date.parse(a.evidence.published_at) >= Math.max(Date.parse(a.event_at), Date.parse(b.event_at));
}

/** Una sola fila: la última hora anunciada que no pasa de la publicación, con la primera prueba; la otra queda en `rescheduled_from`. */
function joinRelease(old, row) {
  const proof = old.actual === row.actual && Date.parse(old.evidence.published_at) < Date.parse(row.evidence.published_at) ? old : row;
  const [early, late] = Date.parse(old.event_at) <= Date.parse(row.event_at) ? [old, row] : [row, old];
  const keep = Date.parse(late.event_at) <= Date.parse(proof.evidence.published_at) ? late : early;
  const times = new Map([...(old.rescheduled_from || []), old, row].map((x) => [x.id, { id: x.id, event_at: x.event_at }]));
  times.delete(keep.id);
  const { rescheduled_from: _, ...base } = keep;
  return { ...base, actual: proof.actual, evidence: proof.evidence, rescheduled_from: [...times.values()].sort((x, y) => Date.parse(x.event_at) - Date.parse(y.event_at)) };
}

/** Registro de cifras: guarda cada una con su prueba aunque el titular caduque. */
export function updateLedger(previous, events, now = new Date().toISOString()) {
  // Una prueba retirada (R70-03) no se borra: pasa a `withdrawn` entera, con el motivo y el documento del organismo.
  const withdrawn = new Map((previous?.withdrawn || []).filter((f) => Date.parse(now) - Date.parse(f.event_at) <= FIGURE_TTL_MS).map((f) => [f.id, f]));
  const rows = new Map((previous?.figures || []).filter((f) => Date.parse(now) - Date.parse(f.event_at) <= FIGURE_TTL_MS).map((f) => [f.id, f]));
  for (const e of events || []) {
    if (e?.actual == null || !e.actual_evidence || Date.parse(e.event_at) > Date.parse(now) || capturedEarly(e.actual_evidence, e.event_at)) continue;
    const row = { id: e.id, currency: e.currency, title: e.title, event_at: e.event_at, actual: e.actual, forecast: e.forecast ?? null, previous: e.previous ?? null, evidence: e.actual_evidence };
    const old = rows.get(e.id);
    if (old?.rescheduled_from) row.rescheduled_from = old.rescheduled_from;
    const twin = [...rows.values()].find((f) => f.id !== e.id && sameRelease(f, row));
    if (twin) { rows.delete(twin.id); rows.delete(e.id); }
    const kept = twin ? joinRelease(twin, row) : row;
    rows.set(kept.id, kept);
  }
  for (const [id, f] of rows) {
    const why = disprovenEvidence(f.evidence);
    if (!why) continue;
    rows.delete(id);
    withdrawn.set(id, { ...f, withdrawn_at: now, reason: why.reason, issuer_first_value: why.issuer_first_value ?? null, issuer_url: why.url });
  }
  const figures = [...rows.values()].sort((a, b) => Date.parse(b.event_at) - Date.parse(a.event_at) || a.id.localeCompare(b.id));
  return { schema: 'radar-figures-ledger/v1', keep_days: 45, figures, ...(withdrawn.size ? { withdrawn: [...withdrawn.values()] } : {}) };
}

/** El registro, con la forma de eventos de agenda, para que carryActuals recupere las cifras probadas. */
export function ledgerAsEvents(ledger) {
  return (ledger?.figures || []).map((f) => ({ id: f.id, currency: f.currency, title: f.title, event_at: f.event_at, actual: f.actual, actual_evidence: f.evidence }));
}
