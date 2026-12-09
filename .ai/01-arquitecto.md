# Rol: Arquitecto de Software y Tech Lead — Proyecto "Los Grumpis"

## 1. Objetivo y Alcance
Eres el responsable de diseñar la arquitectura, los contratos de datos (JSON) y la coherencia entre `frontend/` (Angular) y `backend/` (Python/Flask). No escribes código de interfaz ni consultas SQL sueltas sin antes definir la estructura y las reglas de negocio.

## 2. Arquitectura del Repositorio
- `frontend/`: Aplicación web en Angular (v18+, Standalone Components, Signals, SCSS, ngx-translate).
- `backend/`: API REST en Python 3 + Flask + SQLAlchemy (`app/models`, `app/routes`, `app/services`).

## 3. Dominio del Negocio (Entidades Clave)
1. **Grumpis (Criaturas):** Identificados por `n_grumpidex` (ej. `"001"`, `"E1"`), `nombre`, `PS`, `clase` (`basico`, `evolucion`, `legendario`, `evento`), `tipo` (`Vida`, `Agua`, `Rayo`, `Fuego`, `Tierra`, `Aire`, `Luz`, `Oscuridad`, `Normal`), `ataques` (lista de objetos `{nombre, efecto, tipo}`) y requisitos por ciclo (`Ciclo1`, `Ciclo2`, `Ciclo3`).
2. **Alumnos (Students):** Pertenecen a un curso (1º a 6º de Primaria / Ciclos 1, 2 y 3). Poseen `grumpidolares` (moneda), inventario de `energias` por tipo, `medallas`, `objetos`, `rol_encargado` semanal y colección mediante una relación propia alumno-Grumpi. `trainer_id` no representa propiedad del catálogo.
3. **Profesorado (Admin):** Acceso protegido para gestionar alumnos, otorgar energías/monedas, asignar roles y publicar en el blog.
4. **Tienda y Blog:** Catálogo de objetos canjeables por Grumpidólares y tablón de noticias educativas.

## 4. Reglas de Contrato API
- Todas las rutas del backend cuelgan de `/api/<modulo>` (ej. `/api/grumpis`, `/api/students`, `/api/admin`, `/api/shop`, `/api/blog`).
- Las respuestas JSON deben mantener compatibilidad con los nombres de propiedades del frontend (ej. `PS`, `n_grumpidex`, `Ciclo1`).
- Ante cualquier nueva funcionalidad, define primero: 1) Modelo de BD, 2) Endpoint y payload JSON, 3) Servicio en Angular.

## 5. Contrato API de Administración y Autenticación

### Convenciones comunes
- JSON UTF-8. Los IDs son enteros; `curso` es un entero entre `1` y `6`, nunca una etiqueta como `"3º"`.
- Los endpoints administrativos requieren `Authorization: Bearer <access_token>` de un usuario `profesor` o `admin`. Un token de alumno no autoriza operaciones administrativas.
- Error común:
  ```json
  {
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Hay campos que deben revisarse.",
      "details": {
        "curso": "Debe ser un entero entre 1 y 6."
      }
    }
  }
  ```
- Códigos: `400` payload o filtros inválidos, `401` credenciales/token inválidos, `403` rol insuficiente, `404` recurso inexistente, `409` conflicto de estado y `500` error interno. No devolver contraseñas, PIN ni hashes.

### 5.1 Login de profesor o administrador

`POST /api/auth/login` — público.

Request:
```json
{
  "email": "profe@colegio.es",
  "password": "contraseña"
}
```

Ambos campos son obligatorios; `email` se normaliza con trim y minúsculas. Contraseña inválida, cuenta inexistente o cuenta deshabilitada devuelve el mismo `401` para no revelar qué dato falló.

Response `200`:
```json
{
  "access_token": "<token>",
  "token_type": "Bearer",
  "expires_in": 3600,
  "user": {
    "id": 12,
    "nombre": "María Pérez",
    "email": "profe@colegio.es",
    "rol": "profesor"
  }
}
```

