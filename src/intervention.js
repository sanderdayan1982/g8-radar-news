/**
 * EA-4 · Intervención cambiaria (lote 1, 27-dic-2026).
 * Solo cuenta un titular que hable de comprar o vender divisa, o de avisar de que se hará.
 *   CONFIRMED  la autoridad ha intervenido, según la autoridad o un hecho afirmado
 *   SUSPECTED  el mercado lo sospecha, o hay «rate check»
 *   VERBAL     la autoridad avisa contra el movimiento de su divisa
 * Balanza comercial, depósitos a la vista, movimientos de bonos y negaciones no son intervención.
 */
const FX = /\b(?:fx|forex|currenc(?:y|ies)|foreign exchange|exchange rates?|yen|jpy|franc|chf|swissie|usd ?\/? ?jpy|(?:usd|eur) ?\/? ?chf)\b/i;
const AUTHORITY = /\b(?:mof|ministry of finance|finance minister|finance ministry|boj|bank of japan|japan(?:ese)? (?:authorities|officials?|government|top currency|finance|chief cabinet|pm|prime minister)|tokyo|top currency diplomat|currency diplomat|vice finance minister|mimura|katayama|kanda|ueda|snb|swiss national bank|schlegel|tschudin|antoine martin|authorities)\b/i;
const NEGATED = /\b(?:no|not|never|without|didn'?t|did not|isn'?t|hasn'?t|has not|nothing|zero|rul(?:es?|ed|ing) out|den(?:y|ies|ied)|inconclusive|unlikely|unnecessary|refrain(?:s|ed)?|stops? short|declin(?:es|ed) to comment)\b/i;
const HYPOTHETICAL = /\b(?:could|may|might|would|if|when|risks? of|threat of|fears?|bets?|odds|analysts?|poll|expects?|likely|likelihood|potential|what|why|how|explained|history|look back|ahead|watch(?:ing)?|eyes?|looms?|near|zone|level)\b|\?/i;
const INTERVENE = /\binterven(?:e|es|ed|ing|tion|tions)\b/i;
const DONE = /\b(?:interven(?:ed|es)\b|(?:confirm(?:s|ed)?|conducts?|conducted|carr(?:y|ies|ied) out|spent|total(?:s|led|ed)?|reveals?|disclos(?:es?|ed)).{0,60}\bintervention|intervention.{0,60}(?:confirmed|conducted|carried out|totall?ed|amounted)|(?:bought|sold|buys|sells|buying|selling)\s+(?:the\s+)?(?:yen|francs?|dollars?|foreign currenc(?:y|ies)|fx|euros?))/i;
const SUSPECT = /\b(?:suspected|suspicion|possible|apparent|speculation (?:of|over|about)|signs? of|rumou?rs?|rumou?red|believed)\b.{0,60}\binterven|\binterven\w*.{0,40}\b(?:suspected|rumou?red|speculation)\b|\brate checks?\b/i;
const WARN = /\b(?:verbal (?:warning|intervention)|excessive (?:moves?|volatility|fluctuations?|fx|currency)|one-sided|disorderly|speculative (?:moves?|trad)|rapid (?:moves?|fluctuations?)|too rapid|sudden (?:moves?|changes)|(?:bold|decisive|appropriate|necessary|resolute|firm) (?:action|steps?|measures?|response)|(?:prepared|ready|willing(?:ness)?|stands? ready|remain(?:s|ed)? (?:prepared|ready|willing)) to (?:intervene|act|be active)|active in (?:the )?(?:fx|foreign exchange|currency)|high sense of urgency|all options)\b/i;
const NOT_FX = /\b(?:bonds?|jgbs?|yields?|equit(?:y|ies)|stocks?|rents?|energy|power|military|troops|trade (?:deficit|surplus|balance)|current account)\b/i;

/** Datos de una intervención pasada: informan, pero no son de las últimas 24 h. */
const PAST = /\boperations \(|\b(?:quarter|q[1-4]|since \d{4}|in (?:19|20)\d{2}|(?:19|20)\d{2} intervention|(?:in|on) (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|record)\b/i;

export function interventionKind(title) {
  const t = String(title || '');
  const fx = FX.test(t);
  if (INTERVENE.test(t) || /\brate checks?\b/i.test(t) || DONE.test(t)) {
    const named = fx || (/\b(?:snb|boj|mof)\b/i.test(t) && INTERVENE.test(t));
    if (!named || NEGATED.test(t)) return null;
    if (SUSPECT.test(t)) return 'SUSPECTED';
    if (AUTHORITY.test(t) && WARN.test(t)) return 'VERBAL';
    if (/\bverbal\b/i.test(t)) return 'VERBAL';
    if (HYPOTHETICAL.test(t) || PAST.test(t)) return null;
    if (DONE.test(t) && (AUTHORITY.test(t) || /\bjapan|swiss\b/i.test(t))) return 'CONFIRMED';
    return AUTHORITY.test(t) ? 'SUSPECTED' : null;
  }
  if (fx && !NOT_FX.test(t) && AUTHORITY.test(t) && WARN.test(t) && !NEGATED.test(t) && !HYPOTHETICAL.test(t)) return 'VERBAL';
  return null;
}
