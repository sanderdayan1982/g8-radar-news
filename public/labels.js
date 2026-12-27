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
export const CATEGORY = { BC: 'Central bank', Fiscal: 'Fiscal', Inflacion_Empleo: 'Inflation / jobs', Commodities_ToT: 'Commodities / ToT', Otros: 'Other' };
export const LENS = {
  CONTEXTO_GENERAL: 'GENERAL CONTEXT', REPRICING_MONETARIO: 'RATE EXPECTATIONS', FLUJO_FISCAL_NFA: 'FISCAL FLOW',
  TOT_COMMODITIES_EA1: 'TERMS OF TRADE', INFLATION_PRINT: 'INFLATION DATA', COST_PUSH: 'COST PUSH',
  GEOPOLITICAL_RISK: 'GEOPOLITICAL RISK', REAL_ACTIVITY: 'REAL ACTIVITY', NEUTRAL_OBSERVACION: 'NEUTRAL', ACTIVO_REAL_REFUGIO: 'REAL ASSET',
};
export const INTERVENTION = { CONFIRMED: 'INTERVENTION CONFIRMED', SUSPECTED: 'INTERVENTION SUSPECTED', VERBAL: 'VERBAL WARNING' };
export const AGENDA_STATE = {
  UP_TO_DATE: 'Agenda up to date', VALID_COPY: 'Agenda: valid copy', STALE: 'Agenda STALE', NO_COVERAGE: 'Agenda WITHOUT COVERAGE',
};
export const CHANNEL_NOTE = {
  'nz-treasury': 'New Zealand Government releases (beehive.govt.nz). The Treasury and the debt office do not allow automatic reading.',
  'stats-nz': 'Official Stats NZ releases (stats.govt.nz/news/).',
  'snb-bills': 'The snbbbills RSS can arrive empty; the official record is Issued SNB Bills (PDF).',
  'snb-cycle': 'SNB business cycle signals and Quarterly Bulletin (buscycletrends / quartbul).',
  bis: 'Official BIS press releases and publications (all_pressrels.rss / bis_fsi_publs.rss).',
  'us-treasury': 'US Treasury press releases, read on its own site (home.treasury.gov). Google News only if the site fails.',
  'us-bls-bea': 'US jobs, CPI, PCE and GDP releases (bls.gov / bea.gov).',
  eurostat: 'Official euro area inflation, GDP and employment statistics (ec.europa.eu/eurostat).',
  'uk-ons-hmt': 'UK statistics office releases (ons.gov.uk). Google News only if its feed fails.',
  'jp-mof': 'Official English RSS of the Japanese Ministry of Finance (mof.go.jp/english/news.rss).',
  'au-abs-treasury': 'Official Australian inflation, employment and national accounts releases (abs.gov.au / treasury.gov.au).',
  'nz-press': 'Rates, banking, housing and dairy in New Zealand (interest.co.nz). Google News only if its feed fails.',
  'ch-press': 'Swiss financial press, in German (cash.ch): only headlines on Switzerland and its economy, rates or franc. Google News only if its feed fails.',
  'au-press': 'Google News search on the RBA. Kept until a full substitute exists.',
  'rnz-business': 'Radio New Zealand business headlines (rnz.co.nz/rss/business.xml), only economic ones; press search if the RSS is empty.',
  'snb-all': 'Everything the SNB publishes, without its data portal notices. A document repeated in several channels counts once.',
  'snb-deposits': 'Weekly sight deposits (data.snb.ch). Not evidence of intervention on its own.',
  'ch-cpi': 'Monthly Swiss CPI releases of the Federal Statistical Office; the headline is written in English from its figures.',
  nzz: 'Neue Zürcher Zeitung, in German: only headlines on Switzerland and its economy, rates or franc.',
  srf: 'Swiss public broadcaster, in German: only headlines on Switzerland and its economy, rates or franc.',
  'nz-herald': 'Economy section of the New Zealand Herald.',
  businessdesk: 'BusinessDesk headlines; the full text needs a subscription.',
  statcan: 'The Daily of Statistics Canada: only national economy releases.',
  'finance-canada': 'Releases of the Department of Finance Canada.',
  cbc: 'Business section of the Canadian public broadcaster.',
  census: 'Census economic indicators: retail sales, housing, durable goods and trade.',
  bea: 'BEA releases, read on its own site (bea.gov).',
  'fed-speeches': 'Speeches of Federal Reserve officials.',
  'hm-treasury': 'HM Treasury releases (gov.uk).',
  'boe-speeches': 'Speeches of Bank of England officials.',
  bbc: 'BBC business section.',
  'ecb-stats': 'ECB statistical releases: balance of payments, bank rates and monetary aggregates.',
  insee: 'French statistics office, in French: only economic releases.',
  'abc-au': 'ABC Australia economy and business (abc.net.au).',
  smh: 'Business section of the Sydney Morning Herald.',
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
  'RNZ · Negocios': 'RNZ · Business',
  'US Treasury · Comunicados': 'US Treasury · Press releases', 'ONS · Reino Unido': 'ONS · United Kingdom', 'SNB · Canal completo': 'SNB · Full channel',
  'SNB · Depósitos a la vista': 'SNB · Sight deposits', 'Swiss Statistics · IPC': 'Swiss Statistics · CPI', 'NZZ · Economía': 'NZZ · Economy', 'SRF · Economía': 'SRF · Economy',
  'NZ Herald · Economía': 'NZ Herald · Economy', 'CBC · Negocios': 'CBC · Business', 'US Census · Indicadores': 'US Census · Indicators',
  'BEA · PIB, ingresos y gasto': 'BEA · GDP, income and spending', 'Fed · Discursos': 'Fed · Speeches', 'BoE · Discursos': 'BoE · Speeches',
  'BBC · Negocios': 'BBC · Business', 'BCE · Estadísticas': 'ECB · Statistics', 'INSEE · Francia': 'INSEE · France', 'ABC Australia · Negocios': 'ABC Australia · Business', 'FT · Economía global': 'FT · Global economy', 'FT · Mercados': 'FT · Markets', 'FT · Divisas': 'FT · Currencies',
};
export const sourceName = (name) => SOURCE_NAME[name] || String(name ?? '');

export const label = (map, key) => map[key] || String(key ?? '').replace(/_/g, ' ');

export function reasonText(reason) {
  const text = String(reason ?? '');
  if (REASON[text]) return REASON[text];
  const geo = /^geopolítica (\S+) (.+)$/.exec(text);
  return geo ? `geopolitics ${label(THEME, geo[1])} ${geo[2]}` : text;
}
