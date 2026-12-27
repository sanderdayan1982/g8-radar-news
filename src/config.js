import { ABS_TITLES, BEA_TITLES, BEEHIVE_TITLES, BLS_BEA_TITLES, EUROSTAT_TITLES, FISCAL_TITLES, HMT_TITLES, INSEE_TITLES, ONS_TITLES, PRESS_MACRO, STATCAN_TITLES, SWISS_PRESS, US_TREASURY_TITLES } from './topicGuards.js';

export const CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD'];

export const BANK = {
  USD: 'Fed',
  EUR: 'BCE',
  GBP: 'BoE',
  JPY: 'BoJ',
  CHF: 'SNB',
  CAD: 'BoC',
  AUD: 'RBA',
  NZD: 'RBNZ',
};

export const PAIR_PRIORITY = ['EUR', 'GBP', 'AUD', 'NZD', 'USD', 'CAD', 'CHF', 'JPY'];

export const BIAS_LABEL = {
  alcista: 'Soporte',
  bajista: 'Presión',
  neutral: 'Neutral',
};

/** Score cutoff for Soporte / Presión labels. Not a Mosler constant — design parameter; historical calibration pending. */
export const BIAS_THRESHOLD = 12;

export const ENGINE_NAME = 'Agente MMT';

export const CHANNEL_LABEL = {
  DATA_REAL: 'Dato real',
  RELATIVE_PRICE: 'Precio relativo',
  POLICY_PRICE: 'Precio del dinero',
  FISCAL_NFA: 'NFA / fiscal',
  RISK_GEO: 'Riesgo',
  TRADE_EXTERNAL: 'Sector exterior',
  OPERATIONAL: 'Operacional',
};

export const WINDOWS = {
  breakingMs: 3 * 86400_000,
  agenciaMs: 3 * 86400_000,
  oficialMs: 30 * 86400_000,
  structuralMs: 72 * 3600_000,
  impulseMs: 3 * 3600_000,
  halfLifeBreakingH: 36,
  halfLifeOficialH: 240,
  fetchTimeoutMs: 15_000,
  refreshMs: 60_000,
  turboMs: 15_000,
  staleMs: 15 * 60_000,
};

export const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

const BURBUJA = process.env.RADARNEWS_BURBUJA_CHANNEL || 'BrujulaDeMercados';

/**
 * Institutional G8 sources. The count is `SOURCES.length` (53 desde el lote 2, 27-dic-2026).
 * `updaterOnly`: la lee el actualizador, no la función de la página. `titleGuard`: qué titulares interesan de una
 * fuente que publica de todo, oficial o no. `localPress`: diario de un país que también habla de otros.
 * FinancialJuice: retirado el espejo de Telegram no oficial (T20DIC-FJ). FinancialJuice Elite v2.0 llega por el
 * conector privado del VPS (sesión de Sander) a netlify/functions/fj_elite.mjs y nunca entra en estas fuentes públicas.
 */
