# Radar News · Lote 1 «Nada falso» · reglas v6.4 (27-dic-2026)

Origen: plan conjunto de las auditorías de Claude y Astra del 27-dic-2026. VOTE 0. Ningún umbral del mapa de riesgo cambia (siguen congelados desde el 10-nov-2026).

## 1. Cifras (regla RM-1, `src/releaseMatch.js`)

Un titular rellena el dato de la agenda solo si se cumple todo:

1. Mismo país, indicador, variante (general, subyacente), ajuste estacional, frecuencia (mensual, trimestral, anual, anualizada) y unidad.
2. Prueba. Una de estas dos:
   - **Previsión**: la del titular coincide con la de la agenda. Los sondeos difieren entre medios, así que hay tolerancia: 0,2 en porcentajes (más de 0,1 exige además el previo exacto; hasta 0,5 si el previo es exacto y de tamaño 1 o mayor), 12 % en importes, 1 punto o 3 % en niveles. Si no es idéntica, la página lo dice: «close, not identical», con las dos cifras.
   - **Previo**: idéntico al de la agenda a la precisión publicada. No hay tolerancia; «0%» se lee como 0,0 %. Si es menor que 1, el titular debe decir además la misma frecuencia.
   - El nombre solo, sin previsión ni previo, no prueba nada.
3. El titular sale a la hora oficial o después, como mucho 18 h después (6 h si es una decisión de tipos contada en prosa).
4. **Reloj**: la hora de la captura ha llegado a la hora oficial y a la del titular. Hasta entonces el titular entero queda fuera de todo lo que se publica (cinta, alertas, feed, memoria, mapa de riesgo), también su texto y su enlace. Se vuelve a leer en el ciclo siguiente y sale una sola vez. Vale para cualquier titular con sello futuro y para el que parece el resultado de un dato que sale en los 15 minutos siguientes. Son dos preguntas distintas. «¿Parece el resultado?» la contesta `src/imminentResult.js` y es amplia: mismo país, misma serie y una cifra propia, un desenlace contado con palabras o una decisión de tipos ya tomada, aunque no traiga previsión o la previsión no cuadre. «¿Merece entrar en la agenda?» la contesta este apartado y sigue igual de exigente. Vale también si la agenda no trae previsión ni previo, como la de respaldo de los bancos centrales, siempre que el dato sea una serie conocida; los discursos y las ruedas de prensa no lo son. La hora de respaldo del Banco de Japón es orientativa y no retiene nada, porque retrasaría una decisión real. Una previsión («expected 190K, prior 181K») y la noticia de otro dato salen con normalidad. Un titular sellado antes de la hora oficial se publica al llegar la hora, pero nunca rellena la cifra. Si la fuente lo borra mientras espera, no se publica: no se guarda copia, porque la memoria es pública. Una prueba guardada con captura adelantada se borra.
5. El signo es fiable: el título completo manda. Si el título y su dirección web se contradicen, no entra. Excepción: InvestingLive escribe a veces el enlace antes del dato y repite en él la previsión como si fuera la cifra («0-6-vs-0-6»). Solo en ese caso manda el título. Un **titular abreviado** (sacado de la dirección web, sin signos) solo rellena niveles que nunca son negativos, como solicitudes de paro o PMI, y nunca si repite la previsión. Los tipos de interés no están en esa lista: el SNB los tuvo negativos.
6. Encaja en un solo evento. ISM y S&P son encuestas distintas.
7. No está en `src/disprovenHeadlines.js`: titulares cuya cifra desmiente el propio organismo, con su documento.

**Ajuste estacional.** Si el titular o la agenda no lo declaran, se supone la costumbre de la serie: sin ajustar en tasas interanuales y en los precios al consumo de fuera de EE. UU.; ajustado en lo demás. Un titular «NSA» no rellena un dato ajustado, ni al revés.

La primera cifra probada se queda. Solo la corrige el organismo que publica esa serie, con un documento https de su propio dominio (`src/officialIssuers.js`: país, serie y dominio), y nunca un comunicado anterior al que ya vale. Cada prueba sustituida se guarda entera en `corrected`, también si hay varias correcciones. `issuer_last` guarda la última vez que habló el emisor, aunque repita el valor, para que una nota anterior que llegue tarde no la deshaga. Hoy el Radar solo lee directamente a los bancos centrales, Stats NZ y algún organismo más; BLS, BEA, Census y otros llegan por agregador y no corrigen nada hasta el lote 2. Una cifra guardada sin prueba RM-1 se borra. El BCE no se lee de prosa porque anuncia tres tipos.

