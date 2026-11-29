# Página de bienvenida y acceso restringido — Plan de implementación

**Spec:** `docs/superpowers/specs/2026-11-29-welcome-gate.md`

**Objetivo:** mostrar una bienvenida a visitantes anónimos y reservar la rueda para sesiones autenticadas.

**Arquitectura:** `Welcome.jsx` es un componente de presentación. `App.jsx` decide la vista según `session.status`. `AppHeader.jsx` oculta las acciones de datos sin sesión autenticada.

## Task 1 — Componente `Welcome`

- Archivos: `src/Welcome.jsx` (nuevo), `src/index.css`, `tests/welcome.test.js` (nuevo).
- Interfaz: `Welcome({ denied })`; exporta también `WheelHero`.
- Tests (RED primero): renderiza título, subtítulo, descripción y hero con 8 áreas; el hero no contiene botones ni `role="button"`; `denied` muestra `role="alert"`; sin `denied`, no hay alerta.
- RED/GREEN: `node --test tests/welcome.test.js`.
- Commit: `feat: add welcome page component`.

## Task 2 — Control de vista en `App`

- Archivos: `src/App.jsx`, `tests/welcome.test.js`, `tests/header-session.test.js`, `tests/answer-transfer-rendering.test.js`, `tests/question-editor-rendering.test.js`, `tests/rendering.test.js`.
- Interfaz: `App({ initialSession })`; lectura y limpieza de `?login=denied`.
- Tests (RED primero): anónimo → bienvenida sin rueda; comprobando y error → ni bienvenida ni rueda; autenticado → rueda; `?login=denied` → aviso y URL limpia. Actualizar las pruebas existentes que asumían una rueda sin sesión.
- RED/GREEN: `node --test tests/welcome.test.js tests/header-session.test.js`, luego `npm test`.
- Commit: `feat: gate the wheel behind an authenticated session`.

## Task 3 — Encabezado

- Archivos: `src/AppHeader.jsx`, `tests/header-session.test.js`.
- Tests (RED primero): sin sesión autenticada no aparecen «Exportar progreso», «Importar progreso», «Reiniciar» ni «Editar preguntas»; con sesión sí.
- Commit: `feat: show data actions only to signed-in users`.

## Verificación final

`npm test` y `npm run build`, con resultados reales.
