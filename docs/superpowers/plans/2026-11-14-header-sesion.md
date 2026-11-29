# Cabecera fija y sesión de usuario Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mantener la cabecera visible y conectar la identidad y el cierre de sesión reales sin perder silenciosamente el progreso local.

**Architecture:** El Worker valida y almacena el email verificado de Google. Pages y Vite reenvían `/api/v1/*` al Worker manteniendo el origen público; React consulta la sesión, muestra la identidad y conserva los controles actuales de la aplicación.

**Tech Stack:** React, Vite, Node `node:test`, Cloudflare Workers y D1, TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-14-header-sesion-design.md`

## Global Constraints

- No guardar automáticamente las respuestas en el navegador ni modificar el CRUD de resultados.
- Las credenciales y los emails no se muestran en registros; no se despliegan recursos ni se modifica D1 remoto.
- Usar el email solo después de comprobar el token y `email_verified === true`; identificar usuarios por `sub`, nunca por email.
- No crear commits sin autorización del usuario; cada tarea indica su límite de revisión en lugar de ejecutarlos.
- La aplicación debe seguir funcionando en móvil y el menú debe ser accesible con teclado.
- Conservar la identidad visual existente: fondo `#050b1f`/`#0a1533`, acentos `#7c3aed`/`#06b6d4`, texto `#e9eefc` y secundario `#94a3b8`, con la familia Inter y sus alternativas actuales. La rueda sigue siendo el elemento visual principal.

## Review Focus

- Usuarios y sesiones anteriores sin email: `/me` devuelve email nulo y la cabecera usa un nombre genérico (tareas 1 y 3).
- Un token sin email o sin verificación no crea ni actualiza usuarios ni sesiones (tarea 1).
- Fallos del Worker, redirecciones y cookies atraviesan el proxy sin afectar al editor local (tarea 2).
- Un error de red o `503` no se confunde con `401` ni con una sesión válida (tarea 3).
- La navegación hacia Google no descarta sin aviso respuestas o percepciones en memoria; cerrar sesión no las borra (tarea 3).

---

### Task 1: Email verificado en la API

**Files:**
- Create: `../wol-api/migrations/0002_user_email.sql`
- Modify: `../wol-api/src/dtos/user.dto.ts`, `../wol-api/src/repositories/auth.repository.ts`, `../wol-api/src/services/auth.service.ts`, `../wol-api/src/routes/auth.routes.ts`
- Modify: `../wol-api/test/auth.test.ts`, `../wol-api/README.md`, `../wol-api/docs/arquitectura.md`

**Interfaces:**
- Consumes: `GET /api/v1/me`, flujo OAuth y tablas `users` y `sessions` actuales.
- Produces: `GET /api/v1/me` devuelve `{ user: { id: string, email: string | null } }`; Google solicita `openid email`.

- [ ] **Step 1: Write failing tests** en `../wol-api/test/auth.test.ts`: comprobar el scope `openid email`; un token firmado con email y `email_verified: true` devuelve el email en `/me`; rechazar email ausente o no verificado sin crear sesión; un segundo login actualiza el email del mismo `sub`; una sesión de usuario anterior con email nulo devuelve `null`. El entorno de prueba aplica ambas migraciones.
- [ ] **Step 2: Run red** desde `../wol-api`: `npm test`. Las nuevas comprobaciones deben fallar por scope, campo o migración ausentes.
- [ ] **Step 3: Implement** una columna nullable `users.email`, validación del claim de Google tras verificar el token, actualización del email por `google_sub` y respuesta tipada. Mantener el rechazo de replay, el hash de sesión y la protección CSRF.
- [ ] **Step 4: Run green** desde `../wol-api`: `npm run typecheck`, `npm test` y `npx wrangler deploy --dry-run`. Todos deben terminar correctamente.
- [ ] **Step 5: Review boundary:** revisar los cambios de migración, claims y persistencia sin aplicar la migración remota ni crear commit.

### Task 2: Conexión del frontal con el Worker

**Files:**
- Create: `functions/api/v1/[[path]].js`, `tests/api-forwarding.test.js`
- Modify: `vite.config.js`, `README.md`

