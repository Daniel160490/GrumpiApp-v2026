# 👾 Los Grumpis: Plataforma Educativa Gamificada

¡Bienvenidos al repositorio oficial de **Los Grumpis**! Este proyecto es una plataforma web innovadora diseñada para transformar la experiencia educativa en el aula a través de la gamificación, el compromiso y la responsabilidad compartida entre profesorado y alumnado.

## 🚀 ¿Qué es Los Grumpis?
Los Grumpis es una herramienta integral que permite a los docentes gestionar el progreso de sus alumnos, fomentar buenos hábitos y crear un ecosistema de aprendizaje dinámico. La plataforma utiliza mecánicas de juego para motivar a los estudiantes a mejorar su rendimiento académico y su actitud en el día a día.

## 🎯 ¿Para qué sirve?
* **Gestión de Aula:** Los docentes pueden administrar alumnos por ciclos (1º a 6º de Primaria) y registrar sus progresos.
* **Sistema de Recompensas:** Los alumnos acumulan Grumpidólares y Energías mediante actividades de aula, los cuales pueden canjear en la tienda oficial por mejoras y objetos.
* **Responsabilidad:** Los estudiantes asumen roles de "Encargados" con tareas específicas, fomentando la autonomía.
* **Comunicación:** El blog integrado permite al profesor compartir noticias y actualizaciones importantes con su comunidad.

## 🛠 Tecnologías Utilizadas
Este proyecto está construido con un stack tecnológico moderno enfocado en la escalabilidad y la experiencia de usuario:

* **Frontend:** [Angular](https://angular.dev/) (Framework principal con componentes standalone).
* **UI/UX:** [Angular Material](https://material.angular.io/) (para una interfaz limpia y profesional).
* **Estilos:** SCSS (con un enfoque en diseño "premium" y adaptativo).
* **Lógica Reactiva:** Signals de Angular para una gestión de estado eficiente.
* **Internacionalización:** [@ngx-translate](https://github.com/ngx-translate/core) para soporte multi-idioma.

## Accesos

El alumnado accede desde `/` (o `/login`). El profesorado inicia sesión o crea
su cuenta exclusivamente en `/admin`; si ya tiene sesión activa, se abre el
panel de administración. La ruta anterior `/admin/login` redirige a `/admin`.
El alta requiere el código de configuración del servidor y seleccionar un centro.

Los enlaces personales nuevos utilizan `/acceso/<token>?student_id=<id>&center_id=<id>`.
El identificador del alumno es obligatorio para la API; el centro es opcional.
Los enlaces anteriores `/login?center_id=<id>&student_id=<id>&access_token=<token>`
siguen siendo válidos. Tras autenticar un enlace personal, cerrar sesión vuelve
a su pantalla de PIN en esa pestaña; nunca se almacena el PIN.

## Actualizaciones y notificaciones

Antes de cada despliegue, actualiza `src/assets/release-notes.json` con las
mejoras en español e inglés. El despliegue de Vercel ejecuta `npm run build`:
requiere `GRUMPIS_API_BASE_URL` y genera un identificador único y el manifiesto
`version.json` en la raíz pública, con `version`, `releasedAt` (fecha ISO 8601),
`changelog` (lista de textos en español) y `changelogEn` (traducción opcional).
La versión activa se incorpora al bundle; Ajustes consulta el manifiesto sin
caché y ofrece actualizar cuando los identificadores difieren. También se genera
temporalmente `assets/deployment.json` para que las versiones anteriores puedan
detectar el cambio. Las compilaciones ejecutadas directamente con `ng build` no
generan estos manifiestos y no sirven para comprobar actualizaciones.

Las notificaciones dentro de la app usan la preferencia del alumno en el
servidor. Para recibir push, el backend debe tener configuradas las claves VAPID;
el navegador necesita HTTPS (o localhost), permiso del usuario y soporte Web Push.
En iPhone/iPad puede ser necesario instalar la app en la pantalla de inicio.
El service worker gestiona avisos, pero no proporciona funcionamiento sin conexión.
Los avisos push usan el título y el cuerpo recibidos del servidor; si faltan o
contienen el nombre genérico anterior, se muestran textos descriptivos sin
repetir el nombre que añade el dispositivo. Al abrir la app se comprueba si hay
una actualización del worker ya registrado, sin solicitar permisos nuevos ni
crear otra suscripción. El manifest conserva la identidad y los iconos de la app.
En iOS/iPadOS 16.4 o posterior, añade la web a la pantalla de inicio desde
Safari y ábrela desde su icono antes de solicitar permiso push. Ajustes indica
si falta la configuración VAPID, el navegador no admite push, falla el service
worker o el servidor no puede guardar la suscripción. Los avisos dentro de la
app permanecen activos aunque push falle; se puede reintentar desde Ajustes.

## Colecciones y ajustes

El perfil muestra hasta dos Grumpis y dos objetos; «Ver todos» abre cada
colección y permite consultar sus detalles. Las fechas antiguas desconocidas
se indican como no disponibles. Las entregas de objetos son un historial, no
una lista de las unidades que aún quedan.

El profesorado puede añadir varias energías en una sola operación desde la
tabla de ajustes de cada alumno. El modo oscuro del panel del profesor se
guarda por separado del modo oscuro del alumno en ese navegador.

En Ajustes y en el panel del profesor se puede ampliar el texto, aumentar el
espaciado y activar el alto contraste. Estas opciones se guardan en el
navegador del dispositivo y se aplican en toda la aplicación; no cambian los
ajustes independientes del modo oscuro ni se sincronizan entre dispositivos.
El menú del profesor da acceso a `/admin/settings`, donde están el modo oscuro,
la accesibilidad y la comprobación de actualizaciones del panel.

## 👤 Creador
El proyecto es una iniciativa de **Daniel García Díaz**, Full-stack Developer apasionado por la intersección entre la tecnología y la educación. 

* **Rol:** Desarrollador, arquitecto de sistemas y entusiasta de la gamificación.
* **Experiencia:** Desarrollador de software con seis años de trayectoria en el sector.

## 📜 Licencia
Este proyecto es un desarrollo independiente creado para la comunidad educativa. 

---

*Desarrollado con ❤️ para transformar la educación.*