`public/data/figures_ledger.json` guarda 45 días cada cifra con valor, fuente, enlace, titular, hora oficial, hora de publicación, hora de captura, previsión, previo y correcciones. Es también la memoria: la agenda recupera de ahí la cifra aunque el titular caduque. Se estrena con 262 cifras del 12-nov al 23-dic recalculadas con RM-1 sobre el historial del propio repositorio y los títulos completos de InvestingLive. Llevan `reconstructed_at` y `captured_at` vacío: son una reconstrucción, no una captura en directo. Tres llevan `proof: documento`: se tomaron del propio organismo (BEA, Eurostat y Fed de Nueva York a través de FRED).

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

Solo cuenta comprar o vender divisa. La parte del titular que habla de intervenir debe nombrar la divisa (o los depósitos a la vista del SNB); el banco central solo no basta, y los bonos no cuentan. La negación vale únicamente si recae sobre la intervención: «no dudará en intervenir» es VERBAL y «confirma la intervención, no comenta el importe» es CONFIRMED.

CONFIRMED exige tres cosas en la misma parte del titular: acción cambiaria hecha, la autoridad (o el país) como agente y actualidad. «No se ha confirmado» no es ni sí ni no: sin otra señal, no cuenta. Un banco o un fondo que compra yenes no es intervención. Lo contado por fuentes o analistas es SUSPECTED. Lo de la semana, el mes o el año pasado no cuenta. Planes, acuerdos y comentarios tampoco. `intervention_kind` y `ea4_kind`: CONFIRMED, SUSPECTED o VERBAL. La regla EA-4 (24 h, JPY y CHF) no cambia.

**Hora de la acción.** Las 24 h de EA-4 cuentan desde la acción (`intervention_at`), no desde el titular que la cuenta. «Hace N horas» o «hace N días» da esa hora. «Ayer», «(on) Monday» o «22 Dec» dan el final de ese día en Tokio o en Zúrich, que es lo más tarde que pudo ser. Sin fecha, u «hoy», vale la hora del titular. Con más de 24 h el titular informa, sin aviso; con 23 h le queda una hora. Un periodo que puede pasar de 24 h («esta semana», «en los dos últimos días») no demuestra que sea de ahora y no avisa. Una advertencia verbal es de cuando se dice.

**Quién actúa.** Cada titular guarda sus acciones por separado en `intervention_actions`: la divisa de la autoridad (Japón → JPY, Suiza → CHF), la clase y la hora. EA-4 y las alertas leen solo esas acciones. Nombrar el franco en una noticia sobre Japón no sube CHF; el titular conserva las dos etiquetas para buscarlo. Dos autoridades cuentan si el titular atribuye una acción a cada una. Si no se sabe quién actúa, el titular informa y no avisa. Una autoridad de otro país no cuenta. Una fila antigua sin este campo solo vale si nombra una sola de las dos divisas. La fecha se busca en la parte que cuenta la acción: «Japan intervened today, Monday figures revised» es de hoy.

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
- Nuevas: `lote1_astra_v64` (R63-01 a R63-03 y sus casos vecinos), `lote1_astra_v63` (R62-01, R62-02, francos suizos y ciclos encadenados con memoria compartida), `lote1_astra_v62` (R61-01 a R61-03 y lo hallado al contrastar), `lote1_astra_v61` (los cinco puntos B1–B5 de Astra y sus casos vecinos), `lote1_nothing_false`, `stats_nz_timezone` (contenido del PR 35).

## 9. Cambios de la v6.0 a la v6.1

| Punto de Astra | Qué fallaba | Cómo queda |
|---|---|---|
| B1 | cifra publicada un minuto antes de su hora | manda el reloj de la captura (punto 4 de la sección 1) |
| B2 | agenda cortada tomada por completa | comparación con la lectura anterior (sección 2) |
| B3 | bonos tomados por divisa; negación mal leída | objeto y negación por partes del titular (sección 4) |
| B4 | dato sin ajustar, previo parecido o solo el nombre | ajuste, previo exacto y prueba obligatoria (sección 1) |
| B5 | cualquier fuente «oficial» corregía | lista de organismo, serie y dominio (sección 1) |