**Interfaces:**
- Consumes: el Worker `wol-api` y sus rutas `/api/v1/*`.
- Produces: `onRequest({ request, env })` reenvía al binding `env.WOL_API`; Vite reenvía exclusivamente `/api/v1/*` al Worker local y conserva el host de la web.

- [ ] **Step 1: Write failing tests** en `tests/api-forwarding.test.js`: un request con método, cookies y origen llega intacto al binding y la respuesta conserva estado, redirección y cookies; un servidor local de prueba verifica el proxy Vite para `/api/v1/me` y que `/api/editor/questions` no se redirige al Worker.
- [ ] **Step 2: Run red:** `node --test tests/api-forwarding.test.js`. Debe fallar porque la función y el proxy aún no existen.
- [ ] **Step 3: Implement** la Pages Function y el proxy de desarrollo usando el puerto local del Worker; documentar `WOL_API`, `APP_ORIGIN` y el callback exacto del origen Vite sin mostrar credenciales.
- [ ] **Step 4: Run green:** `node --test tests/api-forwarding.test.js`, `npm test` y `npm run build`. Todos deben terminar correctamente.
- [ ] **Step 5: Review boundary:** comprobar que el proxy preserva origen, `Set-Cookie`, método y ruta y no cambia el editor; no crear commit.

### Task 3: Cabecera y sesión en React

**Files:**
- Create: `src/AppHeader.jsx`, `src/data/auth-client.js`, `tests/header-session.test.js`
- Modify: `src/App.jsx`, `src/index.css`, `package.json`, `package-lock.json`, `README.md`

**Interfaces:**
- Consumes: `GET /api/v1/me` y `POST /api/v1/auth/logout`; el inicio navega a `/api/v1/auth/google`.
- Produces: `loadSession(fetchImpl)` devuelve el usuario, `null` para `401` o lanza error; `endSession(fetchImpl)` exige `204`. `displayName(email)` devuelve la parte anterior al primer `@`, o `Mi cuenta` para email nulo/inválido. `hasUnsavedProgress(answers, selfEval)` detecta respuestas o valoraciones distintas de `5`. `AppHeader` recibe las acciones actuales y los estados de sesión y llama a las acciones de inicio/cierre.

- [ ] **Step 1: Write failing tests** en `tests/header-session.test.js`: comprobar el nombre `ana@example.com → ana`, email nulo/inválido → `Mi cuenta`; render de estado sin sesión, con sesión y con error; `401 → sin sesión`, `503`/fallo de red → error y logout solo tiene éxito con `204`; el login con respuestas o una percepción cambiada requiere confirmación; cerrar sesión conserva el progreso. Usar `happy-dom@^21.0.4` como dependencia de desarrollo para probar el menú con Escape y los controles existentes, sin añadir una dependencia de producción.
- [ ] **Step 2: Run red:** `node --test tests/header-session.test.js`. Debe fallar porque el componente y el cliente de sesión aún no existen.
- [ ] **Step 3: Implement** `AppHeader`, el cliente de sesión y su integración con `App`, sin añadir almacenamiento automático. Usar enlaces visuales con elementos semánticamente correctos, foco visible y menú accesible. La cabecera coloca título y descripción a la izquierda y acciones a la derecha; en móvil las acciones se redistribuyen sin desbordar y la cabecera permanece visible en scroll.
- [ ] **Step 4: Run green:** `node --test tests/header-session.test.js`, `npm test` y `npm run build`. Verificar también los estados y el scroll en navegador cuando esté disponible.
- [ ] **Step 5: Review boundary:** revisar la especificación, errores, seguridad, progresos, accesibilidad y visualización; no crear commit.

## Verificación final

- Ejecutar `npm test` y `npm run build` en este proyecto; ejecutar `npm run typecheck`, `npm test` y `npx wrangler deploy --dry-run` en `../wol-api`.
- Registrar las comprobaciones realizadas y las limitaciones en `.superpowers/sdd/2026-11-14-header-sesion/`, sin registrar credenciales ni datos de usuario.
- Informar que el login real requiere configurar el Service Binding, aplicar la migración remota y registrar la URI de Google; no afirmar una prueba real de Google sin haberla realizado.
