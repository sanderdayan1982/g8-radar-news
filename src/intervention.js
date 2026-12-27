/**
 * EA-4 · Intervención cambiaria (lote 1, 27-dic-2026).
 * Solo cuenta un titular que hable de comprar o vender divisa, o de avisar de que se hará.
 *   CONFIRMED  la autoridad ha intervenido, según la autoridad o un hecho afirmado
 *   SUSPECTED  el mercado lo sospecha, o hay «rate check»
 *   VERBAL     la autoridad avisa contra el movimiento de su divisa
 * La parte que habla de intervenir debe nombrar la divisa (o los depósitos a la vista del SNB, por donde
 * pasa su intervención). Balanza comercial, el dato semanal de depósitos, movimientos de bonos y negaciones no son intervención.
 */
const FX = /\b(?:fx|forex|currenc(?:y|ies)|foreign exchange|exchange rates?|yen|jpy|franc|chf|swissie|usd ?\/? ?jpy|(?:usd|eur) ?\/? ?chf|sight deposits?)\b/i;
const AUTHORITY = /\b(?:mof|ministry of finance|finance minister|finance ministry|boj|bank of japan|japan(?:ese)? (?:authorities|officials?|government|top currency|finance|chief cabinet|pm|prime minister)|tokyo|top currency diplomat|currency diplomat|vice finance minister|mimura|katayama|kanda|ueda|snb|swiss national bank|schlegel|tschudin|antoine martin|authorities)\b/i;
/** La negación tiene que recaer sobre la intervención, no sobre otra parte del titular. */
const ACT = '(?:interven\\w*|bought|sold|buying|selling)';
const NEG_BEFORE = new RegExp(`\\b(?:no|not|never|without|didn'?t|isn'?t|hasn'?t|nothing|zero|rul(?:es?|ed|ing) out|den(?:y|ies|ied)|refrain(?:s|ed)?|stops? short|declin(?:es|ed))\\b(?:\\W+[\\w'’]+){0,5}?\\W+${ACT}\\b`, 'i');
const NEG_AFTER = /\binterven\w*\b(?:\W+[\w'’]+){0,4}?\W+(?:unlikely|unnecessary|inconclusive|ruled out|not needed|denied|did not happen)\b/i;
const DENIED = /\bden(?:y|ies|ied)\b/i;
const NEGATED = /\b(?:no|not|never|without|unlikely|unnecessary|nothing)\b/i;
/** «No dudará en intervenir» y «no descarta intervenir» son advertencias, no negaciones. */
const READY = /\b(?:will not|won'?t|would not|wouldn'?t|do(?:es)? not|doesn'?t|don'?t|not|without)\s+hesitat\w*|\b(?:not|never|cannot|can'?t|won'?t|doesn'?t|don'?t)\s+rul(?:e|es|ed|ing) out\b/i;
const HYPOTHETICAL = /\b(?:could|may|might|would|if|when|risks? of|threat of|fears?|bets?|odds|analysts?|poll|expects?|likely|likelihood|potential|what|why|how|explained|history|look back|ahead|watch(?:ing)?|eyes?|looms?|near|zone|level)\b|\?/i;
const INTERVENE = /\binterven(?:e|es|ed|ing|tion|tions)\b/i;
const DONE = /\b(?:interven(?:ed|es)\b|(?:confirm(?:s|ed)?|conducts?|conducted|carr(?:y|ies|ied) out|spent|total(?:s|led|ed)?|reveals?|disclos(?:es?|ed)).{0,60}\bintervention|intervention.{0,60}(?:confirmed|conducted|carried out|totall?ed|amounted)|(?:bought|sold|buys|sells|buying|selling)\s+(?:the\s+)?(?:yen|francs?|dollars?|foreign currenc(?:y|ies)|fx|euros?))/i;
const SUSPECT = /\b(?:suspected|suspicion|possible|apparent|speculation (?:of|over|about)|signs? of|rumou?rs?|rumou?red|believed)\b.{0,60}\binterven|\binterven\w*.{0,40}\b(?:suspected|rumou?red|speculation)\b|\brate checks?\b/i;
const WARN = /\b(?:verbal (?:warning|intervention)|excessive (?:moves?|volatility|fluctuations?|fx|currency)|one-sided|disorderly|speculative (?:moves?|trad)|rapid (?:moves?|fluctuations?)|too rapid|sudden (?:moves?|changes)|(?:bold|decisive|appropriate|necessary|resolute|firm) (?:action|steps?|measures?|response)|(?:prepared|ready|willing(?:ness)?|stands? ready|remain(?:s|ed)? (?:prepared|ready|willing)) to (?:intervene|act|be active)|active in (?:the )?(?:fx|foreign exchange|currency)|high sense of urgency|all options)\b/i;
const NOT_FX = /\b(?:bonds?|jgbs?|yields?|equit(?:y|ies)|stocks?|rents?|energy|power|military|troops|trade (?:deficit|surplus|balance)|current account)\b/i;

/** Datos de una intervención pasada: informan, pero no son de las últimas 24 h. */
const PAST = /\boperations \(|\b(?:quarter|q[1-4]|since \d{4}|in (?:19|20)\d{2}|(?:19|20)\d{2} intervention|(?:in|on) (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|record)\b/i;

/** Partes del titular que se afirman por separado. */
function clauses(title) {
  return title.replace(/^\s*(?:[^\w]*\s*)?(?:breaking|flash update)\s*:/i, ' ')
    .split(/[,;:.!?–—]+\s|\s-\s|\b(?:as|while|but|after|before|amid|and then)\b/i).filter((c) => c.trim());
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
    const said = named.filter((c) => !NEG_BEFORE.test(c) && !NEG_AFTER.test(c));
    if (!said.length) return null;
    if (said.some((c) => SUSPECT.test(c))) return 'SUSPECTED';
    if (said.some((c) => /\bverbal\b/i.test(c))) return 'VERBAL';
    if (HYPOTHETICAL.test(t) || PAST.test(t)) return null;
    if (said.some((c) => DONE.test(c)) && (AUTHORITY.test(t) || /\b(?:japan|swiss)\b/i.test(t))) return 'CONFIRMED';
    return AUTHORITY.test(t) ? 'SUSPECTED' : null;
  }
  if (fx && !NOT_FX.test(t) && AUTHORITY.test(t) && WARN.test(t) && !NEGATED.test(t) && !HYPOTHETICAL.test(t)) return 'VERBAL';
  return null;
}
