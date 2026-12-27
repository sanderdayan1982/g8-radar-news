# RadarNews — Especificación del producto

> Terminal de noticias financieras que agrega las fuentes seleccionadas, clasifica cada titular y publica un mapa de riesgo de evento por divisa, sin puesto y sin dirección.

## 1. Visión

Un terminal privado (estilo Bloomberg simplificado, pensado para una mesa macro) que:

1. **Agrega** todos los titulares publicados por las 54 fuentes públicas (más FinancialJuice Elite v2.0, privada) seleccionadas (canales de breaking, feeds oficiales de bancos centrales y fuentes de análisis).
2. **Conserva en la cinta y notifica cada noticia nueva** sin descartes por impacto o divisa en la recepción; los filtros de relevancia macro/MMT se aplican únicamente a la capa de análisis.
3. **Clasifica cada titular** (ficha v6.0, lente MMT, categoría IRIS, impacto) con el motor determinista **Agente MMT**, según noticias, no precios, bajo Soft Currency Economics (Mosler / MMT).
4. **Publica un mapa de riesgo de evento** para USD, EUR, GBP, JPY, CHF, CAD, AUD, NZD y XAU. El mapa no ordena divisas y no asigna dirección.
5. **Sigue el calendario económico de la semana** y avisa de los datos de alto impacto.
6. **Alerta** al usuario de cada noticia nueva dentro de la app y mediante cola persistente Web Push — **nunca por email**.

El usuario no ve gráficos de precios como señal. Ve la cinta, el mapa de riesgo de evento, los pares y el calendario, y entiende qué riesgo de evento pesa sobre cada divisa. Prohibido “long”, “short”, “sesgo largo/corto”, “vía libre operativa”, “compra”, “vende”, “subirá”, “bajará” en cualquier texto generado.

**Retirada del ranking (10-nov-2026).** Decisión de Sander: el mapa de riesgo de evento sustituye al ranking de divisas. Salen del contrato `currency_ranking_mmt` y `g8_ranking`, y con ellos `score`, `rank`, `bias`, `impulse`, `structural` y las etiquetas de mesa Soporte / Presión. El clasificador de titulares se queda.

## 2. Universo de divisas

8 divisas, sin excepciones:

| Divisa | Banco central | Keywords base |
|--------|---------------|---------------|
| USD | Fed | dollar, fed, fomc, powell, treasury, payrolls |
| EUR | BCE | euro, ecb, lagarde, eurozone, germany… |
| GBP | BoE | pound, sterling, boe, bailey, uk |
| JPY | BoJ | yen, boj, ueda, japan |
| CHF | SNB | franc, snb, swiss |
| CAD | BoC | loonie, boc, canada |
| AUD | RBA | aussie, rba, australia |
| NZD | RBNZ | kiwi, rbnz, new zealand |

RADAR-v5.1.1 (Sander, 11-nov-2026). Una sola función asigna el USD en `CCY_KEYWORDS` y en `IRIS_CURRENCY_RULES`. El USD fuerte se asigna siempre: lo que ya estaba (usd, united states, dollar, greenback, dxy, fed, fomc, powell, treasury, ust, white house, jackson hole y los miembros del FOMC), más `US` solo en mayúsculas, `U.S.` con puntos (también ante espacio, puntuación o fin), `american` y `trump`. El USD genérico (`cpi`, `ppi`, `pce`, `ism`, `adp`, `jolts`, `nonfarm`, `nfp`, `payrolls`, `michigan`, `tariff`, cada uno solo donde ya estaba) asigna USD solo si el titular no encajó con EUR, GBP, JPY, AUD, NZD, CAD ni CHF. Los apellidos sueltos del léxico IRIS pasan a nombre completo: Brad Jones, Sarah Hunter, Christopher Kent, Antoine Martin, Alan Taylor, Philip Lane, Nicolas Vincent, Carolyn Rogers, John Williams, Karen Silk y Paul Conway.

RADAR-v5.1.2 (Sander, 11-nov-2026). Esos nombres completos admiten una inicial intermedia opcional: una letra, un punto opcional y un espacio entre el nombre y el apellido. «Philip Lane» y «Philip R. Lane» son EUR. «John Williams» y «John C. Williams» son USD. «Shane Jones» y «Hunter McMaster» siguen fuera de AUD. El límite de palabra se mantiene. Esos nombres no están en `CCY_KEYWORDS`.

RADAR-v5.1.3 (Sander, 11-nov-2026). El léxico EUR de `CCY_KEYWORDS` y de `IRIS_CURRENCY_RULES` añade, con los mismos tokens y con límite de palabra, los países de la zona euro que faltaban y su gentilicio: Portugal/Portuguese, Netherlands/Dutch, Belgium/Belgian, Austria/Austrian, Ireland/Irish, Greece/Greek, Finland/Finnish, Slovakia/Slovak, Slovenia/Slovenian, Lithuania/Lithuanian, Latvia/Latvian, Estonia/Estonian, Luxembourg/Luxembourgish, Malta/Maltese, Cyprus/Cypriot y Croatia/Croatian. «Austria» no entra en «Australia» ni «Malta» dentro de otra palabra. «Northern Ireland» es Reino Unido: Ireland e Irish no asignan EUR si van precedidos de Northern (`(?<!northern\s)`), y «northern ireland» asigna GBP en los dos léxicos. Holland no se añade: no había precedente en el léxico.

Una divisa **sin titulares propios** no hereda el riesgo de otra región. El puesto `rank: null` y la etiqueta N/D pertenecían al ranking retirado el 10-nov-2026.

## 3. Fuentes de noticias

Las fuentes que ya estaban en producción **no se quitan**.

### 3.1 Núcleo de breaking — activo

| Fuente | Tipo | Canal | Estado |
|--------|------|-------|--------|
| **FinancialJuice Elite v2.0** | breaking | Conector privado del VPS (sesión Elite de Sander, canal en tiempo real `ai:feed:elite`) → `/api/fj-elite` (solo el dueño, con contraseña) | Activo desde el 20-dic-2026 (T20DIC-FJ). Nunca entra en `/api/iris-feed`, `/api/radar-full` ni en el repo. Sustituye al espejo de Telegram no oficial, retirado. |

