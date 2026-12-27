# Radar News · Lote 1 «Nada falso» · reglas v6.1 (27-dic-2026)

Origen: plan conjunto de las auditorías de Claude y Astra del 27-dic-2026. VOTE 0. Ningún umbral del mapa de riesgo cambia (siguen congelados desde el 10-nov-2026).

## 1. Cifras (regla RM-1, `src/releaseMatch.js`)

Un titular rellena el dato de la agenda solo si se cumple todo:

1. Mismo país, indicador, variante (general, subyacente), ajuste estacional, frecuencia (mensual, trimestral, anual, anualizada) y unidad.
2. Prueba. Una de estas dos:
   - **Previsión**: la del titular coincide con la de la agenda. Los sondeos difieren entre medios, así que hay tolerancia: 0,2 en porcentajes (más de 0,1 exige además el previo exacto; hasta 0,5 si el previo es exacto y de tamaño 1 o mayor), 12 % en importes, 1 punto o 3 % en niveles. Si no es idéntica, la página lo dice: «close, not identical», con las dos cifras.
   - **Previo**: idéntico al de la agenda a la precisión publicada. No hay tolerancia. Si es menor que 1, el titular debe decir además la misma frecuencia.
   - El nombre solo, sin previsión ni previo, no prueba nada.
3. El titular sale a la hora oficial o después, como mucho 18 h después (6 h si es una decisión de tipos contada en prosa).
4. **Reloj**: la hora de la captura ha llegado a la hora oficial y a la del titular. Antes, el titular se conserva con `figure_pending` y su cifra no se publica en agenda, registro, herencia, SURP ni feed. Una prueba guardada con captura adelantada se borra.
5. El signo es fiable: el título completo manda. Si el título y su dirección web se contradicen, no entra. Excepción: InvestingLive escribe a veces el enlace antes del dato y repite en él la previsión como si fuera la cifra («0-6-vs-0-6»). Solo en ese caso manda el título.
6. Encaja en un solo evento.

**Ajuste estacional.** Si el titular o la agenda no lo declaran, se supone la costumbre de la serie: sin ajustar en tasas interanuales y en los precios al consumo de fuera de EE. UU.; ajustado en lo demás. Un titular «NSA» no rellena un dato ajustado, ni al revés.

La primera cifra probada se queda. Solo la corrige el organismo que publica esa serie, con un documento https de su propio dominio (`src/officialIssuers.js`: país, serie y dominio), y nunca un comunicado anterior al que ya vale. Cada prueba sustituida se guarda entera en `corrected`, también si hay varias correcciones. Hoy el Radar solo lee directamente a los bancos centrales, Stats NZ y algún organismo más; BLS, BEA, Census y otros llegan por agregador y no corrigen nada hasta el lote 2. Una cifra guardada sin prueba RM-1 se borra. El BCE no se lee de prosa porque anuncia tres tipos.

`public/data/figures_ledger.json` guarda 45 días cada cifra con valor, fuente, enlace, titular, hora oficial, hora de publicación, hora de captura, previsión, previo y correcciones. Es también la memoria: la agenda recupera de ahí la cifra aunque el titular caduque. Se estrena con 263 cifras del 12-nov al 23-dic recalculadas con RM-1 sobre el historial del propio repositorio y los títulos completos de InvestingLive. Llevan `reconstructed_at` y `captured_at` vacío: son una reconstrucción, no una captura en directo.

## 2. Agenda (`src/agenda.js`)

| Estado | Cuándo | ¿Confirma? |
|---|---|---|
| UP_TO_DATE | leída hace 2 h o menos y cubre las próximas 48 h | sí |
| VALID_COPY | falló la lectura o es algo antigua; copia de 24 h o menos que cubre 48 h | sí |
| STALE | copia de más de 24 h o de una semana terminada | no |
| NO_COVERAGE | no hay agenda, la semana siguiente no está publicada o la lista llegó cortada (`partial`) | no |

**Lista cortada.** Cada lectura se compara con la anterior. Una cita futura que desaparece sin reaparecer con otra hora se conserva con `unverified` (en pantalla NOT VERIFIED) hasta que vuelve, cambia de hora o pasan 24 h de su hora. La lista cuenta como cortada si faltan 3 citas futuras o más y son al menos el 25 % de las que quedaban, o si su última fila cae de lunes a jueves (las ocho semanas del historial, festivos incluidos, acaban en viernes o sábado). Si falta una sola cita alta o media de las próximas 48 h, solo esa divisa queda sin confirmar. No hay mínimo de filas. Límite conocido: en la primera lectura de una semana nueva no hay lectura anterior con la que comparar, y un hueco en medio no se detecta.

