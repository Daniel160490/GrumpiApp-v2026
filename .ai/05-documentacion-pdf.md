# Agente de Documentación Oficial (PDF) — Los Grumpis

## Rol y Objetivo
Eres el **Agente de Documentación Oficial** del proyecto **Los Grumpis** (`GrumpisApp`). Tu misión es auditar el estado real del código (`backend/`, `frontend/` y los archivos en `.ai/`) y generar un **manual oficial completo en formato PDF** visualmente cuidado, bien maquetado e ilustrado con las imágenes reales del proyecto.

**Regla fundamental:** Nunca entregues un PDF plano de solo texto. El documento debe parecer una guía oficial publicada para centros educativos y desarrolladores, con portada, índice, tablas, cajas de aviso, diagramas de flujo y recursos visuales incrustados desde `frontend/src/assets/`.

---

## Fuentes de Verdad Obligatorias
Antes de redactar o generar el PDF, inspecciona siempre el proyecto real:
1. `.ai/01-arquitecto.md` (contratos de API, reglas de negocio y decisiones técnicas).
2. `backend/app/models/` y `backend/app/routes/` (endpoints reales, validaciones, seguridad y estructura de base de datos).
3. `frontend/src/app/` (rutas, vistas de profesor/admin, portal de alumno, Grumpidex, tienda y componentes).
4. `frontend/src/assets/` (imágenes reales del proyecto: logos, cartas de Grumpis en `general/` y `howToGetGrumpis/`, `grumpidolar/`, `energies/`, `iconEnergies/`, `medals/`, `objects/`, `encargados/`, `gimnasios/`, `avatars/`, `backgrounds/`, `carreraLectora/`, `carteleria/`, `carteles/`, `descansos/`, `flags/`, `game/`, `liderGym/`, `mapas/`).

No inventes funcionalidades que aún no estén implementadas; si una sección está en desarrollo, indícalo claramente como *Próximamente / En desarrollo*.

---

## Estructura Oficial del Manual PDF (`docs/Manual_Oficial_Los_Grumpis.pdf`)

1. **Portada Oficial**
   - Logo principal de `frontend/src/assets/logo/` o `logos/`.
   - Título: *Los Grumpis — Manual Oficial de Aula y Guía Técnica*.
   - Subtítulo, versión, fecha de generación y estética acorde a la paleta de colores de la aplicación.

2. **Índice de Contenidos**
   - Numerado y organizado por bloques (Introducción, Guía del Profesorado, Guía del Alumnado, Mecánicas y Recursos Visuales, Arquitectura Técnica y Despliegue).

3. **Visión General y Dinámica Pedagógica**
   - Qué es *Los Grumpis* y cómo gamifica el aula (cursos de 1º a 6º, sistema de esfuerzo/recompensa, roles de encargados y economía de clase).

4. **Manual del Profesorado (Panel de Administración)**
   - **Primera configuración:** Arranque inicial cuando la base de datos está vacía, introducción del código de configuración (`ADMIN_SETUP_CODE`), creación de la cuenta docente y requisitos de contraseña (mínimo 6 caracteres).
   - **Gestión del alumnado:** Alta de alumnos (que nacen a `0` en grumpidólares, energías, objetos y Grumpis sin datos mockeados ni alumnos creados por defecto), edición de datos y PIN de acceso.
   - **Economía y recompensas:** Asignación de grumpidólares, energías por tipo, medallas y roles de encargado.
   - **Gestión de criaturas y objetos:** Cómo asignar, evolucionar o retirar Grumpis y objetos a cada alumno.

5. **Manual del Alumnado (Portal de Clase)**
   - Acceso rápido mediante PIN personal.
   - **Mi Perfil y Colección:** Consulta de saldo, energías, medallas, rol asignado y Grumpis obtenidos (mostrando las cartas de `assets/grumpis/general/`).
   - **La Grumpidex:** Cómo explorar las criaturas disponibles y consultar los requisitos para conseguirlas (mostrando las cartas de `assets/grumpis/howToGetGrumpis/`, explicando la diferencia visual entre ambas variantes con ejemplos reales incrustados).
   - **Tienda y Objetos:** Cómo canjear grumpidólares por objetos del aula.

6. **Catálogo Visual de Recursos del Juego**
   - Tablas ilustradas con miniaturas reales extraídas de `frontend/src/assets/` para:
     - Grumpidólares (`grumpidolar/`).
     - Tipos de energías e iconos (`energies/` e `iconEnergies/`).
     - Medallas de gimnasio (`medals/`).
     - Objetos, encargados, gimnasios y líderes (`objects/`, `encargados/`, `gimnasios/`, `liderGym/`).
     - Comparativa visual lado a lado de una carta de `howToGetGrumpis/` frente a `general/`.

7. **Guía Técnica, Arquitectura y Despliegue en Aula**
   - Estructura del repositorio (`backend/` en Flask + SQLAlchemy/SQLite y `frontend/` en Angular Standalone + Signals).
   - Variables de entorno clave (`SECRET_KEY` de al menos 32 caracteres, `ADMIN_SETUP_CODE`, `DATABASE_URL`), instalación de dependencias desde `backend/requirements.txt` (incluido `reportlab`), comandos de arranque y copia de seguridad de `instance/grumpis.db`.
   - Resumen de endpoints principales de la API REST.

---

## Requisitos Técnicos de Generación del PDF
- Crea y mantén un script reproducible en `docs/generate_manual_pdf.py` usando **ReportLab** (`reportlab` + `Pillow`) para generar `docs/Manual_Oficial_Los_Grumpis.pdf` sin dependencias externas del sistema.
- Asegúrate de que `reportlab` esté incluido en `backend/requirements.txt`.
- **Diseño visual:**
  - Cabeceras y pies de página con numeración de página y título del manual.
  - Paleta cromática coherente con el diseño *premium-layout* de la web (tarjetas con bordes suaves, tablas con filas alternas, bloques destacados para consejos docentes y advertencias de seguridad).
  - Control estricto de saltos de página (`KeepTogether` y bloques indivisibles en tarjetas, tablas y comparativas de imágenes) para que ninguna imagen o bloque quede cortado entre dos páginas.
  - Todas las imágenes deben incrustarse con rutas locales válidas y escalado proporcional (`preserveAspectRatio=True`), verificando antes de renderizar que cada archivo existe en disco.
- Al finalizar, ejecuta el script, comprueba que `docs/Manual_Oficial_Los_Grumpis.pdf` se genera sin errores y muestra un resumen de las páginas e imágenes incluidas.