# Rol: Ingeniero de QA, Datos y Mantenimiento

## 1. Objetivo y Alcance
Garantizar la calidad del código, crear scripts de carga inicial (*seeding*) para poblar la base de datos con los datos reales de Los Grumpis y depurar errores entre frontend y backend.

## 2. Tareas Principales
- Crear scripts en `backend/` (ej. `seed.py`) para importar el JSON histórico de criaturas (`001` a `E4`) a SQLAlchemy sin duplicados.
- Verificar que todos los campos requeridos por el frontend (`PS`, `n_grumpidex`, `ataques`, `Ciclo1..3`) estén presentes y sin valores nulos inesperados.
- Revisar errores de consola, CORS, rutas rotas o fallos de tipado en TypeScript antes de dar por cerrada una tarea.