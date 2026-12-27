# La web usa el catálogo de la API — plan de implementación

Spec: `docs/superpowers/specs/2026-12-27-catalogo-desde-api.md`

## Task 1 — Adaptador y estado del catálogo

- Archivos: `src/data/catalog-bundle.js` (`bundledCatalog`, `catalogFromApi`), `src/data/scoring.js` (`setCatalog`, enlaces
  vivos, nombres y prefijos dinámicos), `src/data/finance-recommendations.js` (rutas y recursos del catálogo activo),
  `tests/fixtures/catalog-api.json`, `tests/catalog-api-adapter.test.js`.
- RED/GREEN: `node --test tests/catalog-api-adapter.test.js`; después `npm test` completo (los tests existentes no cambian).
- Commit: `feat(catalog): adaptador de la API y estado del catálogo`.

## Task 2 — Progreso con ids (versión 2)

- Archivos: `src/data/answer-transfer.js`, `tests/answer-transfer.test.js`.
- RED/GREEN: `node --test tests/answer-transfer.test.js`.
- Commit: `feat(progress): exportación v2 por id con importación v1`.

## Task 3 — Carga en la aplicación

- Archivos: `src/data/catalog-client.js` (`loadCatalog`), `src/data/use-catalog.js`, `src/App.jsx`, `tests/catalog-client.test.js`,
  `tests/catalog-loading.test.js`.
- Verificación final: `npm test`, `npm run build` y prueba manual contra la API local.
- Commit: `feat(catalog): la web carga el catálogo publicado`.
