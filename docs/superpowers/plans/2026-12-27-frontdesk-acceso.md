# Frontdesk: acceso a la edición del catálogo — plan de implementación

Spec: `docs/superpowers/specs/2026-12-27-frontdesk-acceso.md`

## Task 1 — Acceso local de administrador en la API (`wol-api`)

- Archivos: `src/http/guards.ts` (`localAdminOrigin`), `src/routes/admin.routes.ts`, `src/types/env.ts`,
  `.dev.vars.example`, `test/local-admin.test.ts`.
- RED: `npx vitest run test/local-admin.test.ts` falla (503/403 en lugar de 404/201).
- GREEN: las rutas admin aceptan peticiones sin sesión solo con `LOCAL_ADMIN="true"` y origen http de bucle local.
- Commit: `feat(api): acceso local de administrador al catálogo`.

## Task 2 — Cliente de la API del borrador

- Archivos: `src/data/frontdesk-client.js`, `tests/frontdesk.test.js`.
- Interfaces: `loadDraft`, `createDraft`, `publishDraft`, `listRows`.
- RED/GREEN: `node --test tests/frontdesk.test.js`.
- Commit: `feat(frontdesk): cliente de la API del borrador`.

## Task 3 — Página y ruta

- Archivos: `src/components/Frontdesk.jsx`, `src/App.jsx` (ruta `/frontdesk`), `src/index.css`.
- RED/GREEN: `FrontdeskView` por estado y enrutado en `tests/frontdesk.test.js`.
- Verificación final: `npm test` y `npm run build`.
- Commit: `feat(frontdesk): página de edición del catálogo`.

## Task 4 — Edición de filas

- Archivos: `src/data/frontdesk-client.js` (`createRow`, `updateRow`), `src/data/frontdesk-form.js`
  (`toForm`, `fromForm`, `buildPatch`, `buildCreate`, `rowKey`), `src/components/Frontdesk.jsx`, `src/index.css`,
  `tests/frontdesk-edit.test.js`.
- RED/GREEN: `node --test tests/frontdesk-edit.test.js`; verificación final `npm test` y `npm run build`.
- Commit: `feat(frontdesk): edición de filas del catálogo`.

## Task 5 — Editor tipo CMS

- API (`wol-api`): `GET /api/v1/admin/catalog/versions`, `GET .../versions/:id/:recurso`, `PATCH .../draft/:recurso` (cambios en
  bloque atómicos); tests en `test/catalog-admin.test.ts`.
- Frontal: `src/data/frontdesk-catalog.js` (categorías, filtros, opciones de referencia, cambios pendientes), ampliación de
  `src/data/frontdesk-client.js` y `src/components/Frontdesk.jsx`; tests en `tests/frontdesk-cms.test.js` y
  `tests/frontdesk-cms-view.test.js`.
- Verificación: `npm test`, `npm run build` y prueba manual contra la API local.

## Task 6 — Modos, orden y columnas

- Archivos: `src/data/frontdesk-catalog.js` (`sortRows`, `toggleSort`, `visibleColumns`, preferencias de columnas),
  `src/components/Frontdesk.jsx`, `src/index.css`; tests en `tests/frontdesk-cms.test.js`, `tests/frontdesk-cms-view.test.js` y
  `tests/frontdesk-container.test.js` (interacción real con happy-dom).
- Verificación: `npm test` y `npm run build`.