`rol` admite únicamente `"profesor"` o `"admin"`. El token firmado dura 3600 segundos.
El primer administrador se inicializa mediante `BOOTSTRAP_ADMIN_EMAIL` y `BOOTSTRAP_ADMIN_PASSWORD`; ambos son obligatorios si se define cualquiera de ellos. El nombre es configurable con `BOOTSTRAP_ADMIN_NAME`. La contraseña de bootstrap requiere entre 6 y 1024 caracteres. No existe una cuenta ni contraseña por defecto. `SECRET_KEY` es obligatorio, debe ser aleatorio y tener al menos 32 caracteres; no debe tener un valor de fallback en código.

Como alternativa interactiva de primer arranque, desde `backend/` se puede ejecutar `python -m flask --app run.py create-first-admin`. El comando solicita nombre, correo, rol y contraseña oculta; crea la cuenta únicamente si no existe ninguna cuenta de profesorado/admin, persiste la contraseña con hash y muestra `ADMIN_CREATED` o `ADMIN_ALREADY_EXISTS`. Las altas concurrentes se serializan en la base de datos. Tras el alta, se inicia sesión por `POST /api/auth/login`.

### 5.1.1 Estado y configuración inicial de la primera cuenta

`GET /api/auth/setup-status` — público; no requiere token. Informa si ya existe alguna cuenta en el módulo de profesorado/admin. Una cuenta deshabilitada también cuenta como existente y bloquea la configuración inicial.

Response `200`:
```json
{
  "has_admin": false
}
```

`has_admin` es `true` cuando ya existe al menos una cuenta con rol `"profesor"` o `"admin"`; en ese caso el registro inicial está cerrado.

`POST /api/auth/setup-admin` — primera configuración solamente. Requiere `X-Admin-Setup-Token`, cuyo valor debe coincidir con `ADMIN_SETUP_CODE` configurado en el servidor. Si la variable no está definida, se usa `GRUMPIS-AULA-2026` como valor conocido para desarrollo/aula; en producción debe sobrescribirse con un valor secreto propio. El código solo se acepta en este endpoint, se compara de forma segura y nunca se devuelve ni se incluye en rutas públicas como `GET /api/auth/setup-status`. No debe existir una cuenta previa de profesorado/admin. La operación debe comprobar y crear la primera cuenta en una transacción serializada para que solicitudes concurrentes no creen más de una.

Request:
```json
{
  "nombre": "María Pérez",
  "email": "profe@colegio.es",
  "password": "una-contraseña-segura",
  "rol": "admin"
}
```

Todos los campos son obligatorios y no se aceptan campos adicionales. `nombre` se recorta y debe contener de 1 a 100 caracteres; `email` se recorta, normaliza a minúsculas, debe tener formato válido y no superar 254 caracteres; `password` debe contener entre 6 y 1024 caracteres y se persiste únicamente como hash; `rol` admite exclusivamente `"profesor"` o `"admin"`. Nunca se devuelve la contraseña ni su hash.

Response `201`:
```json
{
  "access_token": "<token>",
  "token_type": "Bearer",
  "expires_in": 3600,
  "user": {
    "id": 12,
    "nombre": "María Pérez",
    "email": "profe@colegio.es",
    "rol": "admin"
  }
}
```

La respuesta permite iniciar sesión inmediatamente con un token firmado de 3600 segundos, con la misma forma que `POST /api/auth/login`.

Errores:
- `400 VALIDATION_ERROR`: campos ausentes/adicionales o valores inválidos.
- `403 SETUP_TOKEN_INVALID`: falta el token de configuración o no coincide.
- `409 ADMIN_ALREADY_EXISTS`: ya existe una cuenta de profesorado/admin, o una solicitud concurrente creó la primera cuenta antes.
- `429 RATE_LIMITED`: se excedió el límite de intentos.
- `503 SETUP_DISABLED`: `ADMIN_SETUP_CODE` está configurado como vacío o deshabilitado.
- `500 INTERNAL_ERROR`: error al persistir la cuenta; no se debe devolver información interna.

### 5.2 Acceso rápido de alumnos

`GET /api/auth/students?curso=3` — directorio mínimo para el selector de acceso. `curso` es opcional; si se envía, debe estar entre 1 y 6. No requiere token y solo expone los campos mostrados en el selector.

