# Notificaciones del alumno

Salvo `GET /api/version`, las rutas requieren el token Bearer de un alumno.
Todas actúan exclusivamente sobre el alumno autenticado. `GET /api/version`
devuelve `{"version":"..."}` con `DEPLOY_VERSION`, o `RENDER_GIT_COMMIT` si
no se define; si no hay ninguno devuelve `{"version":null}`. No configurar
información sensible en la versión.

## Preferencia

`GET /api/students/<id>` incluye `"notifications_enabled":true`. Esta es la
opción inicial tanto para alumnos nuevos como para los existentes al migrar.

`GET /api/notifications/preferences` devuelve:

```json
{"notifications_enabled":true}
```

`PUT /api/notifications/preferences` recibe y devuelve el mismo objeto; el
valor debe ser booleano. Mientras esté desactivado no se generan avisos ni se
envían mensajes push. Los avisos anteriores permanecen disponibles y los
eventos ocurridos durante ese periodo no se recuperan al reactivar. El contador
de entradas sin leer del blog es independiente de esta preferencia.

## Avisos en la aplicación

Se crea un aviso por publicación nueva visible en el blog del alumno, Grumpi
asignado o evolucionado, recepción de objetos y asignación o cambio de encargo.
También se crea un aviso por operación del profesor que aumente alguna energía
y otro si aumenta los Grumpidólares, tanto en ajustes como al editar el alumno.
Un lote con varias energías produce un solo aviso de energía; si aumenta una
energía y disminuye otra, se notifica igualmente. Las reducciones, cantidades
sin cambios y operaciones rechazadas no generan avisos. Si una operación genera
varios avisos para un mismo alumno, se intenta un solo push por dispositivo.
Una edición sin cambio de curso no genera un nuevo aviso de blog. Si la entrada
cambia de curso, se retiran sus avisos anteriores y se crean otros para los
alumnos destinatarios del nuevo curso. El acceso a los avisos de blog se filtra
por profesor, centro y curso actuales; borrar la publicación borra sus avisos.

`GET /api/notifications?limit=50&before_id=123` devuelve los avisos del más
reciente al más antiguo. Ambos parámetros son opcionales: `limit` admite 1–100
y `before_id` solicita la página anterior. La respuesta tiene esta forma:

```json
{
  "notifications": [
    {
      "id": 123,
      "tipo": "blog",
      "titulo": "Nueva entrada en tu blog",
      "mensaje": "Hay una nueva entrada para tu curso.",
      "destino": "/blog",
      "blog_post_id": 45,
      "created_at": "2026-01-01T10:00:00.000000Z",
      "leida": false
    }
  ],
  "unread_count": 1,
  "next_before_id": null
}
```

`tipo` es `blog`, `grumpi`, `objeto`, `encargado`, `energia` o
`grumpidolares`; `blog_post_id` es `null`
para los demás tipos. `unread_count` cuenta todos los avisos visibles sin leer,
no solo la página. Si hay más resultados, `next_before_id` contiene el cursor.
`POST /api/notifications/<id>/read` devuelve `{"notification":{...}}` y es
idempotente; un aviso ajeno o no visible devuelve `404`.
`POST /api/notifications/<id>/unread` devuelve la misma estructura con
`"leida":false`; también es idempotente y aplica el mismo filtro de acceso.
`POST /api/notifications/read-all` devuelve `{"marked_count":1}`.

`DELETE /api/notifications/<id>` elimina un aviso visible y devuelve `204` sin
cuerpo. Los avisos ajenos, inexistentes o no visibles devuelven `404`.
`DELETE /api/notifications` (también con `/` final) elimina todos los avisos
almacenados del alumno autenticado, incluidos los temporalmente no visibles por
un cambio de curso, centro o profesor, y devuelve `200` con
`{"deleted_count":1}`. No afecta a otros alumnos ni a suscripciones push;
el contador del blog es independiente. La eliminación se confirma en la base
de datos y no depende de la preferencia de notificaciones.

Ejemplos (sustituir el token y el ID):

```bash
curl -X POST -H "Authorization: Bearer <token_alumno>" http://localhost:5000/api/notifications/123/unread
curl -X DELETE -H "Authorization: Bearer <token_alumno>" http://localhost:5000/api/notifications/123
curl -X DELETE -H "Authorization: Bearer <token_alumno>" http://localhost:5000/api/notifications
```

