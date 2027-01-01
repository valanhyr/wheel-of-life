# Hoja de ruta de pendientes (análisis del 2026-12-27)

Índice del trabajo pendiente detectado sobre el commit `1daddae` (163 tests en verde, build correcto). No es una spec implementable: cada bloque se rige por la suya. Todavía no hay planes; crear cada uno con `superpowers:writing-plans` al abordarlo.

| Orden | Bloque | Spec | Bloqueado por |
| --- | --- | --- | --- |
| 1 | Navegación, reinicio, sesión y errores de contacto | `2026-12-27-correcciones-navegacion-sesion.md` | — |
| 2 | Dependencias, CI y documentación | `2026-12-27-mantenimiento-dependencias-ci.md` | — |
| 3 | v1 Esencial, tareas 2 a 4 | `2026-11-28-v1-esencial.md` (ya tiene plan) | Decisión A para la tarea 3 |
| 4 | Textos legales veraces | `2026-12-27-textos-legales.md` | Decisión B; requisito para publicar |

La actualización de Vite (bloque 2) puede adelantarse por seguridad.

## Estado de la v1 Esencial

- Tarea 1 (catálogo y cálculo por nivel): hecha en `1daddae`.
- Tarea 2 (`progress-store.js`, `localStorage`): pendiente. Hoy el progreso se pierde al recargar.
- Tarea 3 (interfaz de 12 preguntas): pendiente. `App.jsx` usa las 27 preguntas por área y el nivel `extended`.
- Tarea 4 (revisión final): pendiente.

## Decisiones pendientes de la propietaria

- **A. Acceso a la v1.** `2026-11-28-v1-esencial.md` describe un cuestionario gratuito que guarda sin servidor; `2026-11-29-welcome-gate.md` exige iniciar sesión con un email autorizado. ¿La v1 será abierta o seguirá restringida? Si es abierta, hay que revisar la spec de bienvenida.
- **B. Datos legales.** Identidad y contacto del responsable, y proveedores y plazos de conservación reales.