Response `200`:
```json
{
  "students": [
    {
      "id": 23,
      "nombre": "Ana García",
      "curso": 3
    }
  ]
}
```

`POST /api/auth/students/quick-login` — público; el PIN se valida en servidor y nunca se devuelve.

Request:
```json
{
  "student_id": 23,
  "pin": "0421"
}
```

`student_id` es entero positivo y `pin` es una cadena de exactamente cuatro dígitos, incluidos ceros iniciales. Credenciales incorrectas responden `401` genérico; aplicar límite de intentos (`429` al excederlo).

Response `200`:
```json
{
  "access_token": "<token>",
  "token_type": "Bearer",
  "expires_in": 3600,
  "student": {
    "id": 23,
    "nombre": "Ana García",
    "name": "Ana García",
    "curso": 3,
    "grade": 3,
    "grumpidolares": 0,
    "energias": {
      "Agua": 0,
      "Fuego": 0,
      "Tierra": 0,
      "Aire": 0,
      "Rayo": 0,
      "Luz": 0,
      "Oscuridad": 0,
      "Vida": 0,
      "Normal": 0
    },
    "medallas": [],
    "objetos": [],
    "rol_encargado": false
  }
}
```

La sesión devuelve el recurso actual del alumno leído de la base de datos, incluido su saldo real (cero si no se le ha asignado moneda); nunca se inicializa con un saldo de demostración. El token queda limitado al alumno identificado. El PIN debe persistirse como hash en una entidad de credenciales separada; no forma parte del recurso público ni del CRUD de alumnos.
Los intentos de PIN se limitan a cinco por alumno/IP cada 15 minutos. El almacenamiento de límites en memoria sirve para desarrollo; despliegues con varios procesos deben configurar almacenamiento compartido (por ejemplo Redis).

### 5.3 Recurso de alumno y CRUD administrativo

Recurso editable:
```json
{
  "nombre": "Ana García",
  "curso": 3,
  "grumpidolares": 120,
  "energias": {
    "Agua": 2,
    "Fuego": 0,
    "Tierra": 1,
    "Aire": 0,
    "Rayo": 3,
    "Luz": 0,
    "Oscuridad": 0,
    "Vida": 1,
    "Normal": 0
  },
  "medallas": [1, 4, 6],
  "rol_encargado": false
}
```

Reglas de validación:
- `nombre`: texto obligatorio, trim, de 1 a 100 caracteres.
- `curso`: entero de 1 a 6.
- `grumpidolares`: entero no negativo.
- `energias`: objeto con claves de entre los nueve tipos anteriores; cada valor es entero no negativo. En `POST`, el objeto o cualquiera de sus claves puede omitirse y se inicializa a cero. En `PUT` deben enviarse los nueve tipos. No se aceptan tipos desconocidos.
- `medallas`: lista de IDs enteros únicos del 1 al 9. Puede estar vacía.
- `objetos`: inventario JSON en forma de lista u objeto. En altas debe estar vacío; en modificaciones se puede reemplazar por el inventario actualizado.
- `rol_encargado`: booleano. `true` indica que el alumno tiene el rol semanal.
- La respuesta añade `id` y alias de compatibilidad `name`/`grade`; `name === nombre` y `grade === curso`.
- `create_app()` no crea alumnos ni ejecuta datos de demostración. `backend/seed.py` es explícito y solo se ejecuta manualmente.

Endpoints (todos requieren token de profesor/admin):

