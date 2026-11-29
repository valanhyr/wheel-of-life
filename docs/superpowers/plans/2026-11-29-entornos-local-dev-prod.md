# Entornos local, dev y prod Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Arrancar web y API apuntando a local, dev o prod con `npm run local|dev|prod`.

**Architecture:** La web decide el destino del proxy de Vite con una función pura `resolveApiTarget(mode, env)` y modos de Vite (`local-api`, `dev`, `prod`). La API (repo hermano `wol-api`) añade scripts de wrangler equivalentes; sin cambios de endpoints.

**Tech Stack:** Vite 8, `node:test` (web); Wrangler 4, Vitest (API).

**Spec:** `docs/superpowers/specs/2026-11-29-entornos-local-dev-prod.md` (el spec manda si hay conflicto).

## Global Constraints

- Web: Node 22.12+, tests con `node --test`, sin Jest/Vitest. Verificación: `npm test` y `npm run build`.
- API (`C:\Users\valan\source\Repository\wol-api`): verificación con `npm run typecheck` y `npm test`.
- Sin secretos en archivos versionados. `.env.*` está ignorado por git salvo `.env.example`.
- No eliminar `css.transformer: 'postcss'` de `vite.config.js`.
- Destino local por defecto: `http://127.0.0.1:8787`. Destino dev por defecto: `https://wol-api-dev.franciscojose-rayacarmona.workers.dev`.
- Prod: `WOL_API_PROD_URL` obligatoria, sin valor por defecto.
- Sin bloque `env.prod` en `wrangler.jsonc`.

## Review Focus

- Modo `production` (de `vite build`) no debe lanzar error aunque falte `WOL_API_PROD_URL`: solo el modo `prod` la exige.
- `WOL_API_TARGET` vacío (`""`) no debe anular el destino del modo.
- URL con barra final: se acepta tal cual y no se rompe el proxy.
- Modo desconocido (por ejemplo `development`) se comporta como local.
- El test existente de forwarding con `WOL_API_LOCAL_URL` debe seguir pasando.

---

### Task 1: Web, selección de destino por modo

**Files:**
- Create: `vite.api-target.js`
- Create: `.env.example`
- Modify: `vite.config.js`
- Modify: `package.json` (scripts)
- Modify: `README.md` (sección "Conexión con la API")
- Test: `tests/api-target.test.js`

**Interfaces:**
- Produces: `resolveApiTarget(mode: string, env: Record<string, string | undefined>): { target: string, changeOrigin: boolean, warning: string | null }`. Lanza `Error` con mensaje que contiene `WOL_API_PROD_URL` si `mode === "prod"` y no hay URL.

- [ ] **Step 1: Write the failing test** en `tests/api-target.test.js` con `node:test` y `node:assert/strict`, importando `resolveApiTarget` de `../vite.api-target.js`. Casos:
  - `resolveApiTarget("local-api", {})` → `{ target: "http://127.0.0.1:8787", changeOrigin: false, warning: null }`.
  - `resolveApiTarget("local-api", { WOL_API_LOCAL_URL: "http://127.0.0.1:9999" }).target === "http://127.0.0.1:9999"`.
  - `resolveApiTarget("development", {})` igual que local.
  - `resolveApiTarget("dev", {})` → target `https://wol-api-dev.franciscojose-rayacarmona.workers.dev`, `changeOrigin: true`, `warning: null`.
  - `resolveApiTarget("dev", { WOL_API_DEV_URL: "https://x.example" }).target === "https://x.example"`.
  - `resolveApiTarget("prod", { WOL_API_PROD_URL: "https://prod.example" })` → target `https://prod.example`, `changeOrigin: true`, `warning` es string que contiene `datos reales`.
  - `assert.throws(() => resolveApiTarget("prod", {}), /WOL_API_PROD_URL/)`.
  - `resolveApiTarget("production", {}).target === "http://127.0.0.1:8787"` (no lanza).
  - `resolveApiTarget("dev", { WOL_API_TARGET: "https://override.example" }).target === "https://override.example"`.
  - `resolveApiTarget("dev", { WOL_API_TARGET: "" }).target` es el de dev por defecto.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/api-target.test.js`
Expected: FAIL (`Cannot find module '../vite.api-target.js'`).

- [ ] **Step 3: Implement `resolveApiTarget` en `vite.api-target.js`** con las reglas del spec: `WOL_API_TARGET` no vacío manda; si no, por modo (`dev`, `prod`, resto = local). `changeOrigin` es `true` salvo en local. Solo el modo `prod` produce `warning`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/api-target.test.js`
Expected: PASS.

- [ ] **Step 5: Cablear Vite.** En `vite.config.js`, usar `loadEnv(mode, process.cwd(), "WOL_API_")` (importado de `vite`) y `resolveApiTarget(mode, env)`; sustituir `DEV_API_URL`, `remote` y el `target` fijo por el resultado, y hacer `console.warn(warning)` si no es `null`. Mantener `secure: true` y la regex `^/api/v1(?:/|$)`.

- [ ] **Step 6: Scripts y docs.** En `package.json` poner `"local": "vite --mode local-api"`, `"dev": "vite --mode dev"`, `"prod": "vite --mode prod"` y quitar `dev:remote`. Crear `.env.example` con `WOL_API_LOCAL_URL`, `WOL_API_DEV_URL`, `WOL_API_PROD_URL` y `WOL_API_TARGET` comentadas y sin valores reales. Actualizar la sección del README: los tres scripts, el aviso de datos reales en `prod`, que el login solo funciona con `local`, y que `npm run dev` ahora apunta a dev.

- [ ] **Step 7: Run full suite**

Run: `npm test` y `npm run build`
Expected: todo PASS (incluido `tests/api-forwarding.test.js`) y build correcto.

- [ ] **Step 8: Commit**

```bash
git add vite.api-target.js vite.config.js package.json .env.example README.md tests/api-target.test.js docs/superpowers
git commit -m "feat: select API target by mode with local, dev and prod scripts"
```

---

### Task 2: API, scripts por entorno

**Files (repo `wol-api`):**
- Modify: `package.json` (scripts)
- Modify: `README.md`
- Test: `test/scripts.test.ts`

**Interfaces:**
- Consumes: nada de la Task 1.
- Produces: scripts npm `local`, `dev`, `prod`, `deploy:dev`, `deploy:prod`; se elimina `deploy`.

- [ ] **Step 1: Write the failing test** en `test/scripts.test.ts` (Vitest) que lea `package.json` y compruebe:
  - `scripts.local === "wrangler dev --local"`
  - `scripts.dev === "wrangler dev --remote --env dev"`
  - `scripts.prod === "wrangler dev --remote"`
  - `scripts["deploy:dev"] === "wrangler deploy --env dev"`
  - `scripts["deploy:prod"] === "wrangler deploy"`
  - `scripts.deploy === undefined`

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run test/scripts.test.ts`
Expected: FAIL (`scripts.local` indefinido).

- [ ] **Step 3: Update `package.json`** con esos scripts; mantener `typecheck` y `test`.

- [ ] **Step 4: Update `README.md`**: sustituir `npm run dev` por `npm run local` en el flujo local; documentar `dev` y `prod` (código local contra la D1 remota; `prod` usa datos reales) y `deploy:dev`/`deploy:prod`.

- [ ] **Step 5: Run full suite**

Run: `npm run typecheck` y `npm test`
Expected: PASS.

- [ ] **Step 6: Commit** (en el repo `wol-api`)

```bash
git add package.json README.md test/scripts.test.ts
git commit -m "feat: add per-environment dev and deploy scripts"
```
