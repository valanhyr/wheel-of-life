# Correcciones de navegación, reinicio, sesión y contacto — plan de implementación

Spec: `docs/superpowers/specs/2026-12-27-correcciones-navegacion-sesion.md`

Los cuatro fallos se han comprobado en `main` (bc95867). «Reiniciar» se llama ahora «Nueva evaluación»
(`2026-12-28-progreso-en-la-cuenta.md`, requisito 5): cuando el progreso queda guardado en la cuenta no se pierde nada y no se
pregunta; el requisito 2 se aplica cuando el progreso no está guardado.

## Task 1 — Pétalos de la rueda

- Archivos: `src/App.jsx` (`onSelect` del `Wheel` usa `handleStartSection`), `tests/navigation-session.test.js`.
- RED/GREEN: `node --test --test-name-pattern="pétalo" tests/navigation-session.test.js`.

## Task 2 — Nueva evaluación sin perder progreso

- Archivos: `src/App.jsx` (`handleNew`, `reset`), `src/data/use-progress-sync.js` (`newEvaluation({ confirmLoss })` devuelve
  `false` si queda progreso sin guardar y no se acepta perderlo), `tests/navigation-session.test.js`.
- RED/GREEN: `node --test --test-name-pattern="nueva evaluación" tests/navigation-session.test.js`.

## Task 3 — Fallo al revalidar la sesión

- Archivos: `src/App.jsx` (`session.refreshError`), `src/AppHeader.jsx` (aviso fuera del menú lateral, visible en móvil),
  `src/index.css`, `tests/navigation-session.test.js`.
- RED/GREEN: `node --test --test-name-pattern="revalidar" tests/navigation-session.test.js`.

## Task 4 — Error del formulario de contacto

- Archivos: `src/services/contactService.js` (`CONTACT_ERROR_MESSAGE`, `error.status`), `src/components/ContactForm.jsx`,
  `tests/contact-service.test.js`, `tests/navigation-session.test.js`.
- RED/GREEN: `node --test --test-name-pattern="contact" tests/contact-service.test.js tests/navigation-session.test.js`.

## Task 5 — Respuestas que se pierden al cambiar de evaluación

- Archivos: `src/data/use-progress-sync.js` (`canReplace`, `openEvaluation(id, { confirmLoss })`, `retry`), `src/App.jsx`
  (`handleOpenEvaluation`), `tests/progress-sync-hook.test.js`, `tests/navigation-session.test.js`.
- RED/GREEN: `node --test --test-name-pattern="abrir|nueva|reintentar" tests/progress-sync-hook.test.js tests/navigation-session.test.js`.

Verificación final: `npm test` y `npm run build`.