### 3.2 Oficiales G3/G8 ya activos

| Fuente | URL |
|--------|-----|
| **Fed** | federalreserve.gov/feeds/press_all.xml |
| **BCE** | ecb.europa.eu/rss/press.html |
| **BoE** | bankofengland.co.uk/rss/news |
| **BoJ** | boj.or.jp/en/rss/whatsnew.xml |
| **BoC** | bankofcanada.ca/content_type/press-releases/feed/ |
| **RBA** | rba.gov.au/rss/rss-cb-media-releases.xml |

### 3.3 Oficiales NZD (añadidos)

| # | Fuente | Para qué | Canal |
|---|--------|----------|-------|
| 1 | **RBNZ news** | OCR, MPS, FSR, MPC | https://www.rbnz.govt.nz/feeds/news |
| 2 | **Treasury / NZDM** | Emisión, PREFU, tenders (IRMA/NFA) | https://www.treasury.govt.nz/feeds/news |
| 3 | **Stats NZ** | CPI, labour, GDP | https://www.stats.govt.nz/news/ |

Filtro: fuera cyber, TSB, reclutamiento, visitas regionales. Dentro: OCR, MPS, tenders, CPI, employment, PREFU.

### 3.4 Oficiales CHF (añadidos)

| # | Fuente | Para qué | Canal |
|---|--------|----------|-------|
| 1 | **SNB** comunicados / mopo / discursos / ad hoc | El banco | https://www.snb.ch/public/rss/en/pressrel · `/mopo` · `/speeches` · `/adhoc` |
| 2 | **SNB Bills** | Canal operacional Mosler | https://www.snb.ch/public/rss/en/snbbbills |
| 3 | **SNB ciclo** | Economía real | https://www.snb.ch/public/rss/en/buscycletrends |
| 4 | **SECO** | PIB, mercado laboral, previsiones | https://www.seco.admin.ch/en/press-releases |
| 5 | **BIS** press + discursos de bancos centrales | Contexto G8 / CHF | bis.org/doclist/all_pressrels.rss · cbspeeches.rss |

Filtro: fuera premios (Carl Menger), reclutamiento, divulgación. Dentro: assessment, BOP, profit distribution, speeches de política.

### 3.5 Agencias y análisis

| Fuente | Canal |
|--------|-------|
| **InvestingLive** | `t.me/s/InvestingLiveNews` |
| **Financial Times** | RSS global-economy, markets, currencies |
| **Negocios TV** | `t.me/s/negociostv` (solo G8/macro/geo; se descarta política doméstica ES sin divisa) |
| **Brújula de Mercados** | Telegram público `t.me/s/BrujulaDeMercados` (confirmado). Slug override: `RADARNEWS_BURBUJA_CHANNEL`. Si el canal lleva más de 3 días sin un mensaje nuevo, se completa con el RSS oficial `https://www.brujulademercados.net/rss/`. |

### 3.5.1 Prensa NZD, CHF y AUD (v5.1 Parte C)

Mismo patrón que los Tesoros por Google News RSS (`news.google.com/rss/search`), tipo `agencia`, frescura 3 días (`when:3d` en la consulta y ventana de 72 h del tipo agencia). Consultas en inglés, tal cual:

| id | Divisa | Consulta |
|---|---|---|
| `nz-press` | NZD | `RBNZ OR "Reserve Bank of New Zealand" OR "Anna Breman" OR "official cash rate" New Zealand when:3d` |
| `ch-press` | CHF | `SNB OR "Swiss National Bank" OR Schlegel OR Tschudin OR "Swiss franc" when:3d` |
| `au-press` | AUD | `RBA OR "Reserve Bank of Australia" OR Bullock OR Hauser OR "cash rate" Australia when:3d` |

Edición Google News: NZ `hl=en-NZ&gl=NZ&ceid=NZ:en`, AU `hl=en-AU&gl=AU&ceid=AU:en`, CH `hl=en-US&gl=CH&ceid=CH:en` (inglés, edición suiza; el resto del patrón es el de los Tesoros).

**RNZ negocios (añadida).** `rnz-business`, tipo `agencia`, divisa NZD, `https://www.rnz.co.nz/rss/business.xml`. El índice oficial `https://www.rnz.co.nz/rss` enlaza `/rss/business.xml`. Comprobado el 10-nov-2026 a las 20:18 UTC: HTTP 200, `content-type: application/xml`, 14 ítems parseados, todos con `published_at` dentro de 7 días. El más reciente es `2026-11-10T20:01:37Z` (`Wed, 11 Nov 2026 09:01:37 +1300`, antigüedad 0,29 h). Titulares de esa ventana: «Emergency services strike could affect 'tens of thousands' of travellers - Auckland Airport» (`2026-11-10T18:48:42Z`, coincide con Auckland) y «Retail spending subdued ahead of holiday season» (`2026-11-09T23:26:02Z`). El 20-dic-2026 el mismo URL seguía publicando 13 ítems; en varios ciclos el RSS respondió HTTP 200 con 0 titulares. Si eso ocurre se reintenta una vez y, si sigue vacío, se usa el fallback `site:rnz.co.nz/news/business when:3d`. No se inventan titulares si ambas vías vienen vacías.

**Japan MoF.** `jp-mof` pasa al RSS oficial en inglés `https://www.mof.go.jp/english/news.rss` (enlazado desde `https://www.mof.go.jp/english/about_mof/rss/index.html`). La consulta Google News anterior (`site:mof.go.jp OR "Ministry of Finance" Japan yen OR JGB OR intervention when:14d`) devolvió un solo ítem del 8-dic-2026 mientras el MoF publicó subastas JGB el 16, 17 y 18-dic-2026. Fallback: `site:mof.go.jp when:14d`.

