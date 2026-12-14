# Perfil, avatar y mochila

Los endpoints requieren `Authorization: Bearer <access_token>`.

## Datos de acceso para el profesorado

Las respuestas de alumnos de las rutas administrativas
`GET/POST /api/admin/students`, `GET/PUT/PATCH /api/admin/students/<id>` y
las operaciones administrativas que devuelven `student` incluyen:

```json
{
  "id": 12,
  "center_id": 1,
  "teacher_id": 5,
  "access_code": "<código personal>",
  "access_token": "<token del enlace personal>",
  "pin": "0421",
  "pin_configured": true
}
```

Estos campos acompañan al resto de datos del alumno; no se envían en el
payload de edición. `pin` es `null` si no existe un PIN recuperable: por
ejemplo, una credencial antigua puede tener `pin_configured: true` pero
carecer de PIN cifrado. `PUT /api/admin/students/<id>/pin` recibe
`{"pin":"0421"}` y devuelve el alumno actualizado. El PIN se guarda cifrado
para su consulta administrativa y se verifica mediante un hash separado.

Las rutas compatibles `GET/POST /api/students`, `GET /api/students/<id>`
y `PUT/PATCH /api/students/<id>` también incluyen estos campos cuando las
usa un profesor o administrador. El profesor solo accede a sus alumnos del
centro; el administrador global puede consultar todos. El mismo `GET` usado
por un alumno, las respuestas de autenticación del alumno y el directorio
público `GET /api/auth/students` no incluyen estos datos de acceso.

## Avatar

`GET /api/students/<id>` devuelve `avatar_id`, que es `null` si el alumno
no ha elegido avatar, o un entero del 1 al 5. La migración al iniciar añade la
columna sin alterar los alumnos anteriores; no asigna ningún avatar por defecto.

El alumno cambia únicamente su propio avatar con
`PUT /api/students/<id>/avatar` y el cuerpo `{"avatar_id":3}`. Respuesta:
`{"student":{...,"avatar_id":3}}`. Valores fuera de 1–5, cadenas y booleanos
devuelven `400`; modificar otro alumno devuelve `403`. Los cinco enteros son
identificadores estables; el cliente debe asociarlos a sus imágenes.

El perfil también devuelve `notifications_enabled`. La preferencia, los avisos
y las suscripciones Web Push se documentan en [NOTIFICATIONS_API.md](NOTIFICATIONS_API.md).

El perfil, la sesión y la tienda mantienen `objetos` en su formato anterior y
añaden `mochila`, una lista como:

```json
[
  {
    "id": "1",
    "nombre": "Poción",
    "cantidad": 2,
    "descripcion": "Restaura vitalidad de tu Grumpi.",
    "icono": "🧪"
  }
]
```

Los datos de objetos conocidos se completan con el catálogo de tienda. Los
objetos heredados o personalizados conservan su nombre, descripción e icono si
están disponibles; si falta el nombre se usa el ID, y los datos desconocidos se
devuelven como `null`. Esta representación no modifica el inventario almacenado.

El perfil y las respuestas que incluyen el alumno también devuelven
`obtenciones_objetos`, un historial de entregas, por ejemplo:

```json
[
  {"clave_objeto":"1","cantidad":2,"fecha_obtencion":"2026-01-02T10:30:00.000000Z"},
  {"clave_objeto":"1","cantidad":1,"fecha_obtencion":"2026-01-03T10:30:00.000000Z"}
]
```

`clave_objeto` corresponde al `id` de `mochila`; para objetos personalizados
sin ID se usa su nombre, o una representación JSON si tampoco tienen nombre.
Cada aumento en una asignación, compra o edición crea
un lote por objeto en la misma transacción. Las reducciones no borran el
historial: sus cantidades indican entregas históricas, no existencias actuales.
Los objetos anteriores a esta función no tienen fechas conocidas y no generan
lotes retrospectivos. El historial puede contener objetos que ya no están en
la mochila.

## Ajustes de energías

