# Radar News · Lote 2 «Fuentes por divisa» · reglas v7.0 (27-dic-2026)

Origen: plan conjunto de las auditorías de Claude y Astra del 27-dic-2026 y orden del dueño «AHORA LOTE 2». VOTE 0. Los umbrales del mapa de riesgo siguen congelados desde el 10-nov-2026. Las reglas del lote 1 siguen vigentes salvo lo que se dice aquí.

## 1. Cifras leídas en el organismo (`src/officialFigures.js`)

Antes, una cifra de la agenda solo entraba si algún titular la contaba con prueba. Ahora, además, el actualizador la lee en la serie del organismo.

| Origen | Quién | Qué puede hacer |
|---|---|---|
| Primario | Statistics Canada, ONS, Eurostat, Census, BEA, oficina de estadística suiza | rellenar, confirmar y corregir |
| Secundario | FRED (copia de datos del BLS, la Fed y otros) | solo rellenar una casilla vacía |

Se exige todo esto:

1. **Serie exacta**: cada cita de la agenda está atada a mano a una serie. Una cita sin serie no se lee.
2. **Periodo exacto**: el mes, trimestre o semana que toca. Si la serie todavía acaba en el anterior, no entra nada.
3. **Hora**: el organismo dice cuándo publicó, y es a la hora de la cita o después. La ONS da solo el día. FRED no da hora: por eso se le exige además que su dato anterior sea el previo de la agenda, o difiera en una décima como mucho (12 % en importes): son revisiones normales.
4. **Tamaño posible**: seis veces la mayor de previsión y previo en porcentajes (mínimo 8), veinte veces en importes.
5. **Unidad y decimales** de la propia agenda.

**Corregir.** El organismo solo sustituye una cifra ya puesta si su dato anterior es idéntico al previo de la agenda. Si no lo es, se anota el desacuerdo y no se toca. FRED nunca corrige y nunca se usa para un PIB preliminar o final.

**Cuándo se mira.** Las tres primeras horas, en cada ciclo; después, cada media hora, hasta 24 h. Un organismo caído no afecta a los demás ni al resto del ciclo.

**Qué queda guardado.** Fuente usada, dirección, primaria o secundaria, periodo, hora del organismo, hora de lectura. En pantalla se ve al pasar el ratón por la cifra.

**Contraste posterior.** El registro anota en `next_release` el previo que trae la publicación siguiente y si coincide. Una diferencia suele ser una revisión del organismo: sirve para vigilar y no cambia la cifra.

**Ganancias del Reino Unido.** «Ex-bonus» o «regular pay» no es el total que sigue la agenda. Ya no rellena esa cita.

## 2. Fuentes

De 34 a 54. Las nuevas se leen cada 15 minutos o más y solo desde el actualizador (`updaterOnly`): la función de la página no las pide y enseña su última lectura, así que no gasta más.

**Google News.** Su `robots.txt` no permite a los programas leer estas búsquedas. Estado de las ocho:

| Búsqueda | Ahora |
|---|---|
| `us-treasury`, `uk-ons-hmt`, `nz-press`, `ch-press` | leen la web del organismo o del medio; Google solo si falla |
| `us-bls-bea`, `eurostat`, `au-abs-treasury`, `au-press` | siguen en Google, con filtro estricto: no hay sustituto completo |

Retirar las cuatro últimas es decisión del dueño. Las que ya usaban Google como reserva no cambian.

## 3. Ruido (`src/topicGuards.js`)

Cada fuente que publica de todo tiene su lista de temas. Lo que no habla de economía, tipos, comercio exterior o cuentas públicas no se publica. Afecta también a los organismos: Google News entregaba de ellos fichas de profesiones, encuestas de salud o páginas de contacto. RNZ negocios pasa la misma criba. Fuera «SNB Capital» (un banco saudí), los cambios de moneda de Nepal y Ucrania, autopistas y supermercados.

## 4. Un documento, un evento

- Un documento del SNB en tres idiomas o por seis canales es uno solo.
- El mismo comunicado por la web del organismo y por Google News es uno solo: queda el enlace directo.
- Un dato o una decisión da una alerta, no una por medio. Las alertas de intervención no se agrupan.

## 5. Etiquetas

`BC` es solo para bancos centrales: su propia fuente o su nombre en el titular. Lo que no encaja en ninguna categoría pasa a `Otros` (en pantalla «Other»); antes caía en `BC`. «HM Treasury», «NZ Treasury» y «Australian Treasury» no son el Tesoro de EE. UU. y ya no marcan USD. «NZ Treasury» pasa a llamarse «NZ Government · Beehive», que es lo que lee.

## 6. Depósitos a la vista del SNB

Titular semanal con total y variación. Nunca activa la alerta de intervención: es una pista, no una prueba.

## 7. Agenda

ForexFactory manda también festivos de países de fuera del G8. Se asignaban a USD: por eso salían dos «Bank Holiday» de USD el 1 de enero. Ya no.

## 8. Límites que siguen

- **Japón**: la oficina de estadística no publica la cifra en su página y su base de datos pide una clave. JPY sigue dependiendo de los titulares.
- **Australia**: la oficina de estadística rechaza programas. AUD sigue dependiendo de los titulares.
- **Nueva Zelanda**: Stats NZ sin serie legible; igual.
- **BLS**: rechaza programas. Sus cifras entran por FRED, que puede tardar unos minutos u horas más.
- **Encuestas privadas** (ISM, S&P, ZEW, Ifo): solo por titulares.
- **Rechazan programas y no se leen**: Banco de Canadá (discursos), Guardian, Financial Post, prensa del Gobierno suizo.
- **Primera lectura semanal de la agenda**: no hay lectura anterior con que comparar. Una cita que falte desde el principio no se detecta, salvo las decisiones de tipos, que salen de los calendarios oficiales.
- **Periodo de prueba**: en las 476 citas con cifra del 12-nov al 26-dic, las cifras puestas pasarían de 255 a 305, con 39 confirmadas, 11 desacuerdos anotados y ninguna corregida. Es un repaso hecho hoy, con series que ya llevan revisiones: el valor del primer día pudo ser otro. Ninguna serie se ha visto todavía en directo a la hora de salida.