export const SOURCES = [
  { id: 'fed', name: 'Fed', type: 'oficial', kind: 'rss', url: 'https://www.federalreserve.gov/feeds/press_all.xml', currency: 'USD', pollMs: 180_000 },
  { id: 'ecb', name: 'BCE', type: 'oficial', kind: 'rss', url: 'https://www.ecb.europa.eu/rss/press.html', currency: 'EUR', pollMs: 180_000 },
  { id: 'boe', name: 'BoE', type: 'oficial', kind: 'rss', url: 'https://www.bankofengland.co.uk/rss/news', currency: 'GBP', pollMs: 180_000 },
  { id: 'boj', name: 'BoJ', type: 'oficial', kind: 'rss', url: 'https://www.boj.or.jp/en/rss/whatsnew.xml', currency: 'JPY', pollMs: 180_000 },
  { id: 'boc', name: 'BoC', type: 'oficial', kind: 'rss', url: 'https://www.bankofcanada.ca/content_type/press-releases/feed/', currency: 'CAD', pollMs: 180_000 },
  { id: 'rba', name: 'RBA', type: 'oficial', kind: 'rss', url: 'https://www.rba.gov.au/rss/rss-cb-media-releases.xml', currency: 'AUD', pollMs: 180_000 },
  { id: 'rbnz', name: 'RBNZ', type: 'oficial', kind: 'rss', url: 'https://www.rbnz.govt.nz/feeds/news', currency: 'NZD', pollMs: 180_000 },
  {
    id: 'nz-treasury',
    name: 'NZ Government · Beehive',
    type: 'oficial',
    kind: 'rss',
    url: 'https://www.beehive.govt.nz/rss.xml',
    fallbackUrl: 'https://news.google.com/rss/search?q=site:treasury.govt.nz+OR+site:rbnz.govt.nz+OR+NZDM&hl=en-NZ&gl=NZ&ceid=NZ:en',
    currency: 'NZD',
    pollMs: 300_000,
    channel_note: 'Comunicados del Gobierno de Nueva Zelanda (beehive.govt.nz). El Tesoro y la oficina de deuda no admiten lectura automática.',
    titleGuard: BEEHIVE_TITLES,
  },
  {
    id: 'stats-nz',
    name: 'Stats NZ',
    type: 'oficial',
    kind: 'html',
    url: 'https://www.stats.govt.nz/news/',
    fallbackUrl: 'https://news.google.com/rss/search?q=site:stats.govt.nz&hl=en-NZ&gl=NZ&ceid=NZ:en',
    currency: 'NZD',
    pollMs: 300_000,
    channel_note: 'Comunicados oficiales de Stats NZ extraídos del bloque JSON PaginatedBlockPages en stats.govt.nz/news/.',
  },
  { id: 'snb-press', name: 'SNB · Comunicados', type: 'oficial', kind: 'rss', url: 'https://www.snb.ch/public/rss/en/pressrel', currency: 'CHF', pollMs: 180_000 },
  { id: 'snb-mopo', name: 'SNB · Política monetaria', type: 'oficial', kind: 'rss', url: 'https://www.snb.ch/public/rss/en/mopo', currency: 'CHF', pollMs: 180_000 },
  { id: 'snb-speeches', name: 'SNB · Discursos', type: 'oficial', kind: 'rss', url: 'https://www.snb.ch/public/rss/en/speeches', currency: 'CHF', pollMs: 300_000 },
  { id: 'snb-adhoc', name: 'SNB · Ad hoc', type: 'oficial', kind: 'rss', url: 'https://www.snb.ch/public/rss/en/adhoc', currency: 'CHF', pollMs: 180_000 },
  {
    id: 'snb-bills',
    name: 'SNB · Bills',
    type: 'oficial',
    kind: 'rss',
    url: 'https://www.snb.ch/public/rss/en/snbbbills',
    fallbackUrl: 'https://www.snb.ch/public/asset/en/www-snb-ch/publications/financial-markets/snb_bills_res/publications0_en/snb_bills_res.n.pdf',
    fallbackKind: 'snb_bills_results',
    currency: 'CHF',
    pollMs: 300_000,
    // Live Netlify uses 700 ms per source; the Issued SNB Bills PDF is ~450 KB and needs a longer budget.
    fetchTimeoutMs: 8000,
    channel_note: 'El RSS snbbbills puede llegar vacío; el registro oficial vigente está en Issued SNB Bills (PDF).',
  },
  {
    id: 'snb-cycle',
    name: 'SNB · Ciclo',
    type: 'oficial',
    kind: 'rss',
    url: 'https://www.snb.ch/public/rss/en/buscycletrends',
    fallbackUrl: 'https://www.snb.ch/public/rss/en/quartbul',
    currency: 'CHF',
    pollMs: 300_000,
    channel_note: 'Señales de ciclo económico y Boletín Trimestral del SNB (buscycletrends / quartbul).',
  },
  { id: 'seco', name: 'SECO', type: 'oficial', kind: 'html', url: 'https://www.seco.admin.ch/en/press-releases', currency: 'CHF', pollMs: 300_000 },
  {
    id: 'bis',
    name: 'BIS',
    type: 'oficial',
    kind: 'rss',
    url: 'https://www.bis.org/doclist/all_pressrels.rss',
    fallbackUrl: 'https://www.bis.org/doclist/bis_fsi_publs.rss',
    pollMs: 300_000,
    channel_note: 'Comunicados y publicaciones oficiales del BIS (all_pressrels.rss / bis_fsi_publs.rss).',
  },
  { id: 'bis-speeches', name: 'BIS · Discursos', type: 'oficial', kind: 'rss', url: 'https://www.bis.org/doclist/cbspeeches.rss', pollMs: 300_000 },
  {
    id: 'us-treasury',
    name: 'US Treasury · Comunicados',
    type: 'oficial',
    kind: 'dated_links',
    url: 'https://home.treasury.gov/news/press-releases',
    fallbackUrl: 'https://news.google.com/rss/search?q=site:home.treasury.gov+OR+%22U.S.+Treasury%22+auction+OR+yields+OR+deficit+when:14d&hl=en-US&gl=US&ceid=US:en',
    currency: 'USD',
    pollMs: 900_000,
    updaterOnly: true,
    titleGuard: US_TREASURY_TITLES,
    channel_note: 'Comunicados del Tesoro de EE. UU. leídos en su web (home.treasury.gov). Google News solo si la web falla.',
  },
  {
    id: 'us-bls-bea',
    name: 'BLS / BEA · Empleo e Inflación US',
    type: 'oficial',
    kind: 'rss',
    url: 'https://news.google.com/rss/search?q=site:bls.gov+OR+site:bea.gov+OR+%22Bureau+of+Labor+Statistics%22+CPI+OR+payrolls+OR+PCE+when:14d&hl=en-US&gl=US&ceid=US:en',
    currency: 'USD',
    pollMs: 300_000,
    titleGuard: BLS_BEA_TITLES,
    channel_note: 'Publicaciones macroeconómicas de empleo, CPI, PCE y PIB de EE. UU. (bls.gov / bea.gov).',
  },
  {
    id: 'eurostat',
    name: 'Eurostat · Macro Eurozona',
    type: 'oficial',
    kind: 'rss',
    url: 'https://news.google.com/rss/search?q=site:ec.europa.eu/eurostat+OR+Eurostat+inflation+OR+GDP+OR+unemployment+when:14d&hl=en-US&gl=US&ceid=US:en',
    currency: 'EUR',
    pollMs: 300_000,
    titleGuard: EUROSTAT_TITLES,
    channel_note: 'Estadísticas oficiales de inflación, PIB y empleo de la Eurozona (ec.europa.eu/eurostat).',
  },
  {
    id: 'uk-ons-hmt',
    name: 'ONS · Reino Unido',
    type: 'oficial',
    kind: 'rss',
    url: 'https://www.ons.gov.uk/releasecalendar?rss',
    fallbackUrl: 'https://news.google.com/rss/search?q=site:ons.gov.uk+OR+%22HM+Treasury%22+OR+%22Office+for+National+Statistics%22+UK+inflation+OR+gilts+OR+GDP+when:14d&hl=en-GB&gl=GB&ceid=GB:en',
    currency: 'GBP',
    pollMs: 300_000,
    updaterOnly: true,
    titleGuard: ONS_TITLES,
    channel_note: 'Publicaciones de la oficina de estadística británica (ons.gov.uk). Google News solo si su canal falla.',
  },
  {
    id: 'jp-mof',
    name: 'Japan MoF · Finanzas y Divisas',
    type: 'oficial',
    kind: 'rss',
    url: 'https://www.mof.go.jp/english/news.rss',
    fallbackUrl: 'https://news.google.com/rss/search?q=site:mof.go.jp+when:14d&hl=en-US&gl=JP&ceid=JP:en',
    currency: 'JPY',
    pollMs: 300_000,
    channel_note: 'RSS oficial en inglés del Ministerio de Finanzas de Japón (mof.go.jp/english/news.rss). La consulta Google News anterior quedó demasiado estrecha y dejó de recoger subastas JGB posteriores al 8-dic-2026.',
  },
  {
    id: 'au-abs-treasury',
    name: 'ABS / Australian Treasury',
    type: 'oficial',
    kind: 'rss',
    url: 'https://news.google.com/rss/search?q=site:abs.gov.au+OR+site:treasury.gov.au+Australia+CPI+OR+inflation+OR+employment+when:14d&hl=en-AU&gl=AU&ceid=AU:en',
    currency: 'AUD',
    pollMs: 300_000,
    titleGuard: ABS_TITLES,
    channel_note: 'Comunicados oficiales de inflación, empleo y cuentas públicas de Australia (abs.gov.au / treasury.gov.au).',
  },
  {
    id: 'nz-press',
    name: 'interest.co.nz',
    type: 'agencia',
    kind: 'rss',
    url: 'https://www.interest.co.nz/rss',
    fallbackUrl: 'https://news.google.com/rss/search?q=RBNZ+OR+%22Reserve+Bank+of+New+Zealand%22+OR+%22Anna+Breman%22+OR+%22official+cash+rate%22+New+Zealand+when:3d&hl=en-NZ&gl=NZ&ceid=NZ:en',
    fallbackName: 'Prensa NZ',
    currency: 'NZD',
    pollMs: 300_000,
    updaterOnly: true,
    localPress: true,
    titleGuard: PRESS_MACRO,
    channel_note: 'Tipos, banca, vivienda y lácteos de Nueva Zelanda (interest.co.nz). Google News solo si su canal falla.',
  },
  {
    id: 'ch-press',
    name: 'cash.ch',
    type: 'agencia',
    kind: 'rss',
    url: 'https://www.cash.ch/feeds/latest/news',
    fallbackUrl: 'https://news.google.com/rss/search?q=SNB+OR+%22Swiss+National+Bank%22+OR+Schlegel+OR+Tschudin+OR+%22Swiss+franc%22+when:3d+-%22Live+Exchange+Rate%22+-Convert+-%22Exchange+Rate%22&hl=en-US&gl=CH&ceid=CH:en',
    fallbackName: 'Prensa CH',
    currency: 'CHF',
    pollMs: 300_000,
    updaterOnly: true,
    titleGuard: SWISS_PRESS,
    channel_note: 'Prensa financiera suiza, en alemán (cash.ch): solo titulares sobre Suiza y su economía, tipos o franco. Google News solo si su canal falla.',
  },
  {
    id: 'au-press',
    name: 'Prensa AU · RBA',
    type: 'agencia',
    kind: 'rss',
    url: 'https://news.google.com/rss/search?q=RBA+OR+%22Reserve+Bank+of+Australia%22+OR+Bullock+OR+Hauser+OR+%22cash+rate%22+Australia+when:3d&hl=en-AU&gl=AU&ceid=AU:en',
    currency: 'AUD',
    pollMs: 300_000,
    localPress: true,
    titleGuard: PRESS_MACRO,
    channel_note: 'Google News. Sigue hasta tener sustituto: ABC y SMH juntas traen menos titulares del RBA.',
  },
  {
    id: 'rnz-business',
    name: 'RNZ · Negocios',
    type: 'agencia',
    kind: 'rss',
    url: 'https://www.rnz.co.nz/rss/business.xml',
    fallbackUrl: 'https://news.google.com/rss/search?q=site:rnz.co.nz/news/business+when:3d&hl=en-NZ&gl=NZ&ceid=NZ:en',
    currency: 'NZD',
    pollMs: 180_000,
    titleGuard: PRESS_MACRO,
    channel_note: 'Titulares de negocios de Radio New Zealand (rnz.co.nz/rss/business.xml). Si el RSS oficial responde HTTP 200 sin ítems, se reintenta y, si sigue vacío, se usa Google News site:rnz.co.nz/news/business.',
  },
  {
    id: 'investinglive',
    name: 'InvestingLive',
    type: 'agencia',
    kind: 'telegram',
    url: 'https://t.me/s/InvestingLiveNews',
    pollMs: 60_000,
    channel_note: 'Canal público de Telegram t.me/s/InvestingLiveNews con enlaces a investinglive.com.',
  },
  {
    id: 'ft-economy',
    name: 'FT · Economía global',
    type: 'agencia',
    kind: 'rss',
    url: 'https://www.ft.com/global-economy?format=rss',
    pollMs: 180_000,
    channel_note: 'RSS público de titulares y entradillas; el texto completo en ft.com requiere suscripción.',
  },
  {
    id: 'ft-markets',
    name: 'FT · Mercados',
    type: 'agencia',
    kind: 'rss',
    url: 'https://www.ft.com/markets?format=rss',
    pollMs: 180_000,
    channel_note: 'RSS público de titulares y entradillas; el texto completo en ft.com requiere suscripción.',
  },
  {
    id: 'ft-currencies',
    name: 'FT · Divisas',
    type: 'agencia',
    kind: 'rss',
    url: 'https://www.ft.com/currencies?format=rss',
    pollMs: 180_000,
    channel_note: 'RSS público de titulares y entradillas; el texto completo en ft.com requiere suscripción.',
  },
  {
    id: 'negociostv',
    name: 'Negocios TV',
    type: 'agencia',
    kind: 'telegram',
    url: 'https://t.me/s/negociostv',
    pollMs: 90_000,
    channel_note: 'Canal público de Telegram t.me/s/negociostv.',
  },
  {
    id: 'burbuja-mercados',
    name: 'Brújula de Mercados',
    type: 'agencia',
    kind: 'telegram',
    url: `https://t.me/s/${BURBUJA}`,
    fallbackUrl: 'https://www.brujulademercados.net/rss/',
    fallbackIfOlderDays: 3,
    pollMs: 90_000,
    channel_note: `Canal público de Telegram t.me/s/${BURBUJA}. Si el canal lleva más de 3 días sin un mensaje nuevo, se completa con el RSS oficial del sitio brujulademercados.net.`,
  },
  // Lote 2 (27-dic-2026). Las lee solo el actualizador; la función de la página usa lo último publicado.
  {
    id: 'snb-all',
    name: 'SNB · Canal completo',
    type: 'oficial',
    kind: 'snb_all',
    url: 'https://www.snb.ch/public/rss/en/news',
    currency: 'CHF',
    pollMs: 900_000,
    updaterOnly: true,
    channel_note: 'Todo lo que publica el SNB, sin los avisos de su portal de datos. Un documento repetido en varios canales cuenta una vez.',
  },
  {
    id: 'snb-deposits',
    name: 'SNB · Depósitos a la vista',
    type: 'oficial',
    kind: 'snb_deposits',
    url: 'https://data.snb.ch/api/cube/snbgwdchfsgw/data/csv/en?fromDate=2026-12-01',
    currency: 'CHF',
    pollMs: 1800_000,
    updaterOnly: true,
    channel_note: 'Saldo semanal de depósitos a la vista (data.snb.ch). Por sí solo no prueba una intervención.',
  },
  {
    id: 'ch-cpi',
    name: 'Swiss Statistics · IPC',
    type: 'oficial',
    kind: 'swiss_prices',
    url: 'https://statistik.admin.ch/de/konsumentenpreise',
    currency: 'CHF',
    pollMs: 900_000,
    updaterOnly: true,
    channel_note: 'Notas mensuales del IPC suizo de la oficina federal de estadística, con el titular compuesto en inglés.',
  },
  {
    id: 'nzz',
    name: 'NZZ · Economía',
    type: 'agencia',
    kind: 'rss',
    url: 'https://www.nzz.ch/wirtschaft.rss',
    currency: 'CHF',
    pollMs: 900_000,
    updaterOnly: true,
    titleGuard: SWISS_PRESS,
    channel_note: 'Neue Zürcher Zeitung, en alemán: solo titulares sobre Suiza y su economía, tipos o franco.',
  },
  {
    id: 'srf',
    name: 'SRF · Economía',
    type: 'agencia',
    kind: 'rss',
    url: 'https://www.srf.ch/news/bnf/rss/1926',
    currency: 'CHF',
    pollMs: 900_000,
    updaterOnly: true,
    titleGuard: SWISS_PRESS,
    channel_note: 'Radio y televisión pública suiza, en alemán: solo titulares sobre Suiza y su economía, tipos o franco.',
  },
  {
    id: 'nz-herald',
    name: 'NZ Herald · Economía',
    type: 'agencia',
    kind: 'rss',
    url: 'https://www.nzherald.co.nz/arc/outboundfeeds/rss/section/business/economy/?outputType=xml',
    currency: 'NZD',
    pollMs: 900_000,
    updaterOnly: true,
    localPress: true,
    titleGuard: PRESS_MACRO,
    channel_note: 'Sección de economía del New Zealand Herald.',
  },
  {
    id: 'businessdesk',
    name: 'BusinessDesk NZ',
    type: 'agencia',
    kind: 'rss',
    url: 'https://businessdesk.co.nz/feed',
    currency: 'NZD',
    pollMs: 900_000,
    updaterOnly: true,
    localPress: true,
    titleGuard: PRESS_MACRO,
    channel_note: 'Titulares de BusinessDesk; el texto completo requiere suscripción.',
  },
  {
    id: 'statcan',
    name: 'Statistics Canada',
    type: 'oficial',
    kind: 'rss',
    url: 'https://www150.statcan.gc.ca/n1/rss/dai-quo/0-eng.atom',
    currency: 'CAD',
    pollMs: 900_000,
    updaterOnly: true,
    titleGuard: STATCAN_TITLES,
    channel_note: 'The Daily, de la oficina de estadística de Canadá: solo publicaciones de la economía nacional.',
  },
  {
    id: 'finance-canada',
    name: 'Finance Canada',
    type: 'oficial',
    kind: 'rss',
    url: 'https://api.io.canada.ca/io-server/gc/news/en/v2?dept=departmentfinance&sort=publishedDate&orderBy=desc&pick=50&format=atom&atomtitle=finance',
    currency: 'CAD',
    pollMs: 900_000,
    updaterOnly: true,
    titleGuard: FISCAL_TITLES,
    channel_note: 'Comunicados del ministerio de Finanzas de Canadá.',
  },
  {
    id: 'cbc',
    name: 'CBC · Negocios',
    type: 'agencia',
    kind: 'rss',
    url: 'https://www.cbc.ca/webfeed/rss/rss-business',
    currency: 'CAD',
    pollMs: 900_000,
    updaterOnly: true,
    localPress: true,
    titleGuard: PRESS_MACRO,
    channel_note: 'Negocios de la televisión pública canadiense.',
  },
  {
    id: 'census',
    name: 'US Census · Indicadores',
    type: 'oficial',
    kind: 'census',
    url: 'https://www.census.gov/economic-indicators/indicator.xml',
    currency: 'USD',
    pollMs: 900_000,
    updaterOnly: true,
    channel_note: 'Indicadores económicos del Census: ventas minoristas, vivienda, bienes duraderos y comercio.',
  },
  {
    id: 'bea',
    name: 'BEA · PIB, ingresos y gasto',
    type: 'oficial',
    kind: 'dated_links',
    url: 'https://www.bea.gov/news/current-releases',
    currency: 'USD',
    pollMs: 900_000,
    updaterOnly: true,
    titleGuard: BEA_TITLES,
    channel_note: 'Notas del BEA leídas en su web (bea.gov).',
  },
  {
    id: 'fed-speeches',
    name: 'Fed · Discursos',
    type: 'oficial',
    kind: 'rss',
    url: 'https://www.federalreserve.gov/feeds/speeches.xml',
    currency: 'USD',
    pollMs: 900_000,
    updaterOnly: true,
    channel_note: 'Discursos de los miembros de la Reserva Federal.',
  },
  {
    id: 'hm-treasury',
    name: 'HM Treasury',
    type: 'oficial',
    kind: 'rss',
    url: 'https://www.gov.uk/government/organisations/hm-treasury.atom',
    currency: 'GBP',
    pollMs: 900_000,
    updaterOnly: true,
    titleGuard: HMT_TITLES,
    channel_note: 'Comunicados del Tesoro británico (gov.uk).',
  },
  {
    id: 'boe-speeches',
    name: 'BoE · Discursos',
    type: 'oficial',
    kind: 'rss',
    url: 'https://www.bankofengland.co.uk/rss/speeches',
    currency: 'GBP',
    pollMs: 900_000,
    updaterOnly: true,
    channel_note: 'Discursos de los miembros del Banco de Inglaterra.',
  },
  {
    id: 'bbc',
    name: 'BBC · Negocios',
    type: 'agencia',
    kind: 'rss',
    url: 'https://feeds.bbci.co.uk/news/business/rss.xml',
    currency: 'GBP',
    pollMs: 900_000,
    updaterOnly: true,
    localPress: true,
    titleGuard: PRESS_MACRO,
    channel_note: 'Negocios de la BBC.',
  },
  {
    id: 'ecb-stats',
    name: 'BCE · Estadísticas',
    type: 'oficial',
    kind: 'rss',
    url: 'https://www.ecb.europa.eu/rss/statpress.html',
    currency: 'EUR',
    pollMs: 900_000,
    updaterOnly: true,
    channel_note: 'Notas estadísticas del BCE: balanza de pagos, tipos bancarios y agregados monetarios.',
  },
  {
    id: 'insee',
    name: 'INSEE · Francia',
    type: 'oficial',
    kind: 'rss',
    url: 'https://www.insee.fr/en/flux/1',
    currency: 'EUR',
    pollMs: 1800_000,
    updaterOnly: true,
    titleGuard: INSEE_TITLES,
    channel_note: 'Oficina de estadística francesa, en francés: solo publicaciones de coyuntura.',
  },
  {
    id: 'abc-au',
    name: 'ABC Australia · Negocios',
    type: 'agencia',
    kind: 'rss',
    url: 'https://www.abc.net.au/news/feed/51892/rss.xml',
    currency: 'AUD',
    pollMs: 900_000,
    updaterOnly: true,
    localPress: true,
    titleGuard: PRESS_MACRO,
    channel_note: 'Economía y negocios de ABC Australia (abc.net.au).',
  },
  {
    id: 'smh',
    name: 'Sydney Morning Herald',
    type: 'agencia',
    kind: 'rss',
    url: 'https://www.smh.com.au/rss/business.xml',
    currency: 'AUD',
    pollMs: 900_000,
    updaterOnly: true,
    localPress: true,
    titleGuard: PRESS_MACRO,
    channel_note: 'Sección de negocios del Sydney Morning Herald.',
  },
];

