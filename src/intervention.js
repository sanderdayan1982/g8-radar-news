/**
 * EA-4 · Intervención cambiaria (lote 1, 27-dic-2026).
 * Solo cuenta un titular que hable de comprar o vender divisa, o de avisar de que se hará.
 *   CONFIRMED  acción cambiaria hecha ahora, afirmada, y con la autoridad como agente
 *   SUSPECTED  el mercado lo sospecha, lo cuentan terceros, o hay «rate check»
 *   VERBAL     la autoridad avisa contra el movimiento de su divisa
 * La parte que habla de intervenir debe nombrar la divisa (o los depósitos a la vista del SNB, por donde
 * pasa su intervención). Balanza comercial, el dato semanal de depósitos, movimientos de bonos y negaciones no son intervención.
 */
const FX = /\b(?:fx|forex|currenc(?:y|ies)|foreign exchange|exchange rates?|yen|jpy|franc|chf|swissie|usd ?\/? ?jpy|(?:usd|eur) ?\/? ?chf|sight deposits?)\b/i;
const AUTHORITY = /\b(?:mof|ministry of finance|finance minister|finance ministry|boj|bank of japan|japan(?:ese)? (?:authorities|officials?|government|top currency|finance|chief cabinet|pm|prime minister)|tokyo|top currency diplomat|currency diplomat|vice finance minister|mimura|katayama|kanda|ueda|snb|swiss national bank|schlegel|tschudin|antoine martin|authorities)\b/i;
/** La negación tiene que recaer sobre la intervención, no sobre otra parte del titular. */
const ACT = '(?:interven\\w*|bought|sold|purchased|buying|selling)';
const NEG_BEFORE = new RegExp(`\\b(?:no|not|never|without|didn'?t|isn'?t|hasn'?t|nothing|zero|rul(?:es?|ed|ing) out|den(?:y|ies|ied)|refrain(?:s|ed)?|stops? short|declin(?:es|ed))\\b(?:\\W+[\\w'’]+){0,5}?\\W+${ACT}\\b`, 'i');
const NEG_AFTER = /\binterven\w*\b(?:\W+[\w'’]+){0,4}?\W+(?:unlikely|unnecessary|inconclusive|ruled out|not needed|denied|did not happen)\b/i;
const DENIED = /\bden(?:y|ies|ied)\b/i;
const NEGATED = /\b(?:no|not|never|without|unlikely|unnecessary|nothing)\b/i;
/** «No dudará en intervenir» y «no descarta intervenir» son advertencias, no negaciones. */
const READY = /\b(?:will not|won'?t|would not|wouldn'?t|do(?:es)? not|doesn'?t|don'?t|not|without)\s+hesitat\w*|\b(?:not|never|cannot|can'?t|won'?t|doesn'?t|don'?t)\s+rul(?:e|es|ed|ing) out\b/i;
const HYPOTHETICAL = /\b(?:could|might|would|if|when|risks? of|threat of|fears?|bets?|odds|poll|expects?|likely|likelihood|potential|what|why|how|explained|history|look back|ahead|watch(?:ing)?|eyes?|looms?)\b|\bmay (?!\d)(?=[a-z])|\?|\bnear\w*\b.{0,20}\bintervention\b|\bintervention\s+(?:zone|level|territory|risks?|watch|threat)\b/i;
/** Falta la confirmación: ni confirma ni niega. */
const UNCONFIRMED = /\bunconfirmed\b|\b(?:no|not|never|yet to|without|awaits?|awaiting|pending|cannot|can'?t|won'?t|hasn'?t|haven'?t|isn'?t|wasn'?t|didn'?t|doesn'?t|declin(?:es|ed) to|refus(?:es|ed) to)\b.{0,30}\bconfirm\w*\b(?!\s+(?:the |its )?(?:amount|size|scale|timing|details?|sum))/i;
/** Lo que se hará, se podría hacer o se ha pactado no es una acción hecha. */
const NOT_YET = /\b(?:to|will|should|must|can) intervene\b|\b(?:plans?|planned|readiness|ready|prepared|willing\w*|consider\w*|discuss\w*|mulls?|warn\w*|threat\w*|stance|policy|rules?|framework|agree\w*|right|scope|room|possib\w*|need|calls? for|talks?|comments?)\b/i;
/** Quién lo hace. Sin la autoridad como agente no hay intervención oficial. */
const COUNTRY = /\b(?:japan|switzerland)\b/i;
const PRIVATE = /\b(?:banks?|megabanks?|lenders?|investors?|funds?|traders?|exporters?|importers?|insurers?|lifers|households?|retail|companies|corporat\w*|firms?|brokers?|speculators?|leveraged)\b/i;
const HEARSAY = /\b(?:analysts?|strategists?|economists?|traders?|sources?|reportedly|reports?|market talk|dealers?|according to)\b/i;
function officialAgent(clause, title) {
  if (PRIVATE.test(clause.replace(new RegExp(AUTHORITY.source, 'gi'), ' '))) return false;
  if (AUTHORITY.test(clause) || COUNTRY.test(clause)) return true;
  return AUTHORITY.test(title) && /\b(?:we|it|they)\b|\bintervention\b.{0,30}\b(?:confirmed|conducted|carried out|total\w*|amounted)\b/i.test(clause);
}
const INTERVENE = /\binterven(?:e|es|ed|ing|tion|tions)\b/i;
const DONE = /\b(?:interven(?:ed|es)\b|(?:confirm(?:s|ed)?|conducts?|conducted|carr(?:y|ies|ied) out|spent|total(?:s|led|ed)?|reveals?|disclos(?:es?|ed)).{0,60}\bintervention|intervention.{0,60}(?:confirmed|conducted|carried out|totall?ed|amounted)|(?:bought|sold|purchased|buys|sells|buying|selling)\s+(?:(?:the|its|swiss|japanese|us|u\.s\.|worth|of|[$¥€]?\d[\d.,]*|bln|billion|trln|trillion|mln|million)\s+)*(?:yen|francs?|chf|jpy|dollars?|foreign currenc(?:y|ies)|foreign exchange|fx|euros?)\b(?![- ](?:bonds?|bills?|notes?|debt|denominated|swaps?|repos?|libor|saron)))/i;
const SUSPECT = /\b(?:suspected|suspicion|possible|apparent|speculation (?:of|over|about)|signs? of|rumou?rs?|rumou?red|believed)\b.{0,60}\binterven|\binterven\w*.{0,40}\b(?:suspected|rumou?red|speculation)\b|\brate checks?\b|\bintervention\b.{0,30}\bsight deposits?\b|\bsight deposits?\b.{0,30}\bintervention\b/i;
const WARN = /\b(?:verbal (?:warning|intervention)|excessive (?:moves?|volatility|fluctuations?|fx|currency)|one-sided|disorderly|speculative (?:moves?|trad)|rapid (?:moves?|fluctuations?)|too rapid|sudden (?:moves?|changes)|(?:bold|decisive|appropriate|necessary|resolute|firm) (?:action|steps?|measures?|response)|(?:prepared|ready|willing(?:ness)?|stands? ready|remain(?:s|ed)? (?:prepared|ready|willing)) to (?:intervene|act|be active)|active in (?:the )?(?:fx|foreign exchange|currency)|high sense of urgency|all options)\b/i;
const NOT_FX = /\b(?:bonds?|jgbs?|yields?|equit(?:y|ies)|stocks?|rents?|energy|power|military|troops|trade (?:deficit|surplus|balance)|current account)\b/i;

/** Datos de una intervención pasada: informan, pero no son de las últimas 24 h. */
const PAST = /\boperations \(|\b(?:quarter|q[1-4]|since \d{4}|in (?:19|20)\d{2}|(?:19|20)\d{2} intervention|(?:in|on) (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b(?!\.? \d{1,2}\b)|(?:this|recent|last|past|previous|prior) (?:\w+ )?(?:days|weeks?|months?|quarters?|years?|spring|summer|autumn|winter|decade|time)|(?:weeks?|months?|years?) ago|(?:last|past) (?!24\b|2[0-3]\b|1\d\b|\d\b)\d+ hours|days (?:ago|earlier)|earlier (?:this (?!morning|afternoon|evening|session)|in)|recently|previously|once|between|record (?:amount|sum|spending|intervention))\b/i;
/** «Primera vez desde 2022» o «segunda vez esta semana» no fechan la acción de ahora. */
const FIRST_SINCE = /\b(?:second|third|fourth|fifth|another|\d(?:nd|rd|th)) time\b|\bfirst\b.{0,30}\bsince\b|\bsince\b.{0,30}\bfirst\b/i;

/** Partes del titular que se afirman por separado. */
function clauses(title) {
  return title.replace(/^\s*(?:[^\w]*\s*)?(?:breaking|flash update)\s*:/i, ' ')
    .split(/[,;:.!?–—]+\s|\s-\s|\b(?:as|while|but|after|before|amid|and then)\b/i).filter((c) => c.trim());
}

const HOUR = 3600_000;
const WINDOW_H = 24;
const WORDS = { a: 1, an: 1, one: 1, two: 2, 'a couple of': 2, 'couple of': 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, 'twenty-four': 24, 'twenty four': 24, 'thirty-six': 36, 'forty-eight': 48, 'forty eight': 48 };
const AGO = new RegExp(`\\b(\\d+(?:\\.\\d+)?|${Object.keys(WORDS).sort((a, b) => b.length - a.length).join('|')})[ -]?(minutes?|mins?|hours?|hrs?|h|days?)\\s+(?:ago|earlier|before|prior)\\b`, 'i');
const NOW = /\b(?:today|tonight|now|just|moments ago|minutes ago|earlier today|this (?:morning|afternoon|evening|session))\b/i;
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** Días naturales entre el día que nombra el texto y el de publicación, en hora local. */
function daysBack(text, local) {
  if (/\b(?:day before yesterday)\b/i.test(text)) return 2;
  if (/\b(?:yesterday|last night|(?:the )?(?:previous|prior) day|(?:the|a) day (?:before|earlier))\b/i.test(text)) return 1;
  if (/\bweekend\b/i.test(text)) return local.getUTCDay() === 6 ? 0 : local.getUTCDay();
  const day = /\b(?:on|last|late|early|since)\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i.exec(text);
  if (day) { const back = (local.getUTCDay() - DAYS.indexOf(day[1].toLowerCase()) + 7) % 7; return back === 0 && /\blast\s+\w+day\b/i.test(day[0]) ? 7 : back; }
  const date = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})\b(?!:)/i.exec(text);
  const other = date ? null : /\b(\d{1,2})(?:st|nd|rd|th)?(?: of)? (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i.exec(text);
  if (!date && !other) return null;
  const month = MONTHS.indexOf((date ? date[1] : other[2]).toLowerCase()); const n = Number(date ? date[2] : other[1]);
  if (n < 1 || n > 31) return null;
  const today = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  let then = Date.UTC(local.getUTCFullYear(), month, n);
  if (then > today) then = Date.UTC(local.getUTCFullYear() - 1, month, n);
  return Math.round((today - then) / (24 * HOUR));
}

/** Hora local de Tokio o de Zúrich, que es donde pasa un «ayer» sobre el yen o el franco. */
function localOffset(ms, title) {
  if (!/\b(?:snb|swiss|switzerland|francs?|chf)\b/i.test(title)) return 9 * HOUR;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Zurich', hour: '2-digit', day: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map((x) => [x.type, Number(x.value)]));
  return ((p.hour - new Date(ms).getUTCHours() + 24) % 24) * HOUR;
}

/**
 * Hora de la acción, que no es la del titular. Una reseña de hoy puede contar algo de anteayer.
 *   «N horas» o «N días» atrás → esa hora exacta
 *   «ayer», «el lunes», «22 Dec» → el final de ese día en hora local, que es lo más tarde que pudo ser
 *   sin fecha, u «hoy» → la del titular
 */
export function interventionAt(title, publishedAt) {
  const t = String(title || ''); const pub = Date.parse(publishedAt || '');
  if (!Number.isFinite(pub)) return null;
  const acts = clauses(t).filter((c) => INTERVENE.test(c) || /\brate checks?\b/i.test(c) || DONE.test(c));
  const read = (text) => {
    const ago = AGO.exec(text);
    if (ago) {
      const n = WORDS[ago[1].toLowerCase()] ?? Number(ago[1]);
      return pub - n * (/^m/i.test(ago[2]) ? HOUR / 60 : /^h/i.test(ago[2]) ? HOUR : 24 * HOUR);
    }
    if (NOW.test(text)) return pub;
    const offset = localOffset(pub, t); const local = new Date(pub + offset);
    const back = daysBack(text, local);
    if (back == null) return null;
    if (back === 0) return pub;
    return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - back + 1) - offset;
  };
  // Primero la parte que cuenta la acción; si no la fecha, el resto del titular.
  for (const c of acts) { const at = read(c); if (at != null) return at; }
  // En presente («interviene») la acción es de ahora, diga lo que diga el resto.
  if (acts.some((c) => /\binterven(?:es|ing)\b/i.test(c))) return pub;
  return read(t) ?? pub;
}

/** Clase de intervención y hora de la acción. Más de 24 h atrás informa, pero no es un aviso. */
export function interventionOf(title, publishedAt) {
  const kind = interventionKind(title);
  if (!kind) return { kind: null, at: null };
  const pub = Date.parse(publishedAt || '');
  if (!Number.isFinite(pub)) return { kind, at: null };
  // Una advertencia es de cuando se dice; las fechas de su titular suelen hablar del movimiento.
  const at = kind === 'VERBAL' && !AGO.test(title) ? pub : interventionAt(title, publishedAt);
  if (pub - at > WINDOW_H * HOUR) return { kind: null, at: null };
  return { kind, at: new Date(at).toISOString() };
}

export function interventionKind(title) {
  const t = String(title || '');
  const fx = FX.test(t);
  if (INTERVENE.test(t) || /\brate checks?\b/i.test(t) || DONE.test(t)) {
    // La parte que habla de intervenir debe nombrar la divisa. Bonos, energía o vivienda no cuentan.
    const act = clauses(t).filter((c) => INTERVENE.test(c) || /\brate checks?\b/i.test(c) || DONE.test(c));
    const named = act.filter((c) => FX.test(c) && !NOT_FX.test(c));
    if (READY.test(t)) return fx && !NOT_FX.test(t) && AUTHORITY.test(t) ? 'VERBAL' : null;
    if (AUTHORITY.test(t) && WARN.test(t) && fx && !NOT_FX.test(t) && !SUSPECT.test(t) && !NEG_BEFORE.test(t)) return 'VERBAL';
    if (!named.length || DENIED.test(t)) return null;
    // Sin confirmar: solo queda la sospecha, y solo si el titular la afirma aparte.
    if (UNCONFIRMED.test(t)) return named.some((c) => SUSPECT.test(c)) ? 'SUSPECTED' : null;
    const said = named.filter((c) => !NEG_BEFORE.test(c) && !NEG_AFTER.test(c));
    if (!said.length) return null;
    // En presente («interviene») la acción es de ahora: la duda o la fecha se miran en su misma parte.
    const scope = (c) => (/\binterven(?:es|ing)\b/i.test(c) ? c.replace(/\bahead of\b/gi, ' ') : t);
    const past = (c) => PAST.test(scope(c)) && !FIRST_SINCE.test(t) && !NOW.test(c);
    if (said.some((c) => SUSPECT.test(c))) return said.some((c) => SUSPECT.test(c) && !past(c)) ? 'SUSPECTED' : null;
    if (said.some((c) => /\bverbal\b/i.test(c))) return 'VERBAL';
    if (/\?/.test(t)) return null;
    const done = said.filter((c) => !HYPOTHETICAL.test(scope(c)) && !past(c)).filter((c) => (DONE.test(c) || /\bintervene\b/i.test(c)) && !NOT_YET.test(c) && officialAgent(c, t));
    if (!done.length) return null;
    return HEARSAY.test(t) ? 'SUSPECTED' : 'CONFIRMED';
  }
  if (fx && !NOT_FX.test(t) && AUTHORITY.test(t) && WARN.test(t) && !NEGATED.test(t) && !HYPOTHETICAL.test(t)) return 'VERBAL';
  return null;
}