**SNB Bills en la función live.** El RSS `snbbbills` puede responder HTTP 500 o vacío. El PDF oficial (~450 KB) tarda más que el presupuesto live de 700 ms por fuente. `snb-bills` usa un mínimo de 8000 ms para descargar y parsear el PDF. El bundle esbuild de Netlify no puede cargar `@napi-rs/canvas` ni `pdf.worker.mjs` junto a la función, así que el parser instala un `DOMMatrix` mínimo y precarga el worker de `pdfjs-dist` antes de leer el PDF; sin eso la función live falla con `DOMMatrix is not defined` o no encuentra el worker.

**Brújula / Burbuja de Mercados (20-dic-2026).** El canal Telegram `t.me/s/BrujulaDeMercados` responde HTTP 200 y el parser lee 19 mensajes con texto. El último mensaje con texto es `2026-12-06T10:37:35Z` («Quien ha hecho esta obra de arte??»). El mensaje siguiente, `2026-12-06T10:37:36Z`, es un vídeo sin pie ni título: no se inventa un titular. El RSS del sitio `https://www.brujulademercados.net/rss/` publica después «La historia Oculta de la Reserva Federal (2019)» (`2026-12-09T12:09:10Z`). El canal de YouTube `@BrujuladeMercadosyBolsa` muestra ese mismo vídeo como «The Hidden History of the Federal Reserve (2019)» hace 10 días. El podcast oficial (`https://anchor.fm/s/416f8f38/podcast/rss`) tiene como último episodio el 27-nov-2026. No hay un fallo de URL ni de parser en Telegram: el canal no ha publicado un mensaje con texto después del 6-dic-2026.

**swissinfo economía (omitida).** No responde HTTP 200 con un titular. El 10-nov-2026: `https://www.swissinfo.ch/eng/topic/economy/feed/`, `https://www.swissinfo.ch/eng/economy/rss` (redirige a `/eng/economy/feed/`), `https://www.swissinfo.ch/eng/feed/` y los feeds de tema en alemán, francés y español responden HTTP 410 con «No feed available». La ruta antigua `https://www.swissinfo.ch/service/eng/rssxml/economy/rss.xml` responde HTTP 400. `https://www.swissinfo.ch/eng/economy.rss` responde HTTP 404. La página `https://www.swissinfo.ch/eng/topic/economy/` (HTTP 200) no publica `application/rss+xml`. No se añade.

Ninguna fuente de la lista del §3.7 entra en esta parte.

### 3.5.2 Fuentes por divisa (lote 2, 27-dic-2026)

Reglas completas en `docs/LOTE2_REGLAS.md`. La columna `updaterOnly` marca las que solo lee el actualizador; la página enseña su última lectura.

| Divisa | Fuentes nuevas o cambiadas |
|---|---|
| USD | `us-treasury` (home.treasury.gov), `census`, `bea`, `fed-speeches` |
| EUR | `ecb-stats`, `insee` |
| GBP | `uk-ons-hmt` (ons.gov.uk), `hm-treasury`, `boe-speeches`, `bbc` |
| CAD | `statcan`, `finance-canada`, `cbc` |
| AUD | `abc-au`, `smh` |
| NZD | `nz-press` (interest.co.nz), `nz-herald`, `businessdesk` |
| CHF | `snb-all`, `snb-deposits`, `ch-cpi`, `ch-press` (cash.ch), `nzz`, `srf` |

### 3.6 Calendario

| Fuente | Canal |
|--------|-------|
| **ForexFactory** | `nfs.faireconomy.media/ff_calendar_thisweek.json` — semana en curso, 8 divisas, cada hora vía el ciclo de 5 min. |

### 3.7 Descartadas (no reintentar)

DeItaone, FirstSquawk, ZeroHedge (fake), Reuters vía Google News, WSJ congelado, Bloomberg.com (ToS), Truth Social directo (sin credenciales; llega por FJ), MarketWatch, FXStreet, Investing.com, Cinco Días.

### 3.8 Polymarket geopolítico y Washington (v5.1 Parte D)

Gamma público (`https://gamma-api.polymarket.com`), sin clave y sin coste. No es una fuente de titulares: no entra en las 35 ni en la salud. No hay FedWatch ni probabilidades de bancos centrales. Cadencia 30 min, con la misma espera creciente que el calendario. Si Gamma falla, el bloque sale `STALE` con la hora del último éxito y sin datos inventados.

## 4. Pipeline de ingesta (`refreshFeed`)

1. Descarga en paralelo, timeout 15 s.
2. Parsea RSS / Telegram público / HTML de comunicados.
3. Frescura: 3 días breaking/agencias, 30 días oficiales.
4. Relevancia: oficiales solo política monetaria/mercado; breaking si divisa, dato o BREAKING real.
5. Enriquece: divisas, impacto 1–5, categoría, ACTUAL/FORECAST/PREVIOUS, z-score heurístico.
6. Enlaza calendario ±18 h por **familia y lugar** (PMI manufacturing ≠ services; French ≠ German). El `actual` se guarda por `id` de evento y **sobrevive** a un refresh de ForexFactory vacío o a un reinicio.
7. Deduplica por fingerprint canónico: HTTP=HTTPS; Telegram canal = mensaje (`t.me/canal/id` gana); InvestingLive por path del artículo. Un aviso de defensa civil no asigna USD/JPY/CHF; Hormuz/ataque sí.
8. Cuenta por ciclo: `pulled` (titulares descargados) e `inserted` (nuevos frente a la ventana previa).
9. Alertas de titulares nuevos (≤12 h) impacto ≥4 (o geo ≥3). Una publicación de datos = una alerta por divisa y 15 min.
10. Informe de salud por fuente **sin maquillaje**: un fallo se publica como fallo (`error`, `empty_feed`); en la función serverless, una consulta que no responde se etiqueta `cached` si `last_check_at` de `radar_status.json` tiene como máximo 15 minutos y la fuente no está en `failing_sources`, y `error` si está en `failing_sources`, si el latido pasa de 15 minutos o si el latido falta o no se puede leer. Una consulta que sí responde se etiqueta `live`. Se conservan `last_success_at` y `consecutive_failures`.