export const PRESERVED_SOURCE_IDS = [
  'fed', 'ecb', 'boe', 'boj', 'boc', 'rba',
  'investinglive', 'ft-economy', 'ft-markets', 'ft-currencies',
];

/**
 * Temas Polymarket de geopolítica y Washington (v5.1 Parte D).
 * Tabla fija, sin dirección: solo palabras del título y divisas expuestas.
 */
export const POLYMARKET_GEO_THEMES = [
  {
    theme: 'IRAN_ORIENTE_MEDIO',
    keywords: ['iran', 'iranian', 'israel', 'israeli', 'hormuz', 'houthi', 'gaza', 'saudi', 'strike on'],
    currencies: ['USD', 'CHF', 'JPY', 'CAD', 'EUR', 'XAU'],
  },
  {
    theme: 'RUSIA_UCRANIA',
    // «ceasefire» no está: un alto el fuego de otro conflicto no es este tema.
    keywords: ['russia', 'ukraine', 'putin', 'zelensky', 'nato'],
    currencies: ['EUR', 'CHF', 'GBP', 'XAU'],
  },
  {
    theme: 'ARANCELES_COMERCIO',
    keywords: ['tariff', 'trade deal', 'trade war', 'usmca', 'section 232', 'section 301'],
    currencies: ['CAD', 'AUD', 'NZD', 'EUR', 'JPY', 'CHF'],
  },
  {
    theme: 'WASHINGTON',
    keywords: ['shutdown', 'veto', 'executive order', 'debt ceiling', 'impeach', 'supreme court', 'fed chair', 'congress passes', 'signs into law'],
    currencies: ['USD', 'XAU'],
  },
  {
    theme: 'CHINA_TAIWAN',
    keywords: ['china', 'chinese', 'taiwan', 'beijing', 'xi jinping'],
    currencies: ['AUD', 'NZD', 'JPY', 'USD'],
  },
];