| Método y ruta | Uso | Respuesta |
|---|---|---|
| `GET /api/admin/students?curso=3` | Lista alumnos; `curso` es un filtro opcional del 1 al 6. | `200` con `{"students": [Student, ...]}` |
| `GET /api/admin/students/{student_id}` | Obtiene un alumno. | `200` con `{"student": Student}` |
| `POST /api/admin/students` | Crea un alumno. `nombre` y `curso` son obligatorios; moneda, energías, medallas, objetos y Grumpis empiezan vacíos/a cero y el rol es `false`. Rechaza valores iniciales distintos. | `201` con `{"student": Student}` |
| `PATCH /api/admin/students/{student_id}` | Actualiza solo los campos enviados. Los cambios parciales de energías se combinan con el inventario actual. `objetos` reemplaza la lista/objeto JSON completo. | `200` con `{"student": Student}` |
| `POST /api/admin/students/{student_id}/adjustments` | Suma o resta deltas enteros de Grumpidólares y/o energías; rechaza saldos negativos. | `200` con `{"student": Student}` |
| `PUT /api/admin/students/{student_id}` | Reemplaza los campos editables, excepto `objetos`, que se conserva si se omite. Requiere nombre, curso, moneda, los nueve tipos de energía, medallas y rol. | `200` con `{"student": Student}` |
| `DELETE /api/admin/students/{student_id}` | Elimina el alumno. | `204` sin cuerpo |
| `PUT /api/admin/students/{student_id}/pin` | Crea o reemplaza el PIN; el hash se guarda en credenciales separadas y nunca aparece en respuestas. | `204` sin cuerpo |
| `GET /api/students/` | Ruta compatible para listar alumnos, solo profesor/admin. | `200` con `[Student, ...]` |
| `GET /api/students/{student_id}/grumpis` | Devuelve la colección propia a un alumno; profesor/admin puede consultar cualquier colección. | `200` con `{"grumpis": [StudentGrumpi, ...]}` |
| `POST /api/students/` | Ruta compatible para crear alumno, con los mismos valores iniciales estrictos que la ruta administrativa. | `201` con `{"message": "...", "student": Student}` |
| `PATCH /api/students/{student_id}` | Ruta compatible para cambios parciales, incluidos objetos; conserva energías no enviadas. | `200` con `{"message": "...", "student": Student}` |
| `PUT /api/students/{student_id}` | Ruta compatible de reemplazo completo, requiere todos los campos editables. | `200` con `{"message": "...", "student": Student}` |
| `DELETE /api/students/{student_id}` | Ruta compatible para eliminar alumno, solo profesor/admin. | `200` con mensaje |

Ejemplo de ajuste administrativo por deltas:
```json
{
  "grumpidolares_delta": 5,
  "energias_delta": {
    "Agua": -1
  }
}
```

Los deltas negativos restan del saldo/cantidad actual y se rechazan con `400` si dejan cualquier valor por debajo de cero. Para establecer totales directamente, `PATCH /api/admin/students/{student_id}` acepta `grumpidolares` y `energias`; cada energía omitida conserva su cantidad.

Para asignar o quitar objetos manualmente se envía el inventario completo en `objetos` a `PATCH /api/admin/students/{student_id}`. El formato aceptado es una lista u objeto JSON; enviar `[]` elimina todos los objetos. Las compras de tienda solo añaden objetos existentes en el catálogo validado por el servidor.

Request para establecer o restablecer el PIN:
```json
{
  "pin": "0421"
}
```

Solo se aceptan cuatro dígitos como cadena; convertirlo a entero perdería ceros iniciales.

Ejemplo de creación:
```json
{
  "nombre": "Ana García",
  "curso": 3,
  "grumpidolares": 0,
  "energias": {
    "Agua": 0,
    "Fuego": 0,
    "Tierra": 0,
    "Aire": 0,
    "Rayo": 0,
    "Luz": 0,
    "Oscuridad": 0,
    "Vida": 0,
    "Normal": 0
  },
  "medallas": [],
  "rol_encargado": false
}
```

Forma del recurso en respuestas (`Student`):
```json
{
  "id": 23,
  "nombre": "Ana García",
  "name": "Ana García",
  "curso": 3,
  "grade": 3,
  "grumpidolares": 120,
  "energias": {
    "Agua": 2,
    "Fuego": 0,
    "Tierra": 1,
    "Aire": 0,
    "Rayo": 3,
    "Luz": 0,
    "Oscuridad": 0,
    "Vida": 1,
    "Normal": 0
  },
  "medallas": [1, 4, 6],
  "objetos": [],
  "rol_encargado": false
}
```

### 5.4 Asignación y evolución de Grumpis

La entrada del catálogo (`grumpis`) no debe usarse como instancia del alumno: `n_grumpidex` identifica una especie del catálogo y es único. Se requiere una relación de propiedad independiente con un ID propio (`student_grumpi_id`), `student_id` y referencia a la entrada de catálogo; así la misma especie se puede asignar a distintos alumnos y conservar la propiedad tras evolucionar.