Frecuencia: GitHub retrasa o salta los cron de 5 min, así que un disparador horario (más uno de respaldo a la media hora) arranca un trabajo de ~57 min que sincroniza con su propio reloj: cada 5 min y cada 60 s si hay un evento High a ±15 min (`scripts/sync_loop.sh`). El workflow hace checkout de `main`. Cada ciclo, antes de generar datos, hace `git fetch origin main` y `git reset --hard origin/main`, así que parte del último `main` publicado (incluido `radar_store.json`) y no del commit que disparó el job. Si el `pull --rebase` o el `push` fallan en los tres intentos, aborta el rebase si había uno, vuelve a hacer fetch y `git reset --hard origin/main`: ese ciclo se pierde, no queda un rebase ni un merge a medias, y el siguiente regenera los datos. El mensaje del commit sigue siendo `chore(feed): sync radar news [skip netlify]`. La cadencia y el presupuesto de 57 min no cambian. La concurrencia impide dos bucles a la vez. Cada bucle que termina sin errores lanza el siguiente (`workflow_dispatch`), porque GitHub dejó de disparar los cron durante 4 h el 8-nov-2026; los cron quedan como reinicio si la cadena se rompe. `public/data/radar_status.json` se publica en cada ejecución (`last_check_at`) para que la antigüedad sea visible aunque el feed completo no se reescriba. La función live mide con ese latido una consulta que no responde. El feed completo se publica si hay titulares nuevos, si cambia el calendario (consenso/dato real) o si cambia el estado de una fuente.

## 5. Clasificación — Mosler / Soft Currency Economics

**Marco interpretativo declarado:** un único motor determinista Agente MMT interpreta los titulares con reglas Mosler / Soft Currency Economics (ficha, lente, categoría, impacto). Esa capa no ordena divisas. La salida publicada por divisa es el mapa de riesgo de evento: `ALTO`, `MEDIO` o `BAJO`, en orden fijo, sin puntuación y sin dirección. Los umbrales están congelados en el pre-registro del 10-nov-2026 y esta parte no los cambia. `empirical: false` sigue siendo cierto para la sombra histórica, que no se ejecuta en el colector ni en la función live. `llm_calls` sigue en 0.

Canales: `DATA_REAL`, `RELATIVE_PRICE`, `POLICY_PRICE`, `FISCAL_NFA`, `RISK_GEO`, `TRADE_EXTERNAL`, `OPERATIONAL`. No se ejecuta Gemini ni existe consenso entre motores.

Reglas Mosler:

1. Solo titulares aportados. Prohibido arrastre regional.
2. **CPI alto + economía débil/insostenible no es soporte** (canal precio relativo; techo 0 en ese catalizador).
3. El overnight es el **precio** del dinero. Un hike en cost-push **no suma**.
4. El déficit no financia gasto; la emisión drena reservas (IRMA). Déficit/downgrade de un **emisor soberano** (USD, JPY, GBP, CAD, AUD, NZD, CHF) **no es presión automática**. El **EUR es usuario de moneda** (v4.0): la tensión de déficit periférico activa B12 EUR_FRAG y sí puede presionar.
5. Interés sobre pasivos públicos = ingreso del no-gobierno.
6. Sin evidencia de evento, el nivel es `BAJO`. El silencio por sí solo no sube el nivel.
7. Las razones del mapa son frases cortas en español, sin dirección. Máximo las que dispare la regla; no hay puesto.
8. Retirado el 10-nov-2026 (decisión de Sander): la escala numérica, `bias`, el impulso, el estructural y las etiquetas Soporte / Presión. Ya no se publican.
9. Retirado con el ranking: structural de 72 h e impulse de 3 h como filas de la divisa.
10. El refugio severo sigue siendo una regla del lente de titulares, no un orden de divisas.

El mapa no desempata ni ordena. El orden de las nueve filas es fijo aunque cambien los niveles.

## 6. Interfaz

Grafito, Inter + JetBrains Mono. En el mapa, BAJO es gris, MEDIO es ámbar y ALTO es rojo. PWA: Mac Dock, iPhone/iPad Home Screen. Push VAPID a **todos** los dispositivos a la vez, badge de no leídas. HTTPS público con sesión de acceso; no se necesita VPN. El servidor de producción es la función Netlify; `src/server.js` no está en ese camino (ver §8).

La cinta usa la **fecha de publicación del comunicado** (RSS, URL o `meta-info` de SECO), no la de captura. Un FOMC del 16-sep o un forecast SECO del 17-sep no se rejuvenece al reescrapear el 24-oct. Tooltip: publicado vs capturado cuando diferencian > 2 h.

Cruces sin cotización muestran **sin precio**. La coincidencia precio-narrativa se llama **Alineado con spot**, no “Flujo confirmado”.

Si la cobertura de actuals en vivo cae por debajo del 50 % (≥ 4 eventos con consenso), la UI muestra **datos degradados**: fuentes operativas ≠ integridad de la información.

Columna central: «Mapa de riesgo de evento». Nueve tarjetas en orden fijo (USD, EUR, GBP, JPY, CHF, CAD, AUD, NZD, XAU), con el candado y las razones. Pestaña «Pares» con los 29 (28 pares + XAUUSD) en el orden fijo del contrato. Panel «Geopolítica (Polymarket)» con la probabilidad y el Δ24h. Si el payload no trae `risk_map`, la columna muestra el texto «mapa no disponible» y no recupera el ranking. No hay flechas de puesto ni la palabra Soporte / Presión.

## 7. Alertas

Solo in-app + push. Sin correo. Breaking, dato, agenda −15 min High, cambio de ranking/régimen **con evidencia**. Cada noticia nueva elegible genera entregas independientes por dispositivo. Cola persistente con reintentos; HTTP 2xx del proveedor significa aceptación, no visualización. La visualización se registra mediante recibo firmado del service worker; el sonido depende del sistema operativo.

## 8. Despliegue

