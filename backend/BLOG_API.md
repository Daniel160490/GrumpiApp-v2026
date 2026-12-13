# API del blog

Todos los endpoints requieren `Authorization: Bearer <access_token>`. Se crean las
tablas al iniciar mediante `db.create_all()`, sin alterar datos existentes.

## Profesor o administrador

Las entradas pertenecen exclusivamente a la cuenta que las crea, incluso para
cuentas de administrador. El centro procede de la cuenta y puede ser `null`.

- `POST /api/blog/posts`: cuerpo JSON
  `{"curso":3,"titulo":"Título","descripcion":"Texto","imagenes":["referencia-1","referencia-2"]}`.
  `curso` es un entero de 1 a 6; `titulo` y `descripcion` son texto no vacío
  (título de hasta 200 caracteres). `imagenes` es opcional: admite de 0 a 2
  referencias externas de hasta 2048 caracteres o imágenes `data:` devueltas por
  esta API. Respuesta `201`:
  `{"post":{"id":1,"teacher_id":1,"center_id":1,"curso":3,"titulo":"Título","descripcion":"Texto","imagenes":["referencia-1","referencia-2"],"created_at":"2026-01-01T10:00:00.000000Z"}}`.
- `GET /api/blog/posts?curso=3`: `curso` es opcional. Respuesta `200`:
  `{"posts":[... ]}`, ordenadas de más reciente a más antigua.
- `GET /api/blog/posts/<id>`: respuesta `200` con `{"post":{...}}`.
- `PATCH /api/blog/posts/<id>` modifica solo los campos enviados; `PUT` requiere
  `curso`, `titulo` y `descripcion` y sustituye las imágenes por `[]` si se omiten.
  Ambos devuelven `200` con `{"post":{...}}`.
- `DELETE /api/blog/posts/<id>` elimina la entrada y sus lecturas; devuelve `204`.

No se aceptan campos adicionales. Los recursos de otros profesores devuelven `404`.

### Subida de archivos

`POST /api/blog/posts`, `PUT` y `PATCH /api/blog/posts/<id>` también aceptan
`multipart/form-data`: los campos `curso`, `titulo` y `descripcion` son texto;
`imagenes` es opcional y contiene una lista JSON de referencias que se quieran
conservar; `archivos` puede repetirse para incluir archivos nuevos. En `PATCH`,
si se omite `imagenes`, los archivos nuevos se añaden a los ya existentes. En
`PUT`, si se omite, solo se conservan los archivos nuevos. La suma de imágenes
existentes seleccionadas y archivos nuevos no puede superar dos. Para eliminar
imágenes, envía `imagenes` con la lista deseada, incluso `[]`.

Los archivos deben ser PNG, JPEG, GIF o WebP válidos, de hasta 2 MiB cada uno,
con anchura y altura no mayores de 4096 píxeles y hasta 16 millones de píxeles.
Se verifica su contenido, no el nombre ni el MIME declarado. La petición completa
admite hasta 6 MiB y requiere `Content-Length` (`413` si supera el límite,
`411` si falta). Se guardan en la base de datos junto a la entrada y se devuelven
en `imagenes` como URL `data:image/...;base64,...`; no requieren archivos
locales ni un endpoint público. La subida es atómica con los demás cambios.
Los clientes que editen entradas con imágenes subidas deben admitir y conservar
estas URL `data:`; no basta con validar enlaces HTTP.

## Alumno

Solo se muestran entradas que coinciden con el `teacher_id`, `center_id` y
`curso` actuales del alumno. Un alumno sin profesor no ve entradas.

- `GET /api/blog/student/posts`: respuesta `{"posts":[{...,"leida":false}]}`.
- `GET /api/blog/student/unread`: respuesta
  `{"unread_count":1,"has_unread":true}`.
- `POST /api/blog/student/posts/<id>/read`: marca una entrada visible como leída
  para ese alumno; es idempotente y responde `{"post_id":1,"leida":true}`.
  Una entrada no visible devuelve `404`. La lectura de un alumno no afecta a
  los demás. Editar una entrada no la convierte en nueva; al cambiar de curso,
  solo se cuentan las entradas visibles en el curso actual.

Datos no válidos devuelven `400`; sin sesión válida `401`; rol no permitido
`403`. Los errores tienen formato `{"error":{"code":"...","message":"..."}}`.