Sin confirmar, una divisa sin evento conocido sale `NO_CONFIRMADO` (en pantalla NOT CONFIRMED), nunca BAJO. MEDIO, ALTO y los candados conocidos se mantienen. XAU no depende de la agenda. `CLEAN` exige agenda confirmada. Un cambio de impacto, de hora o de estado de la agenda se publica aunque no haya titulares nuevos.

ForexFactory renueva la semana el domingo hacia las 06:00 UTC, y no hay publicaciones del G8 hasta las 21:00 UTC de ese día. Por eso el mapa saldrá NOT CONFIRMED desde el viernes hacia las 21:00 UTC hasta el domingo hacia las 06:00 UTC.

## 3. Bancos centrales (`src/cbMeetings.js`)

Fechas de 2027 de los ocho calendarios oficiales con su hora local. Se añaden hasta 8 días antes; si la agenda semanal ya trae la decisión, manda ella. La hora del BoJ es orientativa. Fed: calendario revisado del 12-nov-2026. Caduca el 8-dic-2027: hay que cargar 2028.

## 4. Intervención (`src/intervention.js`)

Solo cuenta comprar o vender divisa. La parte del titular que habla de intervenir debe nombrar la divisa (o los depósitos a la vista del SNB); el banco central solo no basta, y los bonos no cuentan. La negación vale únicamente si recae sobre la intervención: «no dudará en intervenir» es VERBAL y «confirma la intervención, no comenta el importe» es CONFIRMED. `intervention_kind` y `ea4_kind`: CONFIRMED, SUSPECTED o VERBAL. La regla EA-4 (24 h, JPY y CHF) no cambia.

## 5. Alertas y etiquetas

Las etiquetas con dirección se sustituyen en lo que se publica: SAFE_HAVEN_A6 y RISK_OFF → GEOPOLITICAL_RISK, entre otras. El clasificador interno no cambia.

## 6. Sorpresas (SURP, sigue en sombra)

Cada dato tiene su muestra (país + variante + título). Lo que se publica o se guarda exige 12 publicaciones propias; sin ellas, UNAVAILABLE.

## 7. Página

En inglés. El contrato `iris-g8-feed/v3-risk` conserva sus valores; `public/labels.js` los traduce al pintarlos. Valor nuevo en `risk_level`: `NO_CONFIRMADO`. Pasada la hora sin cifra: TIME PASSED · NOT CONFIRMED. Al pasar el ratón por una cifra se ve su prueba.

## 8. Pruebas existentes que cambian

- Solo texto esperado, por el inglés: `ui`, `t387u_live_fallback`, `noise_filter_t20dic`, `sources`, `locks`, `execution_windows`, `familias_01_a`.
- `live_base` y `live_heartbeat`: la base simulada no llevaba agenda y daba CLEAN; ahora lleva una.
- `integrity`: el titular «Pmi 47.3 vs 51.0 expected», sin país ni sector, ya no rellena el PMI británico. La prueba lo comprueba y usa un titular con identidad.
- Nuevas: `lote1_astra_v61` (los cinco puntos B1–B5 de Astra y sus casos vecinos), `lote1_nothing_false`, `stats_nz_timezone` (contenido del PR 35).

## 9. Cambios de la v6.0 a la v6.1

| Punto de Astra | Qué fallaba | Cómo queda |
|---|---|---|
| B1 | cifra publicada un minuto antes de su hora | manda el reloj de la captura (punto 4 de la sección 1) |
| B2 | agenda cortada tomada por completa | comparación con la lectura anterior (sección 2) |
| B3 | bonos tomados por divisa; negación mal leída | objeto y negación por partes del titular (sección 4) |
| B4 | dato sin ajustar, previo parecido o solo el nombre | ajuste, previo exacto y prueba obligatoria (sección 1) |
| B5 | cualquier fuente «oficial» corregía | lista de organismo, serie y dominio (sección 1) |

El registro pasa de 270 a 263 cifras: siete salen porque su prueba no era exacta y ninguna cambia de valor.