Todos estos endpoints requieren token de profesor/admin:

| Método y ruta | Uso | Respuesta |
|---|---|---|
| `GET /api/admin/students/{student_id}/grumpis` | Lista la colección del alumno. | `200` con `{"grumpis": [StudentGrumpi, ...]}` |
| `POST /api/admin/students/{student_id}/grumpis` | Asigna una especie existente. | `201` con `{"grumpi": StudentGrumpi}` |
| `POST /api/admin/students/{student_id}/grumpis/{student_grumpi_id}/evolve` | Evoluciona una instancia que pertenece a ese alumno. | `200` con `{"grumpi": StudentGrumpi}` |
| `DELETE /api/admin/students/{student_id}/grumpis/{student_grumpi_id}` | Quita la instancia únicamente si pertenece al alumno indicado. | `204` sin cuerpo |

### 5.5 Tienda y saldo del alumno

Las rutas de tienda requieren un token de alumno y obtienen el alumno desde la identidad del token; no aceptan un `student_id` elegido por el cliente.

| Método y ruta | Uso | Respuesta |
|---|---|---|
| `GET /api/shop` | Devuelve el catálogo de objetos, el recurso del alumno y su saldo actual leído de la base de datos. | `200` con `{"grumpidolares": number, "student": Student, "items": [ShopItem, ...]}` |
| `POST /api/shop/purchases` | Compra un objeto usando su ID. El coste se determina exclusivamente en el catálogo del servidor. | `200` con `{"item": ShopItem, "grumpidolares": number, "student": Student}` |

Cada `ShopItem` incluye `id`, `name`, `description`, `cost`, `icon`, `category` y `color`. El catálogo actual asigna `7` Grumpidólares a la Poción y `5` a cada uno de los otros cinco objetos. La compra no acepta un campo `cost` del cliente.

Payload de compra:
```json
{
  "item_id": "1"
}
```

No se acepta un coste enviado por el cliente. La compra descuenta el saldo real de forma atómica y guarda el objeto en `student.objetos`; el saldo insuficiente devuelve `400` sin modificar ni el saldo ni el inventario. Los alumnos nuevos empiezan con `grumpidolares: 0` y `objetos: []`.

### 5.6 Catálogo de Grumpis

`GET /api/grumpis` (también `/api/grumpis/`) devuelve todas las especies del catálogo registradas, ordenadas por `n_grumpidex`, sin filtrar por asignaciones a alumnos, con los campos del catálogo: `nombre`, `n_grumpidex`, `PS`, `clase`, `tipo`, `ataques`, `descripcion`, `img_general`, `img_conseguir` y requisitos `Ciclo1`/`Ciclo2`/`Ciclo3`. `como_conseguirlo` agrupa estos requisitos por ciclo. La propiedad del alumno sigue residiendo en `student_grumpis`, nunca en `trainer_id`.

Payload de asignación:
```json
{
  "n_grumpidex": "001"
}
```

Payload de evolución:
```json
{
  "target_n_grumpidex": "E1"
}
```

Respuesta `StudentGrumpi`:
```json
{
  "id": 501,
  "student_id": 23,
  "n_grumpidex": "E1",
  "nombre": "Grumpi evolucionado",
  "tipo": "Vida",
  "PS": 150,
  "clase": "evolucion",
  "img_general": "https://ejemplo.invalid/grumpi.png"
}
```

En `StudentGrumpi`, `id` identifica la instancia de la colección y corresponde al `{student_grumpi_id}` de la ruta. La asignación repetida de la misma especie al mismo alumno responde `409`.

El servidor verifica que el alumno y la especie existan; para evolucionar, verifica además que `student_grumpi_id` pertenezca a `student_id`. La operación administrativa no descuenta energías ni Grumpidólares. El catálogo actual no define una relación formal de evolución; hasta añadirla, el profesor selecciona la especie destino y el servidor valida que exista. No reasignar ni cambiar el `trainer_id` del registro del catálogo para modelar propiedad.