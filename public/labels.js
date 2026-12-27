// Texto que ve el usuario (página en inglés, lote 1, 27-dic-2026). El contrato con IRIS y los JSON conservan
// sus valores de siempre; aquí solo se traducen al pintarlos.
export const RISK_LEVEL = { ALTO: 'HIGH', MEDIO: 'MEDIUM', BAJO: 'LOW', NO_CONFIRMADO: 'NOT CONFIRMED' };
export const LOCK_LEVEL = { TOTAL: 'TOTAL', TIER1: 'TIER 1', NO_AMPLIAR: 'DO NOT ADD', AVISO: 'NOTICE', NINGUNO: 'NONE' };
export const PULL_LIMITS = 'pull limit orders';
const REASON = {
  'decisión de tipos': 'rate decision',
  presupuesto: 'budget',
  'dato de primer nivel en 24 h': 'top-tier release within 24 h',
  'dato de primer nivel entre 24 y 48 h': 'top-tier release in 24 to 48 h',
  discurso: 'speech',
  'evento de alto impacto': 'high-impact event',
  'intervención en 24 h': 'FX intervention headline in the last 24 h',
  'silencio con evento': 'no headlines, event ahead',
  'agenda sin confirmar': 'agenda not confirmed',
};
export const THEME = {
  IRAN_ORIENTE_MEDIO: 'IRAN / MIDDLE EAST', RUSIA_UCRANIA: 'RUSSIA / UKRAINE', ARANCELES_COMERCIO: 'TARIFFS / TRADE',
  WASHINGTON: 'WASHINGTON', CHINA_TAIWAN: 'CHINA / TAIWAN',
};
export const CATEGORY = { BC: 'Central bank', Fiscal: 'Fiscal', Inflacion_Empleo: 'Inflation / jobs', Commodities_ToT: 'Commodities / ToT' };
export const LENS = {
  CONTEXTO_GENERAL: 'GENERAL CONTEXT', REPRICING_MONETARIO: 'RATE EXPECTATIONS', FLUJO_FISCAL_NFA: 'FISCAL FLOW',
  TOT_COMMODITIES_EA1: 'TERMS OF TRADE', INFLATION_PRINT: 'INFLATION DATA', COST_PUSH: 'COST PUSH',
  GEOPOLITICAL_RISK: 'GEOPOLITICAL RISK', REAL_ACTIVITY: 'REAL ACTIVITY', NEUTRAL_OBSERVACION: 'NEUTRAL',
};
export const INTERVENTION = { CONFIRMED: 'INTERVENTION CONFIRMED', SUSPECTED: 'INTERVENTION SUSPECTED', VERBAL: 'VERBAL WARNING' };
export const AGENDA_STATE = {
  UP_TO_DATE: 'Agenda up to date', VALID_COPY: 'Agenda: valid copy', STALE: 'Agenda STALE', NO_COVERAGE: 'Agenda WITHOUT COVERAGE',
};
export const CHANNEL_NOTE = {
  'nz-treasury': 'Official economic and fiscal releases of the New Zealand Government and Treasury (beehive.govt.nz / treasury.govt.nz).',
  'stats-nz': 'Official Stats NZ releases (stats.govt.nz/news/).',
  'snb-bills': 'The snbbbills RSS can arrive empty; the official record is Issued SNB Bills (PDF).',
  'snb-cycle': 'SNB business cycle signals and Quarterly Bulletin (buscycletrends / quartbul).',
  bis: 'Official BIS press releases and publications (all_pressrels.rss / bis_fsi_publs.rss).',
  'us-treasury': 'US Treasury fiscal releases, auctions and debt (home.treasury.gov).',
  'us-bls-bea': 'US jobs, CPI, PCE and GDP releases (bls.gov / bea.gov).',
  eurostat: 'Official euro area inflation, GDP and employment statistics (ec.europa.eu/eurostat).',
  'uk-ons-hmt': 'UK macro data and fiscal releases of ONS and HM Treasury.',
  'jp-mof': 'Official English RSS of the Japanese Ministry of Finance (mof.go.jp/english/news.rss).',
  'au-abs-treasury': 'Official Australian inflation, employment and national accounts releases (abs.gov.au / treasury.gov.au).',
  'nz-press': 'Press search on the RBNZ, Anna Breman and the official cash rate.',
  'ch-press': 'Press search on the SNB, Schlegel, Tschudin and the Swiss franc.',
  'au-press': 'Press search on the RBA, Bullock, Hauser and the cash rate.',
  'rnz-business': 'Radio New Zealand business headlines (rnz.co.nz/rss/business.xml), with a press search if the RSS is empty.',
  investinglive: 'Public Telegram channel t.me/s/InvestingLiveNews with links to investinglive.com.',
  'ft-economy': 'Public RSS of headlines and standfirsts; the full text on ft.com needs a subscription.',
  'ft-markets': 'Public RSS of headlines and standfirsts; the full text on ft.com needs a subscription.',
  'ft-currencies': 'Public RSS of headlines and standfirsts; the full text on ft.com needs a subscription.',
  negociostv: 'Public Telegram channel t.me/s/negociostv (Spanish).',
  'burbuja-mercados': 'Public Telegram channel t.me/s/BrujulaDeMercados (Spanish); completed with the official site RSS after 3 days without messages.',
};

const SOURCE_NAME = {
  BCE: 'ECB', 'Prensa NZ': 'NZ press', 'Prensa CH': 'CH press', 'Prensa AU': 'AU press',
  'Prensa NZ · RBNZ': 'NZ press · RBNZ', 'Prensa CH · SNB': 'CH press · SNB', 'Prensa AU · RBA': 'AU press · RBA',
  'SNB · Comunicados': 'SNB · Press releases', 'SNB · Política monetaria': 'SNB · Monetary policy', 'SNB · Discursos': 'SNB · Speeches',
  'SNB · Ciclo': 'SNB · Business cycle', 'BIS · Discursos': 'BIS · Speeches', 'US Treasury · Deuda y Subastas': 'US Treasury · Debt and auctions',
  'BLS / BEA · Empleo e Inflación US': 'BLS / BEA · US jobs and inflation', 'Eurostat · Macro Eurozona': 'Eurostat · Euro area macro',
  'HM Treasury / ONS · Reino Unido': 'HM Treasury / ONS · United Kingdom', 'Japan MoF · Finanzas y Divisas': 'Japan MoF · Finance and FX',
  'RNZ · Negocios': 'RNZ · Business', 'FT · Economía global': 'FT · Global economy', 'FT · Mercados': 'FT · Markets', 'FT · Divisas': 'FT · Currencies',
};
export const sourceName = (name) => SOURCE_NAME[name] || String(name ?? '');

export const label = (map, key) => map[key] || String(key ?? '').replace(/_/g, ' ');

export function reasonText(reason) {
  const text = String(reason ?? '');
  if (REASON[text]) return REASON[text];
  const geo = /^geopolítica (\S+) (.+)$/.exec(text);
  return geo ? `geopolitics ${label(THEME, geo[1])} ${geo[2]}` : text;
}