**Producción actual (serverless, coste cero):** Netlify sirve `public/` y la función `radar_live`; GitHub Actions ejecuta `scripts/sync_feeds.mjs` y publica los JSON con `[skip netlify]`. El `ignore` de `netlify.toml` llama a `scripts/netlify_ignore.sh`: sale 0 solo si el diff respecto al último deploy publicado está vacío o solo toca `public/data/`. Si `$CACHED_COMMIT_REF` falta o no se puede resolver, sale 1 y publica. Antes de publicar, el workflow pasa las pruebas del motor y de los contratos; si fallan, no se publica (fallo cerrado) y `radar_status.json` deja de avanzar. `/api/refresh` está limitado a una actualización forzada por minuto.

**Limitaciones conocidas del modo serverless:** no hay envío Web Push (solo existe en el servidor Node descrito abajo); no hay sesión de acceso (el repositorio y los datos son públicos).

**`src/server.js` es legado y está fuera de producción (10-nov-2026).** No está cableado a Netlify ni al ciclo de Actions. No se borra: las pruebas de la cola push importan `processPushQueue` y `dispatchAlertsNow`. Esas pruebas no leen un ranking del servidor. El archivo no publica el contrato `iris-g8-feed/v3-risk`.

**Despliegue alternativo (servidor propio, no activo):**

Node.js 22+ con `node:sqlite`, systemd, SQLite WAL. Código `/opt/radarnews/app`, datos `/var/lib/radarnews`. HTTPS público existente y login de aplicación. Conservar `settings.json` (VAPID), base de datos y claves de sesión. Copia consistente antes de desplegar; procedimiento en DEPLOY.md. Los cuatro dispositivos se registran por separado. Ese camino no es el de producción y esta parte no lo vuelve a conectar.

## 9. Decisiones inquebrantables

1. Narrativa, no precios como señal.
2. Solo fuentes vivas.
3. Sin medios populares.
4. Alertas estrictas; email prohibido.
5. Deduplicación.
6. UI en español; titulares en idioma original.
7. Mosler: CPI+debilidad ≠ soporte.
8. Sin lenguaje de ejecución (“long”, “short”, “sesgo largo/corto”, “vía libre operativa”, “compra”, “vende”, “subirá”, “bajará”).


## Contrato de retención (v5.1 Parte A)

La memoria y la presentación van separadas. Constantes congeladas el 10-nov-2026: 72 h para breaking y agencia, 45 días para fuentes oficiales, tope de memoria 5.000, tope del feed IRIS 3.000.

- `public/data/radar_store.json` (`schema: radar-store/v1`) guarda todos los titulares deduplicados dentro de su ventana. `scripts/sync_feeds.mjs` lo reutiliza como `existingItems`. La cinta `news` de `radar_news_full.json` sigue en 300 y no es memoria: usarla recortaba la ventana real a unas 12 h.
- Si la memoria supera 5.000, salen primero los breaking más antiguos y después el resto de no oficiales. Un oficial dentro de su ventana no se elimina; si los oficiales solos superan el tope, la lista puede pasarse de 5.000. El feed IRIS (`items`) publica la misma ventana con tope 3.000 y la misma regla.
- `coverage` en el feed, por divisa y en este orden (USD, EUR, GBP, JPY, CHF, CAD, AUD, NZD, XAU): `count_72h`, `count_official_45d` (oficiales de los 45 días; un oficial de las últimas 72 h cuenta en los dos), `last_item_at`, `hours_since_last` (horas naturales, un decimal) y `hours_since_last_business` (sin sábados ni domingos UTC; los festivos sí cuentan). Las horas del JSON comprometido se refrescan cuando el ciclo reescribe el feed; la función live las recalcula en cada petición.
- `silence` (v5.1 Parte C, umbral congelado ≥ 12 h hábiles): en USD, EUR, GBP, JPY, CHF, CAD, AUD y NZD, `silence: true` cuando `hours_since_last_business` ≥ 12 (el valor ya redondeado a un decimal) o cuando no hay ningún titular (`hours_since_last_business` null). Con 11,9 h queda en `false`. Un hueco de fin de semana no cuenta: el sábado y el domingo UTC se excluyen igual que en `hours_since_last_business`. XAU no lleva el campo. La bandera no bloquea y no cambia `lock_level`. Por sí sola no sube el nivel. Si coincide con un evento activo (`lock_level` distinto de `NINGUNO`), el mapa sube un nivel y anota la razón «silencio con evento».

## Contrato de candados (v5.1 Parte B)

Cada evento High o de banco central de la agenda recibe `lock_class` y `lock_level`. Las clases se evalúan en este orden y gana la primera que encaja, sin distinguir mayúsculas. Constantes congeladas el 10-nov-2026: ventana activa 48 h, POST-EVENTO 24 h, retirar limitadas 2 h antes de un DISCURSO.

| lock_class | Regla sobre el título | lock_level | Ventana activa |
|---|---|---|---|
| `DECISION_BC` | federal funds rate, fomc statement, official bank rate, bank rate votes, main refinancing rate, deposit facility rate, monetary policy statement, official cash rate, cash rate, overnight rate, policy rate, rate statement, rate decision, monetary policy assessment, press conference | `TOTAL` | 0 < horas ≤ 48 |
| `PRESUPUESTO` | budget, fiscal statement, spending review, fiscal update, prefu | `TOTAL` | 0 < horas ≤ 48 |
| `DISCURSO` | `\bspeaks\b`, testifies, testimony. High o Medium bloquean; Low o sin impacto no | High o Medium: `NO_AMPLIAR` (`retirar_limitadas: true` si horas ≤ 2). Low o sin impacto: clase `DISCURSO`, nivel `NINGUNO`, `retirar_limitadas: false` | 0 < horas ≤ 48, y solo si el impacto es High o Medium |
| `TIER1_DATO` | cpi, hicp, inflation rate, non-farm, nonfarm, employment change, unemployment rate, gdp, retail sales, pce (solo impacto High) | `TIER1` | 0 < horas ≤ 48 |
| `OTRO_HIGH` | cualquier otro evento High | `AVISO` | 0 < horas ≤ 48 |

