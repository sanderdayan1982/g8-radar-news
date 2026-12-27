/**
 * EA-4 · Intervención cambiaria (lote 1, 27-dic-2026).
 * Solo cuenta un titular que hable de comprar o vender divisa, o de avisar de que se hará.
 *   CONFIRMED  acción cambiaria hecha ahora, afirmada, y con la autoridad como agente
 *   SUSPECTED  el mercado lo sospecha, lo cuentan terceros, o hay «rate check»
 *   VERBAL     la autoridad avisa contra el movimiento de su divisa
 * La parte que habla de intervenir debe nombrar la divisa (o los depósitos a la vista del SNB, por donde
 * pasa su intervención). Balanza comercial, el dato semanal de depósitos, movimientos de bonos y negaciones no son intervención.
 */
const FX = /\b(?:fx|forex|currenc(?:y|ies)|foreign exchange|exchange rates?|yen|jpy|francs?|chf|swissie|usd ?\/? ?jpy|(?:usd|eur) ?\/? ?chf|sight deposits?)\b/i;
const AUTHORITY = /\b(?:mof|ministry of finance|finance minister|finance ministry|boj|bank of japan|japan(?:ese)? (?:authorities|officials?|government|top currency|finance|chief cabinet|pm|prime minister)|tokyo|top currency diplomat|currency diplomat|vice finance minister|mimura|katayama|kanda|ueda|snb|swiss (?:national bank|central bank|authorities|government|officials?)|schlegel|tschudin|antoine martin|authorities)\b/i;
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
  // «Japan, unlike the SNB, intervened…»: el sujeto quedó en la parte anterior.
  if (/^\W*(?:has |have )?interven/i.test(clause) && (AUTHORITY.test(title) || COUNTRY.test(title))) return true;
  return AUTHORITY.test(title) && /\b(?:we|it|they)\b|\bintervention\b.{0,30}\b(?:confirmed|conducted|carried out|total\w*|amounted)\b/i.test(clause);
}
const INTERVENE = /\binterven(?:e|es|ed|ing|tion|tions)\b/i;
const DONE = /\b(?:interven(?:ed|es)\b|(?:confirm(?:s|ed)?|conducts?|conducted|carr(?:y|ies|ied) out|spent|total(?:s|led|ed)?|reveals?|disclos(?:es?|ed)).{0,60}\bintervention|intervention.{0,60}(?:confirmed|conducted|carried out|totall?ed|amounted)|(?:bought|sold|purchased|buys|sells|buying|selling)\s+(?:(?:the|its|swiss|japanese|us|u\.s\.|worth|of|[$¥€]?\d[\d.,]*|bln|billion|trln|trillion|mln|million)\s+)*(?:yen|francs?|chf|jpy|dollars?|foreign currenc(?:y|ies)|foreign exchange|fx|euros?)\b(?![- ](?:bonds?|bills?|notes?|debt|denominated|swaps?|repos?|libor|saron)))/i;
const SUSPECT = /\b(?:suspected|suspicion|possible|apparent|speculation (?:of|over|about)|signs? of|rumou?rs?|rumou?red|believed)\b.{0,60}\binterven|\binterven\w*.{0,40}\b(?:suspected|rumou?red|speculation)\b|\brate checks?\b|\bintervention\b.{0,30}\bsight deposits?\b|\bsight deposits?\b.{0,30}\bintervention\b/i;
const WARN = /\b(?:verbal (?:warning|intervention)|excessive (?:moves?|volatility|fluctuations?|fx|currency)|one-sided|disorderly|speculative (?:moves?|trad)|rapid (?:moves?|fluctuations?)|too rapid|sudden (?:moves?|changes)|(?:bold|decisive|appropriate|necessary|resolute|firm) (?:action|steps?|measures?|response)|(?:prepared|ready|willing(?:ness)?|stands? ready|remain(?:s|ed)? (?:prepared|ready|willing)) to (?:intervene|act|be active)|active in (?:the )?(?:fx|foreign exchange|currency)|high sense of urgency|all options)\b/i;
const NOT_FX = /\b(?:bonds?|jgbs?|yields?|equit(?:y|ies)|stocks?|rents?|energy|power|military|troops|trade (?:deficit|surplus|balance)|current account)\b/i;

