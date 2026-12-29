# Radar News · Lote 2 «Fuentes por divisa» · reglas v7.2 (27-dic-2026)

Origen: plan conjunto de las auditorías de Claude y Astra del 27-dic-2026 y orden del dueño «AHORA LOTE 2». VOTE 0. Los umbrales del mapa de riesgo siguen congelados desde el 10-nov-2026. Las reglas del lote 1 siguen vigentes salvo lo que se dice aquí.

## 1. Cifras leídas en el organismo (`src/officialFigures.js`)

Antes, una cifra de la agenda solo entraba si algún titular la contaba con prueba. Ahora, además, el actualizador la lee en la serie del organismo.

| Origen | Quién | Qué puede hacer |
|---|---|---|
| Primario | Statistics Canada, ONS, Eurostat, Census, BEA, oficina de estadística suiza | rellenar, confirmar y corregir |
| Secundario | FRED (copia de datos del BLS, la Fed y otros) | solo rellenar una casilla vacía |
| Organismo sin hora | Portal de datos del BCE (M3 y préstamos a hogares) | solo rellenar una casilla vacía, con el previo comprobado como FRED |

Se exige todo esto:

1. **Serie exacta**: cada cita de la agenda está atada a mano a una serie. Una cita sin serie no se lee.
2. **Periodo exacto**: el mes, trimestre o semana que toca. Si la serie todavía acaba en el anterior, no entra nada.
3. **Hora**: el organismo dice cuándo publicó, y es a la hora de la cita o después, sin margen. Un sello un segundo anterior no rellena ni corrige. La ONS da solo el día, y así se enseña. FRED no da hora: por eso se le exige además que su dato anterior sea el previo de la agenda, o difiera en una décima como mucho (12 % en importes): son revisiones normales.
4. **Un periodo, una casilla**: si la agenda repite una cita con otra fecha, el periodo que ya salió no rellena la segunda. Las citas se miran siempre por orden de hora, venga como venga la lista. Si el organismo publicó cuando ya había pasado la hora de la cita aplazada, la cifra es de la aplazada.
5. **Tamaño posible**: seis veces la mayor de previsión y previo en porcentajes (mínimo 8), veinte veces en importes.
6. **Unidad y decimales** de la propia agenda.

**Corregir.** El organismo solo sustituye una cifra ya puesta si su dato anterior es idéntico al previo de la agenda. Si no lo es, se anota el desacuerdo y no se toca. FRED nunca corrige y nunca se usa para un PIB preliminar o final.

**Cuándo se mira.** Las tres primeras horas, en cada ciclo; después, cada media hora, hasta 72 h (eran 24 h hasta el 29-dic-2026: un corte de un día perdía la cifra). Un organismo caído no afecta a los demás ni al resto del ciclo.

**Qué queda guardado.** Fuente usada, dirección, primaria o secundaria, periodo, hora del organismo, hora de lectura. En pantalla se ve al pasar el ratón por la cifra.

**Horas guardadas por separado**: la programada (`event_at`), la del organismo (`issuer_released`), la de lectura (`captured_at`) y de dónde sale la hora visible (`published_basis`: `issuer`, `scheduled` u `observed`). El previo se enseña como exacto o como distinto; nunca se llama coincidente a uno que solo se parece.

**Una cita que cambia de hora (R71-01).** El registro guarda una sola fila. Son la misma publicación si coinciden divisa, cita y cifra, están a un día como mucho y además coincide el previo o la prueba es posterior a las dos horas. Se queda la última hora anunciada que no pasa de la publicación, con la primera prueba y su captura; la otra hora queda en `rescheduled_from`. Dos decisiones seguidas traen previos distintos y no se juntan. Límite: un aplazamiento de más de un día solo se reconoce en las series oficiales, que llevan periodo; un titular no lo trae.

**Días de Londres (R71-02).** La fecha de la ONS se compara y se enseña con el calendario de Londres, también en verano.

**Pruebas retiradas.** Una cifra guardada cuya prueba se desmiente no vuelve por el registro, ni por la agenda anterior, ni sin red. Su fila original pasa entera a `withdrawn`, con el motivo, el documento y la primera cifra del organismo. Hoy son dos: los salarios británicos sin primas del 17-nov (3,5 %; el total fue 3,6 %) y del 15-dic (3,4 %; el total fue 3,3 %). No entran en la agenda ni en IRIS.

**Ganancias del Reino Unido.** «Ex-bonus» o «regular pay» no es el total que sigue la agenda. Ya no rellena esa cita.

## 2. Fuentes

De 34 a 54. Las nuevas se leen cada 15 minutos o más y solo desde el actualizador (`updaterOnly`): la función de la página no las pide y enseña su última lectura, así que no gasta más.

**Copia de una fuente (R70-01).** La página solo dice que tiene copia si el archivo publicado trae una fila de esa misma fuente, en la misma dirección y con una lectura buena, y además el actualizador ha latido en los últimos 15 minutos y no la da por caída. El latido general no acredita a una fuente que falta. Al estrenar la versión, hasta el primer ciclo del actualizador, las fuentes sin copia salen como error y la salud baja. Es lo correcto.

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
- **Repaso de seis semanas (12-nov a 26-dic)**: 476 filas, 20 de ellas repetidas. Quedan 456 citas: 253 ya tenían cifra (55,5 %) y se añadirían 37, hasta 290 (63,6 %). De esas 37, 30 llevan el sello del organismo del mismo día y 7 vienen de FRED, sin hora. Otras 12 solo aparecen con la serie leída después y no se cuentan. Es un ensayo, no una medida de rapidez ni de acierto: ninguna serie se ha visto todavía en directo a la hora de salida.

## Arreglo del 29-dic-2026: cifras vacías

El 28 y el 29 de diciembre seis citas con dato publicado se quedaron sin cifra. Dos causas:

1. **FRED no contestaba al actualizador.** Todas las lecturas agotaban el tiempo porque el programa se presentaba como un navegador. Ahora se lee con `curl` y con su propio nombre, con un segundo intento.
2. **Citas sin serie.** Se añaden: balanza avanzada de bienes de EE. UU., inventarios mayoristas (preliminar y final) y balanza comercial, leídas en el Census; Case-Shiller de 20 ciudades, en FRED; M3 y préstamos privados de la zona euro, en el BCE.

Siguen sin serie: producción industrial y ventas minoristas de Japón (el METI rechaza programas), petróleo y gas (la EIA cierra el archivo hasta la hora), PMI de Chicago, KOF, Nationwide e IPC adelantado de España. Entran solo si un titular trae la cifra con prueba; si no, la casilla queda vacía.