Un `DISCURSO` de impacto Low, o sin impacto, sigue en la agenda con `lock_class: "DISCURSO"` y no entra en el `lock_level` de la divisa. `DECISION_BC` y `PRESUPUESTO` no dependen del impacto. Severidad: `TOTAL` > `TIER1` > `NO_AMPLIAR` > `AVISO` > `NINGUNO`. Fuera de la ventana el nivel es `NINGUNO` y la clase reconocida se conserva. Cuando el evento ya ocurrió, el candado termina y `✓ POST-EVENTO` muestra Act/Est/Prev durante 24 h. Un actual puede seguir en la lista de agenda hasta 48 h después (retención del 4-nov); entre 24 h y 48 h el evento sigue en la lista con Act/Est/Prev y `window_status` null. Por divisa, `lock_level` es el evento activo más severo y `lock_events` lista `lock_class`, `title`, `time` y `hours_until`. `TIER1` no decide solo: CIRO lo cruza con el posicionamiento que aporta ARGOS.

`agenda_window` lleva `lock_class`, `lock_level` y `retirar_limitadas`. `window_status` de un evento activo es el nivel (`TOTAL`, `TIER1`, `NO_AMPLIAR`, `AVISO`); dentro de las 24 h posteriores es `✓ POST-EVENTO`; el resto queda en null. El mapa publica, por divisa, `lock_level`, `lock_events` y `retirar_limitadas`. La sincronización y `netlify/functions/radar_live.mjs` usan el mismo `buildAgendaWindow`. El esquema del feed es el contrato v3-risk de más abajo, no `iris-g8-feed/v2-mmt-v4.0`.

## Contrato IRIS (`iris-g8-feed/v3-risk`, v5.1 Parte F)

`public/data/iris_g8_feed.json` (lo escribe el colector en `scripts/sync_feeds.mjs`) y `/api/iris-feed` publican exactamente estos campos, en este orden:

`schema_version` (`"iris-g8-feed/v3-risk"`), `version`, `engine_version`, `llm_calls` (0), `generated_at`, `health`, `coverage`, `risk_map`, `pair_risk`, `agenda_window`, `polymarket_geo`, `execution_windows`, `items`.

No entran `currency_ranking_mmt`, `g8_ranking`, `news`, `score`, `rank`, `bias`, `impulse` ni `structural`. `risk_map` son las 9 divisas en orden fijo, nunca ordenadas por nivel. `pair_risk` son los 29 pares en orden fijo. `agenda_window` incluye `lock_class` y `lock_level`.

### Ventanas de ejecución (FLUJOS-01, Sander, 12-nov-2026)

`execution_windows` es un campo nuevo del mismo contrato. Va después de `polymarket_geo` y antes de `items`. No sustituye ningún campo anterior. `llm_calls` sigue en 0. Es una compuerta de timing: no da dirección.

Zona `Africa/Malabo` (WAT, UTC+1 fijo). El bloque trae el día de análisis (fecha civil WAT de `generated_at`) y el siguiente día hábil. Sesión hábil: lunes a viernes que no está en la tabla de Tokio, ni en la de Londres, ni en la de Nueva York. Años tabulados: 2026 y 2027. Fuera de esa tabla el valor es `UNAVAILABLE`. No se reutiliza `fixingCalendar.js`.

| Campo | Regla |
|---|---|
| `eom` | `true` si la fecha es la última sesión hábil del mes |
| `qend_window` | marzo, junio, septiembre y diciembre: `true` si la fecha es una de las últimas 10 sesiones hábiles |
| `yend_window` | diciembre: esas mismas últimas 10 sesiones hábiles |
| `gotobi` | días 5, 10, 15, 20, 25 y el último de calendario; si cae en fin de semana o festivo de Tokio, el hábil anterior de Tokio |
| `fix_tokyo` | 09:55 `Asia/Tokyo` en WAT, con `gotobi` `true` o `false` |
| `fix_london` | 16:00 `Europe/London` en WAT |
| `nyc_cut` | 10:00 `America/New_York` en WAT |
| `blocked_entry` | si el día es `gotobi`, `eom`, `qend_window` o `yend_window`, la hora WAT previa a `fix_tokyo` y la previa a `fix_london` |

Tokio: Cabinet Office / NAOJ, más el cierre bancario de fin de año (RELOJES-01 C1, Sander, 15-nov-2026): 2026-12-31, 2027-01-02, 2027-01-03 y 2027-12-31. El 1-ene ya estaba. 2028-01-02 y 2028-01-03 quedan fuera de la tabla. Londres: bank holidays de Inglaterra y Gales (GOV.UK). Nueva York: festivos federales observados (OPM). La cabecera muestra una línea con la misma regla, por ejemplo «⏱ Fin de trimestre T-7 · gotobi mañana».

FAMILIAS-01 A (Sander, 15-nov-2026), diseño REVISION_TRIPLE §3.A. Cada día del bloque suma cinco campos SHADOW: `fx_roll`, `imm`, `opex`, `fiscal_jp` y `fiscal_us`. No entran en `blocked_entry` y no cambian `eom`, `gotobi`, las ventanas ni los fixings. `fx_roll` toma `start`, `end` y `active` de `fut_roll_window` en `CME_FXVOL_shadow.json` (g8-macro-pipeline, `scripts/cme_fxvol_shadow.py`). El escritor del feed descarga ese JSON (raw de GitHub) y lo pasa al bloque; si la descarga falla, esos tres campos quedan `UNAVAILABLE`. El `active` del productor se conserva. El estado `BEFORE` / `INSIDE` / `AFTER` se recalcula sobre esas fechas, sin mover la ventana. `imm` se lee de `fut_roll_window.imm` cuando viene; si no está, `UNAVAILABLE` (el productor de hoy no escribe el tercer miércoles). `opex` es `exp1` por divisa, sin fundir fechas, con el más temprano como resumen. `exp1` es el vencimiento del modelo (DTE >= 7), no todos los vencimientos. `fiscal_jp` es 1-abr → 31-mar y `fiscal_us` es 1-oct → 30-sep, por regla. Las fechas US 15-abr, 15-jun, 15-sep, 15-dic y 15-ene llevan `scope` `BASELINE` (efecto TGA/reservas). Documento ausente o con `generated_utc` a más de 72 h del instante: `UNAVAILABLE` y null. No se rellena un hueco.

