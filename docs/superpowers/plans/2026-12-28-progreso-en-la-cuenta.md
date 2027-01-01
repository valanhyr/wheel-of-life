# Progreso guardado en la cuenta — plan de implementación

Spec: `docs/superpowers/specs/2026-12-28-progreso-en-la-cuenta.md`

## Task 1 — API: respuestas contadas en el listado (`wol-api`)

- `answered` en el resumen de cada evaluación (`evaluation.repository.ts`, `evaluation.service.ts`, DTO) y test en
  `test/evaluations.test.ts`.

## Task 2 — Cliente y lógica de progreso

- `src/data/evaluations-client.js`, `src/data/progress-sync.js` (`snapshotOf`, `diffProgress`, `applyDiff`, `restoreProgress`,
  `latestInProgress`) y `tests/evaluations-client.test.js`.

## Task 3 — Hook de sincronización

- `src/data/use-progress-sync.js` y `tests/progress-sync-hook.test.js` (API en memoria).

## Task 4 — Interfaz

- `src/components/EvaluationHistory.jsx`, `src/AppHeader.jsx` (Mis evaluaciones, Nueva evaluación), `src/App.jsx` (estado del
  guardado, finalizar, solo lectura), `src/index.css`, `src/data/use-catalog.js` y `scoring.js` (versión del catálogo activa);
  tests en `tests/evaluation-history.test.js` y `tests/app-progress.test.js`.
- Verificación: `npm test`, `npm run build` y prueba manual con la API local o de desarrollo.