`POST /api/admin/students/<id>/adjustments` acepta varias variaciones a la vez:

```json
{"energias_delta":{"Agua":3,"Fuego":2},"grumpidolares_delta":5}
```

La respuesta es `{"student":{...}}`. Los valores son enteros, pueden ser
negativos para descontar y se aplican conjuntamente. Si algún resultado sería
negativo, se rechaza toda la operación. No existe un máximo de energías.
Las modificaciones concurrentes se serializan sobre el alumno y la respuesta
incluye el desglose de los nueve tipos. Para establecer valores absolutos se
puede usar `PATCH /api/admin/students/<id>` con
`{"energias":{"Agua":3,"Fuego":1}}`, conservando los tipos no indicados.

## Grupos cooperativos y encargados

El profesor consulta `GET /api/admin/grupos?curso=3` y recibe los seis grupos
Volcán, Bosque, Cielo, Desierto, Océano y Gélido, con sus alumnos:

```json
{"grupos":[{"nombre":"Volcán","alumnos":[{"id":12,"nombre":"Ada"}]},{"nombre":"Bosque","alumnos":[]},{"nombre":"Cielo","alumnos":[]},{"nombre":"Desierto","alumnos":[]},{"nombre":"Océano","alumnos":[]},{"nombre":"Gélido","alumnos":[]}]}
```

El administrador global puede añadir `teacher_id` y `center_id` para elegir
profesor y centro. Cada grupo está limitado al profesor, centro y curso; dos
profesores no comparten sus asignaciones. Los alumnos cambian de grupo mediante
`PUT /api/admin/students/<id>/grupo` con `{"grupo":"Bosque"}`; `null` los saca
del grupo. Cambiar de grupo elimina su rol de equipo, pero conserva el de
clase y el historial. Cambiar curso o centro elimina ambos roles y el grupo.

`GET /api/admin/encargados` devuelve los diez tipos con `tipo`, `categoria`,
`nombre`, `descripcion` e `imagen`. Las categorías y tipos son:

* `clase`: `responsable`, `erudito`, `jugador`, `cientifico`, `limpiador`.
* `equipo`: `policia_cooperativo`, `enfermero_cooperativo`,
  `profesor_cooperativo`, `team_star_cooperativo`, `entrenador_cooperativo`.

Un alumno puede tener un rol de cada categoría a la vez. Cada rol de clase
corresponde como máximo a un alumno de cada profesor, centro y curso; cada rol
de equipo, a uno por grupo. Para asignar un rol manual o aleatorio:

```http
PUT /api/admin/students/12/encargados/clase
Content-Type: application/json

{"tipo":"erudito"}
```

En esa misma ruta `{"tipo":"aleatorio"}` elige entre roles disponibles y
`{"tipo":null}` elimina solo el de esa categoría. Para equipo, sustituye
`clase` por `equipo`; requiere que el alumno pertenezca a un grupo. La respuesta
es `{"student":{...}}`. Los errores de validación devuelven `400`; rol ocupado,
grupo ausente o repetición antes de completar el ciclo devuelven `409`.
Reasignar el rol que ya se tiene es idempotente.

El historial se consulta con
`GET /api/admin/students/<id>/encargados/historial`:

```json
{"historial":[{"categoria":"clase","tipo":"erudito","ciclo":1,"fecha_asignacion":"2026-01-05T00:00:00Z"}]}
```

Por cada alumno y categoría se impide repetir hasta haber recibido los cinco
tipos; después comienza un nuevo ciclo. El historial es personal y persiste
aunque se cambie de curso o grupo. El perfil devuelve `grupo_cooperativo` y
`encargados`, por ejemplo:

```json
{"grupo_cooperativo":"Bosque","encargados":{"clase":{"tipo":"erudito","categoria":"clase","nombre":"Erudito/a Grumpi","descripcion":"Cuida y ordena la biblioteca y el mueble de material del aula.","imagen":"assets/encargados/_Encargado2_EruditoGrumpi._1.jpg"}}}
```