`health` es el bloque de hoy: `sources_active`, `sources_live`, `sources_cached`, `sources_total`, `sources_empty`, `sources_error`, `agenda_events_count` y `status`. En `/api/iris-feed` el mismo objeto añade `base_source` y `base_published_at` (Parte C-bis). Esos dos no son campos sueltos del feed: van dentro de `health`. `/api/health` y `/api/radar-full` siguen publicándolos también en la raíz de su propia respuesta.

## Lote 1 «Nada falso» (27-dic-2026)

Reglas completas en `docs/LOTE1_REGLAS.md`. Mandan sobre cualquier apartado anterior que diga otra cosa: cifras solo con prueba RM-1, agenda con cuatro estados, `NO_CONFIRMADO` en `risk_level` cuando la agenda no cubre las próximas 48 h, decisiones de los ocho bancos centrales desde sus calendarios oficiales, intervención solo si habla de comprar o vender divisa, SURP con 12 publicaciones propias y página en inglés. `CLEAN` exige agenda confirmada.

## Contrato de salud IRIS
`iris_g8_feed.json` y `/api/health` publican `health`: `sources_active` (vivas + copia de la última sincronización), `sources_live`, `sources_cached`, `sources_total`, `sources_empty`, `sources_error`, `agenda_events_count` y `status`: `CLEAN` si no hay errores ni fuentes vacías, `DEGRADED` si al menos el 80 % están activas, `CRITICAL` por debajo y `UNKNOWN` sin fuentes. `sources_total` es el número de fuentes configuradas: 35 desde la Parte C (31 anteriores, más `nz-press`, `ch-press`, `au-press` y `rnz-business`). Las reglas CLEAN / DEGRADED / CRITICAL no cambian: `cached` cuenta como activa. `public/data/radar_status.json` es el latido de cada ciclo (`last_check_at`) y publica `failing_sources`: objetos con el `id` de cada fuente que no quedó `ok`. La función live usa ese latido y esa lista para `cached` / `error`.

### Base en vivo (v5.1 Parte C-bis)

`netlify/functions/radar_live.mjs` usa como base la última publicación de Actions en GitHub Raw (`main`, `public/data/radar_news_full.json`; los titulares, `public/data/radar_store.json`). El JSON empaquetado en el despliegue solo entra si esa descarga falla. `/api/iris-feed`, `/api/health` y `/api/radar-full` publican `base_source` (`actions_raw` o `bundle`) y `base_published_at` (`generated_at` de ese archivo, o `last_sync.finished_at` si no hay `generated_at`).

Desde el lote 2 v7.1 (R70-01), `cached` exige además una fila de esa fuente en el archivo publicado, con la misma dirección y una lectura buena.

La antigüedad de una consulta que falla o agota el tiempo se mide con `last_check_at` de `radar_status.json` (GitHub Raw, `public/data/radar_status.json`), publicado en cada ciclo aunque `radar_news_full.json` no se reescriba. La función lo descarga igual que el feed, con el mismo plazo y en paralelo, dentro de ese presupuesto. Sale `cached` si `now - last_check_at` es como máximo 15 minutos (el instante de 15:00 incluido) y el `id` de la fuente no está en `failing_sources`. Sale `error` si ese `id` está en `failing_sources`, si el latido pasa de 15 minutos (15:01 ya no), o si `radar_status.json` falta, no se puede leer o no trae `last_check_at` (fallo cerrado). Cada entrada de `failing_sources` es un objeto con `id`, el mismo id de la fuente. El `status` de `radar_news_full.json` no decide esta etiqueta, y `last_success_at` solo cuenta como prueba de que hubo lectura, no por su antigüedad: un feed completo de hace horas, de noche o de fin de semana, sigue en `cached` mientras el latido esté fresco y la fuente no esté en `failing_sources`. Una consulta que responde sale `live`. Los titulares de la base siguen saliendo de esa publicación de Actions (`base_source` `actions_raw`). Una respuesta HTTP con cero titulares sigue en `empty_feed`. Si la fuente tiene URL de reserva y las dos agotan el tiempo, el colector deja `empty_feed` sin código HTTP: la función lo cuenta como fallo, no como feed vacío. La ventana por fuente no cambia: 700 ms cuando la base trae titulares y 3800 ms si llega vacía. `sources_live` cuenta las filas `live`. `sources_ok` cuenta esas mismas filas.

## Contrato Polymarket geopolítico (v5.1 Parte D)

Tabla fija en `src/config.js`, sin dirección. La palabra clave se busca en el título del evento, sin distinguir mayúsculas, desde el inicio de una palabra (`\b` + palabra). Así «nato» no entra dentro de «senator». `RUSIA_UCRANIA` no lleva «ceasefire»: un alto el fuego entra en ese tema solo si el título trae russia, ukraine, putin, zelensky o nato. Las de varias palabras («trade deal», «strike on», «section 232») también empiezan en un límite de palabra. La tabla añade «iranian» e «israeli» en `IRAN_ORIENTE_MEDIO` y «chinese» en `CHINA_TAIWAN`. Constantes congeladas el 10-nov-2026: volumen total ≥ 250.000 USD, liquidez ≥ 25.000 USD, máximo 5 por tema por volumen, historia 8 días. Los umbrales de |Δ24h| (10 puntos y 5 puntos) son de la Parte E y este bloque no asigna nivel, puesto ni dirección.

| theme | Palabras clave | Divisas expuestas |
|---|---|---|
| `IRAN_ORIENTE_MEDIO` | iran, iranian, israel, israeli, hormuz, houthi, gaza, saudi, strike on | USD, CHF, JPY, CAD, EUR, XAU |
| `RUSIA_UCRANIA` | russia, ukraine, putin, zelensky, nato | EUR, CHF, GBP, XAU |
| `ARANCELES_COMERCIO` | tariff, trade deal, trade war, usmca, section 232, section 301 | CAD, AUD, NZD, EUR, JPY, CHF |
| `WASHINGTON` | shutdown, veto, executive order, debt ceiling, impeach, supreme court, fed chair, congress passes, signs into law | USD, XAU |
| `CHINA_TAIWAN` | china, chinese, taiwan, beijing, xi jinping | AUD, NZD, JPY, USD |

