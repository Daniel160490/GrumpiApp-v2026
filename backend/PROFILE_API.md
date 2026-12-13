# Perfil, avatar y mochila

Los endpoints requieren `Authorization: Bearer <access_token>`.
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
Las modificaciones concurrentes se serializan sobre el alumno.

## Encargados

Cada alumno puede tener un tipo de encargado asignado. El profesor consulta
`GET /api/admin/encargados` con su sesión para obtener los diez tipos, su nombre,
función y ruta de imagen relativa a los recursos del cliente. Por ejemplo:

```json
{"encargados":[{"tipo":"erudito","nombre":"Erudito/a Grumpi","descripcion":"Cuida y ordena la biblioteca y el mueble de material del aula.","imagen":"assets/encargados/_Encargado2_EruditoGrumpi._1.jpg"}]}
```

La respuesta real incluye los diez tipos. El profesor asigna o cambia el tipo
de uno de sus alumnos mediante `PUT /api/admin/students/<id>/encargado` con
`{"tipo":"erudito"}`; con `{"tipo":null}` lo elimina. La respuesta es
`{"student":{...}}` y refleja `rol_encargado` y `encargado`. Un tipo
desconocido devuelve `400` y un alumno de otro profesor, `404`.

El perfil `GET /api/students/<id>` también devuelve `encargado` con esos
cuatro campos, o `null` si no hay tipo asignado. El booleano anterior
`rol_encargado` se mantiene: cambiarlo a `false` mediante cualquiera de las
rutas existentes también elimina el tipo; cambiarlo a `true` no inventa un
tipo y conserva el que hubiera. Los encargados anteriores conservan su
booleano y empiezan con tipo `null` tras la migración.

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