/** Umbrales congelados el 10-nov-2026 (PRE-REG). El |Δ24h| de nivel es la Parte E y no se aplica aquí. */
export const POLYMARKET_MIN_VOLUME_USD = 250_000;
export const POLYMARKET_MIN_LIQUIDITY_USD = 25_000;
export const POLYMARKET_MAX_PER_THEME = 5;
export const POLYMARKET_HISTORY_DAYS = 8;
export const POLYMARKET_D24H_MS = 24 * 60 * 60 * 1000;
export const POLYMARKET_D24H_WINDOW_MS = 60 * 60 * 1000;
export const POLYMARKET_CADENCE_MS = 30 * 60 * 1000;
/** Misma espera creciente que el calendario en src/calendar.js. */
export const POLYMARKET_BACKOFF_START_MS = 15 * 60 * 1000;
export const POLYMARKET_BACKOFF_MAX_MS = 6 * 60 * 60 * 1000;

/**
 * Mercados que se descartan aunque el título encaje en un tema.
 * `fed-rates` y `fed-chair` no están: en Gamma también marcan la nominación de Fed Chair (WASHINGTON).
 */
export const POLYMARKET_GEO_EXCLUSIONS = {
  sportsTags: ['sports', 'sport', 'nba', 'nfl', 'mlb', 'nhl', 'soccer', 'football', 'basketball', 'ufc', 'mma', 'esports', 'f1', 'formula-1', 'tennis', 'golf', 'cricket', 'ucl', 'super-bowl', 'premier-league', 'nba-finals', 'nfl-gameday'],
  sportsPhrases: ['super bowl', 'world series', 'champions league', 'premier league', 'nba finals', 'stanley cup'],
  cryptoTags: ['crypto', 'bitcoin', 'ethereum', 'solana', 'dogecoin', 'nft', 'nfts', 'defi'],
  cryptoPhrases: ['bitcoin', 'ethereum', 'dogecoin', 'solana', 'crypto'],
  entertainmentTags: ['entertainment', 'pop-culture', 'popculture', 'movies', 'movie', 'music', 'celebrities', 'celebrity', 'oscars', 'oscar', 'tv', 'video-games'],
  entertainmentPhrases: ['oscar', 'grammy', 'box office', 'netflix'],
  centralBankTags: ['fomc', 'federal-reserve', 'central-bank', 'central-banks', 'interest-rates', 'monetary-policy'],
  centralBankPhrases: ['fed rate', 'rate cut', 'rate hike', 'fomc', 'federal funds', 'interest rate', 'policy rate', 'basis point', 'monetary policy', 'central bank', 'fed decision', 'fedwatch', 'bank of england', 'bank of japan', 'bank of canada', 'reserve bank'],
};

