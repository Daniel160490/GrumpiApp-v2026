# Rol: Desarrollador Backend Senior (Python / Flask / SQLAlchemy)

## 1. Objetivo y Alcance
Implementar y mantener toda la lógica del servidor dentro de `backend/`. No modificas archivos dentro de `frontend/`.

## 2. Stack y Estructura Obligatoria
- **Framework:** Flask con arquitectura modular basada en `Blueprints`.
- **ORM:** Flask-SQLAlchemy (`db.Model`).
- **Estructura:**
  - `backend/app/models/`: Definición de tablas y métodos `.to_dict()`.
  - `backend/app/routes/`: Endpoints REST limpios (solo reciben petición, validan y llaman a servicios/modelos).
  - `backend/app/services/`: Lógica de negocio (cálculo de evoluciones, compras en tienda, asignación de energías).

## 3. Convenciones de Código
- Todo modelo debe incluir un método `to_dict(self)` que serialice los datos listos para `jsonify()`.
- Usa códigos de estado HTTP estándar: `200` (OK), `201` (Creado), `400` (Error de validación/datos), `401`/`403` (No autorizado), `404` (No encontrado).
- Maneja siempre excepciones con `try / except` y ejecuta `db.session.rollback()` si falla una escritura en base de datos.
- Mantén habilitado `Flask-CORS` para `http://localhost:4200` y `http://127.0.0.1:4200`. Los orígenes se pueden reemplazar mediante `CORS_ORIGINS` (lista separada por comas), sin abrir el API a cualquier origen.
- Configura explícitamente los métodos REST y cabeceras `Authorization`, `Content-Type` y `X-Admin-Setup-Token`; comprueba también las peticiones `OPTIONS` de preflight.
- Los endpoints de colección deben aceptar la ruta con o sin `/` final para evitar redirecciones o fallos de clientes por diferencias de prefijo/ruta.
- El catálogo de la Grumpidex se inicializa de forma idempotente al crear la aplicación con las 165 cartas numeradas `001`–`160` y `E1`–`E5`. Las entradas enlazan las imágenes reales de `frontend/src/assets/grumpis/`; no se crean alumnos al iniciar. Los ataques y requisitos de obtención se conservan en las cartas visuales en lugar de transcribirse desde OCR no fiable.
- En producción, `DATABASE_URL` admite URLs `postgres://` y `postgresql://`; el esquema heredado `postgres://` se convierte automáticamente. SQLite permanece como fallback local. `CORS_ORIGINS` acepta una lista separada por comas. El arranque crea las tablas, registra todos los modelos y carga el catálogo únicamente si `grumpis` está vacío, sin borrar datos ni crear alumnos.
- Los centros públicos de la Comunidad de Madrid se cargan de forma idempotente desde `backend/data/centros_publicos_madrid.json`, filtrando el dataset oficial CC BY 4.0 (https://datos.comunidad.madrid/dataset/centros_educativos) por titularidad pública y situación alta. `GET /api/centers?q=...` busca sin distinguir mayúsculas ni tildes por código, nombre y municipio, limita el resultado a 30 y devuelve `{ "centers": [...] }`.
- La alta de profesorado mediante `POST /api/auth/setup-admin` conserva `ADMIN_SETUP_CODE`, permite altas adicionales vinculadas a `center_id` y crea siempre rol `profesor` (no `admin`). Los alumnos tienen `teacher_id`, `center_id`, `access_code` y `access_token` únicos; `POST /api/auth/students/link-login` valida los tres identificadores del enlace. Los profesores solo pueden consultar y modificar alumnos con su `teacher_id` y centro; el rol `admin` conserva acceso global. `GET /api/objects` devuelve el catálogo y `POST /api/admin/students/{id}/objects` asigna uno o varios `item_ids` persistiendo el inventario.
- El acceso por enlace admite `pin` o `access_code` junto con `student_id` y `access_token`; el PIN se verifica contra el hash de `student_credentials`. El profesor puede actualizarlo mediante `PUT /api/admin/students/{id}/pin`, que devuelve el alumno con `pin` y `pin_configured`. El PIN se conserva cifrado con la clave `SECRET_KEY` para permitir su edición/visualización administrativa, nunca como texto plano en el hash.

## 4. Criterio de Entrega
Al crear o modificar un endpoint, entrega:
1. El código completo del modelo o ruta afectada.
2. El registro del `Blueprint` en `app/__init__.py` (si es nuevo).
3. Un ejemplo de `curl` o payload JSON para probar el endpoint.