El registro pasa de 270 a 263 cifras: siete salen porque su prueba no era exacta y ninguna cambia de valor.

## 10. Cambios de la v6.1 a la v6.2

| Punto | Qué fallaba | Cómo queda |
|---|---|---|
| R61-01 | PIB de EE. UU. del 25-nov: 3,5 % en vez de 4,3 % | dato del BEA en el registro; el titular abreviado ya no puede darlo |
| R61-02 | el texto con la cifra salía antes de la hora | el titular entero espera fuera de toda salida |
| R61-03 | «no se ha confirmado» salía CONFIRMED | acción, agente oficial y actualidad |
| Aviso 1 | una nota oficial antigua deshacía la última | `issuer_last` |
| Aviso 2 | «0%» valía como 0,1 % | precisión de una décima |
| Contraste propio | índice de precios del PIB de EE. UU., 25-nov: 2,3 % desmentido por el BEA | sale del registro; no se pone una cifra calculada |
| Contraste propio | un titular del ISM encajaba en el PMI de S&P | el nombre ISM manda |

**Contraste del registro.** (a) Con las reglas de la v6.1, la misma cifra leída por separado en FinancialJuice y en InvestingLive: 36 coinciden en evento; las dos diferencias son el ISM citado y la balanza de Canadá del 8-dic (4,54B y 4,55B; se conserva la primera). (b) Cada cifra frente al «previo» de la publicación siguiente de su serie: 97 comprobables; las diferencias que quedan son redondeo y cambio de mes. (c) 24 cifras de EE. UU. frente a su serie en FRED: 20 iguales y 4 con revisión posterior de la serie (permisos, viviendas iniciadas, solicitudes de paro del 10-dic e ingresos personales); los permisos se confirmaron además en la nota del Census. No es una certificación de las 262.

## 11. Cambios de la v6.2 a la v6.3

| Punto | Qué fallaba | Cómo queda |
|---|---|---|
| R62-01 | el titular adelantado solo esperaba si su previsión cuadraba | espera si parece el resultado, con previsión o sin ella |
| R62-02 | «hace dos días» abría 24 h nuevas de EA-4 | cuenta la hora de la acción |
| Mejora CHF | «SNB sold Swiss francs» no contaba | cuenta; bancos privados y letras en francos, no |
| Contraste propio | «Suspected yen intervention last month» salía SUSPECTED | la sospecha también tiene que ser de ahora |

Historial: de 2.590 titulares publicados en los 15 minutos previos a algún dato de la agenda, habrían esperado 2, los dos con el resultado de ese dato. Ninguna de las 262 cifras cambia. Los umbrales congelados (24 h, 48 h) son los mismos.

El feed gana un campo, `intervention_at`, solo en los titulares con `intervention_kind`. El contrato `iris-g8-feed/v3-risk` no cambia sus valores.

**Límite.** Un titular con el resultado sellado más de 15 minutos antes de la hora oficial no se retiene. Tampoco rellena la cifra.

## 12. Cambios de la v6.3 a la v6.4

| Punto | Qué fallaba | Cómo queda |
|---|---|---|
| R63-01 | una intervención subía todas las divisas nombradas | sube solo la de la autoridad que actúa, también desde la memoria |
| R63-02 | «intervened Monday» contaba como de ahora | el día cuenta con preposición o sin ella |
| R63-03 | con la agenda de respaldo salía la decisión antes de la hora | espera, en los siete bancos con hora fija |
| Contraste propio | la alerta llevaba la primera divisa nombrada | lleva la de quien actúa |
| Contraste propio | «Suspected SNB intervention», sin más, no contaba | cuenta si el titular habla del franco o del yen |

Historial de 19.617 titulares: 31 nombran a la vez Japón o el yen y Suiza o el franco, y ninguno de ellos cuenta una intervención; ninguno une intervención y día de la semana. Los 13 avisos del historial son los mismos que en la v6.3, uno a uno, y ninguna de las 262 cifras cambia.

**Límite.** Son reglas de texto. Una redacción que no conocen («Tokyo steps into the currency market») sale en la cinta sin aviso.