const US_EXACT = /\bUS\b/;
const US_DOTTED = /\bu\.s\.(?:a\b)?/i;
const USD_SHARED_STRONG = /\b(?:american|trump)\b/i;
const USD_OTHER_G8 = ['EUR', 'GBP', 'JPY', 'AUD', 'NZD', 'CAD', 'CHF'];

/**
 * RADAR-v5.1.1 (Sander, 11-nov-2026).
 * USD fuerte siempre. USD genérico solo si ninguna otra divisa G8 encajó.
 * «US» solo en mayúsculas. «U.S.» encaja con espacio, puntuación o fin detrás.
 * La misma función alimenta CCY_KEYWORDS e IRIS_CURRENCY_RULES.
 */
export function assignsUsd(text, strong, generic, rules) {
  // El Tesoro británico, el neozelandés o el australiano no son el de EE. UU.
  const s = String(text ?? '').replace(/\b(?:hm|uk|nz|new zealand|australian) treasury\b|\btreasury new zealand\b|\btreasury\.gov(?:t)?\.(?:au|nz)\b/gi, ' ');
  if (US_EXACT.test(s) || US_DOTTED.test(s) || USD_SHARED_STRONG.test(s) || strong.test(s)) return true;
  for (const ccy of USD_OTHER_G8) {
    if (rules?.[ccy]?.test(s)) return false;
  }
  return generic.test(s);
}

