# Consentimiento antes de guardar respuestas — plan de implementación

Spec: `docs/superpowers/specs/2027-01-01-consentimiento-respuestas.md`

## Task 1 — API (`wol-api`)

- Migración `0007_user_consents.sql`, ruta `GET/PUT/DELETE /api/v1/consent` y exigencia del permiso en `POST` y `PATCH` de evaluaciones.
- RED/GREEN: `npx vitest run test/evaluations.test.ts`.

## Task 2 — Cliente y estado

- `src/data/consent-client.js`, `src/data/use-consent.js` y `keepLocal` en `src/data/use-progress-sync.js`.

## Task 3 — Interfaz

- `src/components/ConsentScreen.jsx`, `src/App.jsx`, `src/AppHeader.jsx`, `src/index.css`.
- RED/GREEN de las tareas 2 y 3: `node --test tests/consent.test.js tests/app-progress.test.js`.
- Verificación: `npm test`, `npm run build` y recorrido en el navegador contra `wol-api` en local.