Los campos anteriores `encargado` y `rol_encargado` se mantienen: `encargado`
muestra el último rol asignado, y el endpoint anterior
`PUT /api/admin/students/<id>/encargado` acepta `{"tipo":"erudito"}` o
`{"tipo":null}` para quitar ambos roles. También aplica las restricciones de
historial y grupo. Cambiar `rol_encargado` a `false` elimina ambos roles;
establecerlo a `true` no inventa un tipo. Los roles existentes se incorporan
una vez al historial al iniciar la aplicación, sin alterar los datos previos.

### Rotación semanal

`GET /api/admin/encargados/rotacion?curso=3` consulta el estado de la semana
actual en Madrid. Requiere sesión de profesor o administrador y usa por defecto
el profesor y centro de la cuenta autenticada. Un administrador global puede
seleccionar otro ámbito con `teacher_id` y `center_id`; un profesor no puede.
Ejemplo:

```json
{"teacher_id":1,"center_id":2,"curso":3,"semana":"2026-01-05","estado":"realizada","ultima_rotacion":{"origen":"manual","fecha":"2026-01-05T10:00:00Z"}}
```

`estado` es `pendiente` o `realizada`. Si no hay rotación de esta semana,
`ultima_rotacion` es `null`. Los registros anteriores a esta funcionalidad
devuelven `{"origen":"desconocido","fecha":null}`; los nuevos indican
`manual` o `automatica` y una fecha UTC.

`POST /api/admin/encargados/rotacion` con `{"curso":3}` ejecuta la rotación
del aula seleccionada y devuelve el mismo objeto de estado. Un administrador
puede incluir `teacher_id` y `center_id` enteros; para profesores se aplican
las mismas restricciones que en la consulta. Sin alumnos en ese ámbito
devuelve `404`. La operación es transaccional y puede repetirse manualmente;
al registrar la semana impide que el cron vuelva a rotarla esa misma semana.
Se generan avisos tras confirmar los cambios.

La rotación requiere configurar **un cron externo** en el servidor con acceso
a la misma `DATABASE_URL`, `SECRET_KEY` y demás variables del backend. Por
ejemplo, en un cron que admita `CRON_TZ`:

```cron
CRON_TZ=Europe/Madrid
0 0 * * 1 cd /ruta/al/backend && flask --app run:app rotate-classroom-duties
```

El comando usa la semana de Madrid, procesa cada profesor/centro/curso en una
transacción y registra la semana para que una repetición o ejecución concurrente
no rote dos veces. Si un curso falla, termina con error; se puede reintentar
sin repetir los cursos ya completados. Las semanas sin ejecución no se
reproducen: al reanudar se rota una vez para la semana actual. Se aplica una
asignación aleatoria máxima sin repetir roles en el ciclo; si no hay suficientes
alumnos o combinaciones posibles, algunos roles quedan sin cubrir. Se generan
avisos según las preferencias existentes. Los alumnos sin profesor o centro
quedan fuera de la rotación hasta que se les asigne uno. Sin configurar el cron,
la rotación no se ejecutará automáticamente.

## Evolución y colección

`POST /api/admin/students/<id>/grumpis/<student_grumpi_id>/evolve` recibe
`{"target_n_grumpidex":"E1"}` y devuelve `{"grumpi":{...}}` con el nuevo
registro. La forma anterior conserva su ID y permanece en la colección:
ambas se consultan en `GET /api/students/<id>/grumpis` o
`GET /api/admin/students/<id>/grumpis`. Una especie que ya está en la
colección devuelve `409` y no modifica las formas existentes.

El perfil también incluye `grumpis`. Cada registro conserva `id` como ID de
posesión y añade `grumpi_id` para el ID del catálogo, `fecha_obtencion` UTC
en formato ISO 8601, y los detalles del catálogo (descripción, imágenes,
ataques y requisitos). Las evoluciones reciben su propia fecha; los registros
anteriores a la migración devuelven `fecha_obtencion: null`.
