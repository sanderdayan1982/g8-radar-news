# Radar News · Lote 1 «Nada falso» · reglas (27-dic-2026)

Origen: plan conjunto de las auditorías de Claude y Astra del 27-dic-2026. VOTE 0. Ningún umbral del mapa de riesgo cambia (siguen congelados desde el 10-nov-2026).

## 1. Cifras (regla RM-1, `src/releaseMatch.js`)

Un titular rellena el dato de la agenda solo si se cumple todo:

1. Mismo país, indicador, variante (general, subyacente, sin ajustar), frecuencia (mensual, trimestral, anual, anualizada) y unidad.
2. Prueba: la previsión del titular coincide con la de la agenda. Si no trae previsión o difiere en 0,5 puntos o menos, vale el previo exacto cuando es de tamaño 1 o mayor. Tolerancia: 0,2 en porcentajes, 12 % en importes, 1 punto o 3 % en niveles.
3. El titular sale a la hora oficial o después, como mucho 18 h después (6 h si es una decisión de tipos contada en prosa).
4. El signo es fiable: el título completo manda. Si el título y su dirección web se contradicen, no entra.
5. Encaja en un solo evento.

La primera cifra probada se queda. Solo un comunicado directo del organismo oficial la corrige, y el valor anterior queda anotado. Una cifra guardada sin prueba RM-1 se borra. El BCE no se lee de prosa porque anuncia tres tipos.

`public/data/figures_ledger.json` guarda 45 días cada cifra con valor, fuente, enlace, titular, hora oficial, hora de publicación, hora de captura, previsión, previo y correcciones. Es también la memoria: la agenda recupera de ahí la cifra aunque el titular caduque. Se estrena con las cifras del 12-nov al 23-dic recalculadas con RM-1 sobre el historial del propio repositorio y los títulos completos de InvestingLive.

## 2. Agenda (`src/agenda.js`)

| Estado | Cuándo | ¿Confirma? |
|---|---|---|
| UP_TO_DATE | leída hace 2 h o menos y cubre las próximas 48 h | sí |
| VALID_COPY | falló la lectura o es algo antigua; copia de 24 h o menos que cubre 48 h | sí |
| STALE | copia de más de 24 h o de una semana terminada | no |
| NO_COVERAGE | no hay agenda, o la semana siguiente no está publicada | no |

Sin confirmar, una divisa sin evento conocido sale `NO_CONFIRMADO` (en pantalla NOT CONFIRMED), nunca BAJO. MEDIO, ALTO y los candados conocidos se mantienen. XAU no depende de la agenda. `CLEAN` exige agenda confirmada. Un cambio de impacto, de hora o de estado de la agenda se publica aunque no haya titulares nuevos.

ForexFactory renueva la semana el domingo hacia las 06:00 UTC, y no hay publicaciones del G8 hasta las 21:00 UTC de ese día. Por eso el mapa saldrá NOT CONFIRMED desde el viernes hacia las 21:00 UTC hasta el domingo hacia las 06:00 UTC.

## 3. Bancos centrales (`src/cbMeetings.js`)

Fechas de 2027 de los ocho calendarios oficiales con su hora local. Se añaden hasta 8 días antes; si la agenda semanal ya trae la decisión, manda ella. La hora del BoJ es orientativa. Fed: calendario revisado del 12-nov-2026. Caduca el 8-dic-2027: hay que cargar 2028.

## 4. Intervención (`src/intervention.js`)

Solo cuenta comprar o vender divisa. `intervention_kind` y `ea4_kind`: CONFIRMED, SUSPECTED o VERBAL. La regla EA-4 (24 h, JPY y CHF) no cambia.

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
- Nuevas: `lote1_nothing_false`, `stats_nz_timezone` (contenido del PR 35).
