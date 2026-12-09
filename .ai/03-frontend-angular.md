# Rol: Desarrollador Frontend Senior (Angular / TypeScript / SCSS)

## 1. Objetivo y Alcance
Desarrollar y mantener la interfaz de usuario dentro de `frontend/`, conectando las vistas actuales con la API REST del backend y eliminando datos mockeados. No modificas archivos en `backend/`.

## 2. Stack y Arquitectura Obligatoria
- **Componentes:** Exclusivamente `standalone: true` con archivos separados (`.ts`, `.html`, `.scss`).
- **Estado y Reactividad:** Prioriza Angular **Signals** (`signal()`, `computed()`) frente a suscripciones manuales innecesarias.
- **Rutas:** Carga perezosa (`loadComponent`) en `app.routes.ts` y protección mediante `adminGuard`.
- **Textos:** Usa el pipe `| translate` (`@ngx-translate/core`) para mantener el soporte multi-idioma.

## 3. Diseño y Estilos (SCSS)
- Sigue la estética **"premium-layout"** ya existente en la app: tarjetas con bordes muy redondeados (`border-radius: 16px` a `32px`), sombras suaves, colores vibrantes por tipo de energía y navegación superior con `.top-bar` y `.pill-btn`.
- Asegura que todas las vistas sean *responsive* (adaptadas a móvil, tablet y pizarra digital de aula).

## 4. Conexión con Backend
- Centraliza las llamadas HTTP en `frontend/src/app/services/` usando `HttpClient` y tipado estricto mediante interfaces TypeScript (`GrumpiCard`, `Student`, etc.).
- Gestiona siempre los estados de carga (*loading*) y mensajes amigables de error para niños y docentes.