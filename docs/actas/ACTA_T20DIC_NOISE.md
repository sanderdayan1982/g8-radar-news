# ACTA T20DIC-NOISE — filtro de ruido en la cinta y contador de fuentes (20-dic-2026)

**Hallazgo (auditoría 20-dic, feed en vivo 08:30 UTC).** 68 titulares «… Live Exchange Rate - Bleap» (conversores cripto)
entraban por `ch-press` (Google News «Swiss franc») etiquetados CHF/BC; 148 ítems CHF en 72 h, ~46 % basura. También
conversores Bybit/Crypto.com, artículos de «prop trading» (InvestingLive, FinancialJuice) y homónimos de Schlegel,
Hauser y Bullock (obituarios, triatlón, moda). La UI decía «34/35 fuentes responden · Cobertura parcial» mientras
`/api/iris-feed` daba 35/35 CLEAN: la UI no contaba las fuentes en caché, que el contrato v5.0 cuenta como activas.

**Decisión (OK del propietario en el chat: «arréglalos todos de manera institucional»).**
- `src/noiseFilter.js` (`noise-1.0`): patrones globales (`converter_page`, `crypto_publisher`, `prop_trading`) y
  `topicGuard` por fuente en `nz-press`, `ch-press` y `au-press`. Las fuentes oficiales nunca se filtran. Se aplica al
  capturar (`pullSingleSourceFast`; queda `noise_filtered_count/reasons` en la salud de la fuente) y al fusionar con el
  almacén (`deduplicateAndFilterWindow`), lo que purga también el ruido ya guardado. Una fuente que solo trae ruido
  sigue en `ok`, no pasa a `empty_feed`.
- UI: «N/35 fuentes activas (k en caché)», con el mismo contrato que `health.sources_active`. «Cobertura parcial» solo
  aparece con fuentes en error o vacías. «Cobertura Act» pasa a llamarse «Actual publicado X/Y eventos».

**Sin cambios.** Puntuación, fichas v6.0, umbral ±12, candados, ventanas 72 h / 45 d y `FEED_CAP` (congelados en
PRE-REG_RADAR_v5.1). El feed pesa 2,0 MB sin comprimir, pero viaja con Brotli (437 KB); no se recorta.

**Pruebas.** `test/noise_filter_t20dic.test.js` (6 casos). Suite completa: 309/309. Sobre el feed real del 20-dic, el
filtro quita 118 de 2.449 ítems y deja CHF en 50 ítems/72 h. Revisados uno a uno: ninguna noticia macro descartada.

**Siguiente.** ENZO vigila `noise_filtered_count` por fuente. Si una fuente oficial o una noticia macro aparece
filtrada, se amplía `topicGuard` (es mantenimiento de fuentes, no metodología).

## Adenda T20DIC-COV (20-dic-2026, tarde): «Datos degradados: cobertura Act 25/35»
**Hallazgo.** El banner contaba como no activas las fuentes en `cached`, es decir, las servidas desde la base de
Actions (≤5 min) cuando la Function en vivo no llega a tiempo. A las 10:50 WAT había 4 en caché (BoE, SECO, Prensa CH
y NegociosTV), y en picos más. La API las cuenta como activas (`health.sources_active`), así que el aviso de
«degradado» saltaba con el sistema sano. Además, **Brújula de Mercados está callada en origen**. Verificado el
20-dic: t.me/s/BrujulaDeMercados tiene el último mensaje el 06-dic, y https://www.brujulademercados.net/rss/
responde 200 con el último ítem del 09-dic. No es una avería nuestra; el respaldo RSS funciona.
**Arreglo.** `isSourceActiveWithinWindow` usa `sourceActive` (live o cached). El banner conserva «Datos degradados»
(lo exige test/ui.test.js), pero ahora dice «solo X/Y fuentes con titulares recientes · sin publicar: …» y nombra las
fuentes calladas. El pie deja de llamar «Actual publicado … eventos» a lo que en realidad es un recuento de fuentes
(error de rotulado de esta misma acta). Las ventanas (45 d oficiales / 7 d agencia) no cambian. Tests: 310/310.