/** Datos de una intervención pasada: informan, pero no son de las últimas 24 h. */
const PAST = /\boperations \(|\b(?:quarter|q[1-4]|since \d{4}|in (?:19|20)\d{2}|(?:19|20)\d{2} intervention|(?:in|on) (?:early |late |mid[- ]?)?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b(?!\.? \d{1,2}\b)|(?:january|february|march|april|may|june|july|august|september|october|november|december)(?:'s|’s)? (?:fx |yen |currency |franc )?interventions?|fortnight ago|(?:this|recent|last|past|previous|prior) (?:\w+ )?(?:days|weeks?|months?|quarters?|years?|spring|summer|autumn|winter|decade|time)|(?:weeks?|months?|years?) ago|(?:last|past) (?!24\b|2[0-3]\b|1\d\b|\d\b)\d+ hours|days (?:ago|earlier)|earlier (?:this (?!morning|afternoon|evening|session)|in)|recently|previously|once|between|record (?:amount|sum|spending|intervention))\b/i;
/** «Primera vez desde 2022» o «segunda vez esta semana» no fechan la acción de ahora. */
/** «El yen, en su nivel más bajo desde 1990» fecha el nivel, no la acción. */
const LEVEL_SINCE = /\b(?:weakest|lowest|highest|strongest|worst|best|lows?|highs?|levels?)\b[^,;:]{0,30}\bsince\b(?: \w+)?(?: \d{4})?/gi;
const FIRST_SINCE = /\b(?:second|third|fourth|fifth|another|\d(?:nd|rd|th)) time\b|\bfirst\b.{0,30}\bsince\b|\bsince\b.{0,30}\bfirst\b/i;

/** Partes del titular que se afirman por separado, con lo que une cada una a la anterior. */
function parts(title) {
  const bits = title.replace(/^\s*(?:[^\w]*\s*)?(?:breaking|flash update)\s*:/i, ' ')
    // Puntos y «before» que no separan frases: «U.S.», «Dec. 21», «the day before yesterday».
    .replace(/\bu\.s\.?(?=\W)/gi, 'US').replace(/\b(jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\. (?=\d)/gi, '$1 ')
    .replace(/\b(?:the )?day before yesterday\b/gi, '2 days ago').replace(/\b(days?|hours?) before(?=\W*$|,)/gi, '$1 earlier')
    .split(/([,;:.!?–—]+\s|\s-\s|\b(?:as|while|but|after|before|amid|when|and then)\b)/i);
  const out = [];
  for (let i = 0; i < bits.length; i += 2) if (bits[i].trim()) out.push({ join: (bits[i - 1] || '').trim().toLowerCase(), text: bits[i] });
  return out;
}
const clauses = (title) => parts(title).map((p) => p.text);

const HOUR = 3600_000;
const WINDOW_H = 24;
const WORDS = { a: 1, an: 1, one: 1, two: 2, 'a couple of': 2, 'couple of': 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, 'twenty-four': 24, 'twenty four': 24, 'thirty-six': 36, 'forty-eight': 48, 'forty eight': 48 };
const AGO = new RegExp(`\\b(\\d+(?:\\.\\d+)?|${Object.keys(WORDS).sort((a, b) => b.length - a.length).join('|')})[ -]?(minutes?|mins?|hours?|hrs?|h|days?)\\s+(?:ago|earlier|before|prior)\\b`, 'i');
const NOW = /\b(?:today|tonight|now|just|moments ago|minutes ago|earlier today|this (?:morning|afternoon|evening|session))\b/i;
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAY = '(?:sun|mon|tues|wednes|thurs|fri|satur)day|mon|tues?|wed|thu(?:rs?)?|fri';
const DAY_LED = new RegExp(`\\b(on|last|late|early|since|from|during)\\s+(${DAY}|sat|sun)\\b(?!['’]s)`, 'i');
/** «…intervened Monday», «Monday night», pero no «Monday figures» ni «Monday's data». */
const DAY_BARE = new RegExp(`\\b(${DAY})\\b(?=\\W*$|\\s*[,;(]|\\s+(?:night|morning|afternoon|evening|to|in|as|by|for|with|and|at|that|during|following|from|via|says?|said|it|he|she|they|we|interven\\w*|bought|sold|confirm\\w*|report\\w*|disclos\\w*|when|local)\\b)`, 'i');
/** Dentro de la parte que cuenta la acción, cualquier día suelto la fecha, salvo que sea el nombre de otra cosa. */
const DAY_IN_ACT = new RegExp(`\\b(${DAY})\\b(?!['’]s|\\s+(?:figures?|data|numbers?|meeting|decision|session highs?|session lows?|highs?|lows?|close|open|deadline|holiday|auction|speech|report|release|payrolls|cpi|gdp)\\b)`, 'i');
/** Lo que está por venir no fecha lo que ya se hizo. */
const COMING = /\b(?:ahead of|until|due|scheduled|next|expected|planned|upcoming|time since)\b.*$/i;

/** Días naturales entre el día que nombra el texto y el de publicación, en hora local. */
function daysBack(raw, local, act = false) {
  const text = raw.replace(COMING, ' ');
  if (/\b(?:day before yesterday)\b/i.test(text)) return 2;
  if (/\b(?:yesterday|last night|(?:the )?(?:previous|prior|last) (?:day|session)|(?:the|a) day (?:before|earlier))\b/i.test(text)) return 1;
  if (/\bweekend\b/i.test(text)) return local.getUTCDay() === 6 ? 0 : local.getUTCDay();
  const led = DAY_LED.exec(text); const day = led?.[2] || (act ? DAY_IN_ACT : DAY_BARE).exec(text)?.[1];
  if (day) { const back = (local.getUTCDay() - DAYS.indexOf(day.slice(0, 3).toLowerCase()) + 7) % 7; return back === 0 && /^last$/i.test(led?.[1] || '') ? 7 : back; }
  const date = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?\b(?!:)/i.exec(text);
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
function localOffset(ms, currency) {
  if (currency !== 'CHF') return 9 * HOUR;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Zurich', hour: '2-digit', day: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map((x) => [x.type, Number(x.value)]));
  return ((p.hour - new Date(ms).getUTCHours() + 24) % 24) * HOUR;
}

const isAct = (c) => INTERVENE.test(c) || /\brate checks?\b/i.test(c) || DONE.test(c);
/** Un trozo que solo dice cuándo («On Monday»), o quién lo cuenta y cuándo («data on Monday showed»). */
const ONLY_WHEN = new RegExp(`^\\W*(?:(?:on|in|late|early|last|over|the|this|at|back|just|some|about|around|nearly|more|than|of|night|morning|afternoon|evening|weekend|yesterday|today|day|before|previous|a|an|couple|\\d+(?:st|nd|rd|th)?|one|two|three|four|five|six|seven|eight|nine|ten|hours?|days?|minutes?|ago|earlier|${DAY}|sat|sun|(?:${MONTHS.join('|')})[a-z]*)\\W*)+$`, 'i');
const TELLS = /\b(?:said|says?|data|shows?|showed|confirm\w*|report\w*|according|disclos\w*|sources?|reveal\w*|official\w*)\b/i;

/**
 * Hora de la acción, que no es la del titular. Una reseña de hoy puede contar algo de anteayer.
 *   «N horas» o «N días» atrás → esa hora exacta
 *   «ayer», «(on) Monday», «22 Dec» → el final de ese día en hora local, que es lo más tarde que pudo ser
 *   sin fecha, u «hoy» → la del titular
 * La fecha se busca en la parte que cuenta la acción. Las demás solo valen si fechan esa acción.
 */
export function interventionAt(title, publishedAt, currency = 'JPY') {
  const t = String(title || ''); const pub = Date.parse(publishedAt || '');
  if (!Number.isFinite(pub)) return null;
  const list = parts(t);
  const read = (text, act = false) => {
    const ago = AGO.exec(text);
    if (ago) {
      const n = WORDS[ago[1].toLowerCase()] ?? Number(ago[1]);
      return pub - n * (/^m/i.test(ago[2]) ? HOUR / 60 : /^h/i.test(ago[2]) ? HOUR : 24 * HOUR);
    }
    if (NOW.test(text)) return pub;
    const offset = localOffset(pub, currency); const local = new Date(pub + offset);
    const back = daysBack(text, local, act);
    if (back == null) return null;
    if (back === 0) return pub;
    return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - back + 1) - offset;
  };
  const acts = list.filter((p) => isAct(p.text));
  for (const p of acts) { const at = read(p.text, true); if (at != null) return at; }
  // En presente («interviene») la acción es de ahora, diga lo que diga el resto.
  if (acts.some((p) => /\binterven(?:es|ing)\b/i.test(p.text))) return pub;
  for (const [i, p] of list.entries()) {
    if (isAct(p.text)) continue;
    // «Yen slid Monday as Japan intervened», «Japan intervened as yen slid Monday».
    const beside = (list[i + 1] && isAct(list[i + 1].text) && /^(?:as|while|after|when)$/.test(list[i + 1].join)) || (i > 0 && isAct(list[i - 1].text) && /^(?:as|while|when)$/.test(p.join));
    if (!ONLY_WHEN.test(p.text) && !TELLS.test(p.text) && !beside) continue;
    const at = read(p.text);
    if (at != null) return at;
  }
  return pub;
}

/** Quién actúa. El yen o el franco como simple mención no son nadie. */
const AGENTS = [
  ['JPY', "\\b(?:mof|(?:japan(?:ese)?(?:'s|’s)? )?ministry of finance|boj|bank of japan|japan(?:ese)?(?! yen)|tokyo|top currency diplomat|currency diplomat|vice finance minister|mimura|katayama|kanda|ueda)\\b"],
  ['CHF', '\\b(?:snb|swiss (?:national bank|central bank|authorities|government|officials?|finance)|switzerland|schlegel|tschudin|antoine martin)\\b'],
];
/** «South Korea's finance ministry» no es la de Tokio. */
const FOREIGN = /\b(?:(?:south )?korean?|chin(?:a|ese)|hong kong|india|indian|indonesian?|thai(?:land)?|taiwan(?:ese)?|vietnam(?:ese)?|malaysian?|philippines?|turk(?:ey|ish)|brazil(?:ian)?|mexic(?:o|an)|israeli?|swed(?:en|ish)|norw(?:ay|egian)|czech|poland|polish|hungarian?|egypt(?:ian)?|nigerian?|argentin(?:a|e)|us|u\.s\.|uk|british|german|french|italian|canadian?|australian?)(?:'s|’s)?\s+(?:(?:deputy|vice|top|central|currency)\s+)*(?:mof|ministry of finance|finance ministry|finance minister|vice finance minister|authorities|government|officials?|treasury|bank|diplomat)\b/gi;
/** «Unlike the SNB», «follows Japan», «in Tokyo»: se nombra, pero no actúa. */
const ASIDE = /\b(?:unlike|like|following|follow(?:s|ed)?|join(?:s|ed|ing)?|with|from|versus|vs|than|against|alongside|without|mirror(?:s|ed|ing)?|echo(?:es|ed|ing)?|cop(?:ies|ied)|to|in|at|near)\s+(?:the\s+)?$/i;
const JOINED = /^\W*(?:and|&|plus|or|as well as|both)?\W*(?:the\s+)?(?:both\s+)?$/i;
const NAMED = [['JPY', /\b(?:yen|jpy|usd ?\/? ?jpy)\b/i], ['CHF', /\b(?:francs?|chf|swissie|(?:usd|eur) ?\/? ?chf|sight deposits?)\b/i]];
const ACT_AT = new RegExp(`${INTERVENE.source}|\\brate checks?\\b|${DONE.source}|${WARN.source}|${READY.source}`, 'i');

function agentsIn(text) {
  const out = [];
  for (const [currency, src] of AGENTS) for (const m of text.matchAll(new RegExp(src, 'gi'))) if (!ASIDE.test(text.slice(0, m.index))) out.push({ currency, from: m.index, to: m.index + m[0].length });
  return out.sort((a, b) => a.from - b.from);
}

/** Las divisas de quienes actúan en una parte del titular. Vacío si no lo dice. */
function subjects(raw) {
  const text = raw.replace(FOREIGN, (m) => ' '.repeat(m.length));
  const act = ACT_AT.exec(text);
  const by = /\binterven\w+(?:\s+(?:in|on|the|fx|forex|currenc(?:y|ies)|foreign|exchange|yen|francs?|swiss|japanese|markets?))*\s+(?:conducted\s+|carried out\s+)?by\s+(?:the\s+)?/i.exec(text);
  const all = agentsIn(text);
  if (by) { const first = all.find((a) => a.from >= by.index + by[0].length - 1 && a.from <= by.index + by[0].length + 1); if (first) return [first.currency]; }
  const before = act ? all.filter((a) => a.from < act.index) : all;
  const pool = before.length ? before : all;
  if (!pool.length) return [];
  // Con verbo, actúa quien va justo delante; sin verbo, el primero que se nombra.
  const lead = before.length && act ? pool.length - 1 : 0;
  const found = new Set([pool[lead].currency]);
  if (before.length) for (let i = lead; i > 0 && JOINED.test(text.slice(pool[i - 1].to, pool[i].from)); i--) found.add(pool[i - 1].currency);
  if (!before.length && new Set(pool.map((a) => a.currency)).size > 1) return [];
  return [...found];
}

const namedIn = (text) => NAMED.filter(([, re]) => re.test(text)).map(([c]) => c);

/** Separa el titular por autoridad: cada una responde de lo suyo. */
function statements(title) {
  const list = [];
  for (const p of parts(title)) {
    // «Japan, Switzerland intervene…»: la lista de sujetos llega partida por la coma.
    const prev = list[list.length - 1];
    if (prev && p.join === ',' && agentsIn(prev.text).length && !prev.text.replace(new RegExp(AGENTS.map(([, x]) => x).join('|'), 'gi'), '').trim() && agentsIn(p.text)[0]?.from <= 1) { prev.text = `${prev.text} and ${p.text}`; continue; }
    // «Japan intervened in FX and the SNB sold francs»: dos frases unidas por «and».
    const and = new RegExp(`\\band\\b(?=\\s+(?:the\\s+)?(?:${AGENTS.map(([, x]) => x).join('|')}))`, 'i').exec(p.text);
    if (and && ACT_AT.test(p.text.slice(0, and.index)) && ACT_AT.test(p.text.slice(and.index))) list.push({ join: p.join, text: p.text.slice(0, and.index) }, { join: 'and', text: p.text.slice(and.index + 3) });
    else list.push({ ...p });
  }
  const out = [];
  for (const p of list) {
    let who = subjects(p.text);
    let cur = out[out.length - 1];
    // «SNB intervened; yen intervention suspected»: sin autoridad, pero de otra divisa.
    const named = !who.length && isAct(p.text) ? namedIn(p.text) : [];
    if (named.length === 1 && cur?.who.length && !cur.who.includes(named[0]) && SUSPECT.test(p.text)) who = named;
    if (!cur || (who.length && cur.who.length && who.join() !== cur.who.join())) { cur = { who: [], text: '' }; out.push(cur); }
    if (who.length && !cur.who.length) cur.who = who;
    const glue = !cur.text ? '' : /^\w/.test(p.join) ? ` ${p.join} ` : `${p.join} `;
    cur.text += glue + p.text.trim();
  }
  return out;
}

/** Sin autoridad con nombre: la divisa sobre la que se interviene, si solo hay una posible. */
function currencyWithoutAgent(text) {
  FOREIGN.lastIndex = 0;
  if (FOREIGN.test(text)) return [];
  for (const c of clauses(text).filter((x) => ACT_AT.test(x))) {
    const named = namedIn(c);
    if (named.length === 1) return named;
    if (named.length === 2) return /\b(?:yen|jpy)\b\W+(?:and|&)\W+(?:the\s+)?(?:swiss\s+)?(?:franc|chf)|\b(?:franc|chf)\b\W+(?:and|&)\W+(?:the\s+)?(?:japanese\s+)?(?:yen|jpy)/i.test(c) ? named : [];
  }
  const named = namedIn(text);
  return named.length === 1 ? named : [];
}

/**
 * Las acciones que cuenta un titular: qué autoridad (por su divisa), de qué clase y a qué hora.
 * Nombrar el franco en una noticia sobre Japón no es una acción del SNB. Si no se sabe quién actúa,
 * el titular informa y no hay acción. Más de 24 h atrás, tampoco.
 */
export function interventionActions(title, publishedAt) {
  const t = String(title || '');
  const pub = Date.parse(publishedAt || '');
  const said = statements(t);
  const best = new Map();
  for (const part of said) {
    let text = part.text;
    // «Japan intervened in FX markets, SNB also intervened»: el mercado se dice una vez.
    if (said.length > 1 && FX.test(t) && !FX.test(text) && !NOT_FX.test(text)) text = text.replace(/\b(interven(?:ed|es|ing))\b/i, '$1 in FX market');
    let kind = interventionKind(said.length > 1 ? text : t);
    if (!kind) continue;
    if (said.length > 1 && kind !== 'VERBAL' && /\?/.test(t)) continue;
    if (kind === 'CONFIRMED' && HEARSAY.test(t)) kind = 'SUSPECTED';
    for (const currency of part.who.length ? part.who : currencyWithoutAgent(text)) {
      // Una advertencia es de cuando se dice; las fechas de su titular suelen hablar del movimiento.
      const at = !Number.isFinite(pub) ? null : kind === 'VERBAL' && !AGO.test(text) ? pub : interventionAt(text, publishedAt, currency);
      if (at != null && pub - at > WINDOW_H * HOUR) continue;
      const old = best.get(currency);
      if (!old || RANK.indexOf(kind) > RANK.indexOf(old.kind)) best.set(currency, { currency, kind, at: at == null ? null : new Date(at).toISOString() });
    }
  }
  return [...best.values()];
}
const RANK = ['VERBAL', 'SUSPECTED', 'CONFIRMED'];

/** Resumen para la etiqueta del titular: la acción de más rango. */
export function interventionOf(title, publishedAt) {
  const actions = interventionActions(title, publishedAt);
  const top = [...actions].sort((a, b) => RANK.indexOf(b.kind) - RANK.indexOf(a.kind))[0];
  return { kind: top?.kind ?? null, at: top?.at ?? null, actions };
}

export function interventionKind(title) {
  const t = String(title || '');
  const fx = FX.test(t);
  if (INTERVENE.test(t) || /\brate checks?\b/i.test(t) || DONE.test(t)) {
    // La parte que habla de intervenir debe nombrar la divisa. Bonos, energía o vivienda no cuentan.
    const act = clauses(t).filter((c) => INTERVENE.test(c) || /\brate checks?\b/i.test(c) || DONE.test(c));
    // «Suspected SNB intervention» ya es cambiaria si el titular habla del franco o del yen.
    const own = (c) => FX.test(c) || (fx && !NOT_FX.test(t) && SUSPECT.test(c) && /\b(?:snb|mof|boj|japan(?:ese)?|tokyo|swiss)(?:['’]s)? intervention\b(?! in\b)/i.test(c));
    const named = act.filter((c) => own(c) && !NOT_FX.test(c));
    if (READY.test(t)) return fx && !NOT_FX.test(t) && AUTHORITY.test(t) ? 'VERBAL' : null;
    if (AUTHORITY.test(t) && WARN.test(t) && fx && !NOT_FX.test(t) && !SUSPECT.test(t) && !NEG_BEFORE.test(t)) return 'VERBAL';
    if (!named.length || DENIED.test(t)) return null;
    // Sin confirmar: solo queda la sospecha, y solo si el titular la afirma aparte.
    if (UNCONFIRMED.test(t)) return named.some((c) => SUSPECT.test(c)) ? 'SUSPECTED' : null;
    const said = named.filter((c) => !NEG_BEFORE.test(c) && !NEG_AFTER.test(c));
    if (!said.length) return null;
    // En presente («interviene») la acción es de ahora: la duda o la fecha se miran en su misma parte.
    const calm = (x) => x.replace(LEVEL_SINCE, ' ').replace(/(\binterven(?:es|ed|ing)\b.*?)\bahead of\b/gi, '$1');
    const scope = (c) => calm(/\binterven(?:es|ing)\b/i.test(c) ? c : t);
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