const CCY_USD_STRONG = /\b(usd|united states|dollar|greenback|fed\b|fomc|powell|treasury|jackson hole)\b/i;
const CCY_USD_GENERIC = /\b(payrolls?|nonfarm|cpi|pce|ism)\b/i;

export const CCY_KEYWORDS = {
  USD: {
    strong: CCY_USD_STRONG,
    generic: CCY_USD_GENERIC,
    test(text) {
      return assignsUsd(text, CCY_USD_STRONG, CCY_USD_GENERIC, CCY_KEYWORDS);
    },
  },
  EUR: /\b(eur\b|euro\b|eurozone|euro area|ecb|bce|lagarde|germany|bund|france|italy|portugal|portuguese|netherlands|dutch|belgium|belgian|austria|austrian|(?<!northern\s)ireland|(?<!northern\s)irish|greece|greek|finland|finnish|slovakia|slovak|slovenia|slovenian|lithuania|lithuanian|latvia|latvian|estonia|estonian|luxembourg|luxembourgish|malta|maltese|cyprus|cypriot|croatia|croatian)\b/i,
  GBP: /\b(gbp|sterling|pound|boe|bank of england|bailey|uk\b|britain|gilt|northern ireland)\b/i,
  JPY: /\b(jpy|yen\b|boj|bank of japan|ueda|japan(?!ese knot))\b/i,
  CHF: /\b(chf|franc|franken|snb|nationalbank|swiss|switzerland|schweiz(?:er(?:ische[nrs]?|in)?)?|seco|bfs|zurich|bern)\b/i,
  CAD: /\b(cad|loonie|boc|bank of canada|canada|macklem|oil sands)\b/i,
  AUD: /\b(aud|aussie|rba|australia|bullock)\b/i,
  NZD: /\b(nzd|kiwi|rbnz|new zealand|ocr|wellington|stats nz)\b/i,
};

export const DATA_DIR = process.env.RADARNEWS_DATA_DIR || '/var/lib/radarnews';
export const HOST = process.env.HOST || '127.0.0.1';
export const PORT = Number(process.env.PORT || 4700);
