# Dependencias y comprobaciones automáticas — plan de implementación

Spec: `docs/superpowers/specs/2026-12-27-mantenimiento-dependencias-ci.md` (apartados 1, 2 y 3; los apartados 4, 5 y 6 quedan
para otra entrega).

`npm audit` en `main` (2e93cfd, 2027-01-02): 1 crítica (`vite` 8.3.0) y 3 altas (`ws`, `source-map-js`, `es-toolkit`).

## Task 1 — Vulnerabilidades y dependencias sin uso

- Archivos: `package.json`, `package-lock.json`, `tailwind.config.cjs` (se elimina).
- Retirar `framer-motion`, `recharts`, `tailwindcss` y `autoprefixer`: sin importaciones en `src/`, `tests/` ni configuración.
  `es-toolkit` desaparece con `recharts`.
- Actualizar `vite`, `ws` y `source-map-js` dentro de su versión mayor. Conservar `css.transformer: 'postcss'`.
- Declarar `engines.node` `>=22.12`.
- RED/GREEN: `npm audit`. Después, `npm test`, `npm run build` y comparación del CSS compilado y del aspecto en móvil y escritorio.

## Task 2 — Workflow

- Archivos: `.github/workflows/ci.yml`.
- `npm ci`, `npm test` y `npm run build` con Node 22 en cada pull request y push a `main`; solo lectura, sin secretos ni despliegue.
- Verificación: el workflow pasa en el propio pull request.