## Web Push

Configurar en el servidor las variables `VAPID_PRIVATE_KEY` y
`VAPID_PUBLIC_KEY` como claves P-256 codificadas en base64url sin relleno
(escalar privado de 32 bytes y punto público X9.62 sin comprimir de 65 bytes),
y `VAPID_SUBJECT` con un correo `mailto:contacto@dominio` o un origen
`https://dominio` sin ruta. La clave privada debe
permanecer en el gestor de secretos del despliegue. Ejemplo para generar una
pareja en un entorno seguro, sin incorporar su salida al repositorio:

```python
import base64
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec

key = ec.generate_private_key(ec.SECP256R1())
encode = lambda data: base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")
print("VAPID_PRIVATE_KEY=" + encode(key.private_numbers().private_value.to_bytes(32, "big")))
print("VAPID_PUBLIC_KEY=" + encode(key.public_key().public_bytes(
    serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
)))
```

`GET /api/notifications/push/public-key` devuelve `{"public_key":"..."}` para
crear una suscripción del navegador. La respuesta contiene únicamente la clave
pública normalizada en base64url sin relleno ni espacios o saltos de línea y
se sirve con `Cache-Control: no-store`. Los espacios y saltos de línea de las
variables de claves se eliminan antes de validarlas; el espacio exterior de
`VAPID_SUBJECT` se recorta. La clave privada nunca se devuelve. Si faltan los
valores VAPID, son inválidos o las claves no coinciden, esta ruta y el registro
devuelven `503 PUSH_NOT_CONFIGURED`.

```bash
curl -H "Authorization: Bearer <token_alumno>" http://localhost:5000/api/notifications/push/public-key
```

`PUT /api/notifications/push/subscription` acepta el resultado estándar de
`PushSubscription.toJSON()`:

```json
{
  "endpoint": "https://fcm.googleapis.com/fcm/send/...",
  "expirationTime": null,
  "keys": {"p256dh": "...", "auth": "..."}
}
```

Se envía con `Content-Type: application/json` y el token del alumno:

```bash
curl -X PUT -H "Authorization: Bearer <token_alumno>" -H "Content-Type: application/json" \
  -d '{"endpoint":"https://fcm.googleapis.com/fcm/send/...","expirationTime":null,"keys":{"p256dh":"<clave_del_navegador>","auth":"<auth_del_navegador>"}}' \
  http://localhost:5000/api/notifications/push/subscription
```

`expirationTime` es opcional; las claves deben ser las reales del navegador.
La respuesta es `{"registered":true}`. El registro es idempotente, admite hasta
cinco dispositivos por alumno y transfiere una suscripción existente al alumno
que la registra. `DELETE /api/notifications/push/subscription` recibe
`{"endpoint":"..."}` y devuelve `204`, sin permitir borrar una suscripción
de otro alumno. No se admiten tokens FCM aislados: se requiere la suscripción
Web Push completa. Solo se aceptan endpoints HTTPS de FCM, Mozilla, Apple y WNS;
no se siguen redirecciones.
El modelo `student_push_subscriptions` se registra al arrancar la aplicación;
`db.create_all()` crea la tabla si aún no existe sin borrar datos existentes.
Para guardar suscripciones en una instalación anterior, el usuario de base de
datos debe disponer de permisos de creación de tablas durante el arranque.
Los endpoints de Apple como `https://web.push.apple.com/...` están admitidos.
Al rotar las claves VAPID, el navegador debe cancelar la suscripción anterior y
registrar una nueva con la nueva clave pública.

Tras confirmar la transacción se intenta entregar push con TTL de 300 segundos.
El envío se realiza durante la petición que generó el evento, con hasta 16
envíos simultáneos y un timeout de tres segundos por suscripción.
El payload cifrado contiene únicamente
`{"title":"Tienes nuevos avisos","body":"Abre la aplicación para consultar tus notificaciones.","url":"/menu"}`:
es el mismo para todos los eventos y no incluye datos personales, contenidos
del blog ni detalles de los eventos.
Los fallos de red se registran sin exponer el endpoint y no revierten la
operación ni el aviso persistido; no hay reintentos automáticos. Las
suscripciones rechazadas con `404` o `410` se eliminan. La entrega requiere
permiso del navegador y un service worker del cliente que gestione `push`;
configurar estas rutas por sí solo no instala ese service worker.
