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