Entran eventos abiertos (`closed` false, no archivados, `active` distinto de false) que pasan el volumen y la liquidez del evento. El reloj es el `now` del ciclo. Se salta un mercado cuya `end_date` publicada (`endDate` del mercado, o la del evento si el mercado no trae una) es anterior a ese instante; el instante igual se queda (`end_date < now`). Si `end_date` falta o no se puede leer, el mercado se queda: el selector ya lo publicaba con `null` o con el texto crudo y no había otra regla. Cada evento publica una fila: el mercado abierto de mayor volumen que no esté vencido, su pregunta y la probabilidad Yes en escala 0–100 (dos decimales). `ARANCELES_COMERCIO` exige, además de la palabra clave en el título, que el título del evento o la pregunta nombren a Estados Unidos y a una contraparte. Estados Unidos: `US`, `U.S.` (también `U.S.A.`), `USA`, `United States`, `America`, `American`, `Americans`, y `Trump` (por tanto `Trump administration`). Orden de Sander, 11-nov-2026: `Trump` cuenta como Estados Unidos en este requisito de `ARANCELES_COMERCIO`. RADAR-v5.1.1 (Sander, 11-nov-2026): `Trump` también asigna USD en `CCY_KEYWORDS` y en el léxico de `irisCollector`. Contraparte, en el texto inglés del mercado: una economía del bloque distinta de Estados Unidos (`eurozone`, `EU`, `European Union`, `euro area`; `Germany`/`German`, `France`/`French`, `Italy`/`Italian`, `Spain`/`Spanish` y el resto de la eurozona a 2026: `Austria`, `Belgium`/`Belgian`, `Bulgaria`/`Bulgarian`, `Croatia`/`Croatian`, `Cyprus`, `Estonia`, `Finland`/`Finnish`, `Greece`/`Greek`, `Ireland`/`Irish`, `Latvia`, `Lithuania`, `Luxembourg`, `Malta`/`Maltese`, `Netherlands`/`Dutch`, `Portugal`/`Portuguese`, `Slovakia`/`Slovak`, `Slovenia`/`Slovenian`), `UK` / `U.K.` / `Britain` / `British` / `United Kingdom`, `Japan`/`Japanese`, `Switzerland`/`Swiss`, `Canada`/`Canadian`, `Australia`/`Australian`, `New Zealand`, más `China`/`Chinese` o `Mexico`/`Mexican`. Un acuerdo con Pakistán no entra. Uno de Estados Unidos con China, Canadá o México sí, si la fecha no ha pasado. `d24h_pp` es esa probabilidad menos la de la instantánea más cercana a hace 24 h, dentro de ±1 h (el borde cuenta; si hay dos a la misma distancia, la más antigua). Si esa instantánea no existe, o no trae ese mercado, `d24h_pp` es `null`. Un evento puede salir en cada tema cuyo título encaje. `volume` y `liquidity` de la fila son los totales del evento. `currencies` es la lista fija del tema, en el orden de la tabla. `url` es `https://polymarket.com/event/{slug}`, o `null` si no hay slug.

Se excluyen, aunque una palabra clave encaje: deportes, cripto, entretenimiento y bancos centrales. La etiqueta Gamma `fed-rates` no excluye sola, porque también marca la nominación de Fed Chair, que la tabla deja en `WASHINGTON`. Sí se excluye un título de decisión de tipos (`fed rate`, `fomc`, `fedwatch`, y el resto de la lista en `POLYMARKET_GEO_EXCLUSIONS`). Si una página de Gamma falla, no se publica un recorrido a medias: el bloque queda `STALE`.

`status` es `OK` cuando la última lectura de Gamma tuvo éxito (como mucho hace 30 min) y `STALE` cuando falló. `updated_at` es siempre la hora de ese último éxito, o `null` si todavía no hubo ninguno. Historia: `public/data/polymarket_geo_history.json` (`schema: polymarket-geo-history/v1`), instantáneas de 8 días. El ciclo de Actions la incluye en el commit de datos y conserva el candado `[skip netlify]`. La espera tras un fallo es la del calendario: 15 min, se duplica, tope 6 h, guardada en disco para que el siguiente proceso del bucle la respete.

El bloque `polymarket_geo` es `{status, updated_at, markets:[{theme, event_title, question, prob, d24h_pp, volume, liquidity, end_date, url, currencies}]}`. Va dentro del contrato `iris-g8-feed/v3-risk` y también en `radar_news_full.json`. `llm_calls` sigue en 0. La función live lee la historia en GitHub Raw (`public/data/polymarket_geo_history.json`) y, si esa descarga falla, la copia empaquetada. El panel de la columna central muestra la probabilidad y el Δ24h de cada mercado.

## Alertas y acceso (decisión de la mesa, 8-nov-2026)
Push desactivado en el despliegue serverless: las alertas se ven dentro de la app (pestaña Alertas y contador). La app y sus datos son públicos.

## Contrato de evidencia MMT v1
El Agente MMT recibe una muestra de hasta 80 noticias, seleccionada por turnos entre las ocho divisas, con 72 horas para breaking/agencias y 30 días oficiales. Se excluyen fechas inválidas/futuras. Cada ciclo conserva huella de la muestra, fecha de corte y recuento por divisa. El Agente conserva contribuciones por noticia, antes y después de antigüedad/topes.
La escala es descriptiva MMT/Mosler; no es probabilidad ni está calibrada históricamente. ±12 y la media equiponderada son parámetros de diseño, no pesos ajustados por divisa. Se requiere evaluación fuera de muestra antes de afirmar calibración predictiva.
Los cruces y la matriz excluyen divisas N/D.
<!-- ENZO 2026-11-04: redeploy para publicar functions (sin cambios de contenido) -->
