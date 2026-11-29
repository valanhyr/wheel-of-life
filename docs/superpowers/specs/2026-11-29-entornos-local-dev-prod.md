# Entornos local, dev y prod para web y API

Estado: aprobado por el usuario el 2026-11-29.

## Intención

Poder arrancar la web (`wheel-of-life`) y la API (`wol-api`) apuntando a un entorno concreto con un script corto y repetible, sin editar configuración a mano ni apuntar a prod por accidente.

## Objetivos

- Web: `npm run local`, `npm run dev` y `npm run prod` arrancan Vite apuntando a la API local, de desarrollo o de producción.
- API: `npm run local`, `npm run dev` y `npm run prod` arrancan el Worker contra su entorno.
- Los destinos se declaran en archivos de entorno versionados sin secretos.
- El login completo con Google funciona solo en local→local.

## No objetivos

- Login contra dev o prod desde la web local.
- Modo de solo lectura para `prod`.
- Cambiar el modelo de datos o los endpoints de la API.

## Decisiones

### Web (`wheel-of-life`)

- Scripts `local`, `dev`, `prod` = `vite --mode local-api|dev|prod`. Se usan modos de Vite (multiplataforma, sin `cross-env`).
- Un módulo `vite.api-target.js` con `resolveApiTarget(mode, env)` decide el destino (función pura, testable). Enmienda del 2026-11-29: `.gitignore` ignora `.env.*`, así que los destinos no van en archivos `.env` versionados.
  - local (`local-api` y cualquier otro modo): `WOL_API_LOCAL_URL` o `http://127.0.0.1:8787`.
  - dev: `WOL_API_DEV_URL` o `https://wol-api-dev.franciscojose-rayacarmona.workers.dev`.
  - prod: `WOL_API_PROD_URL`, obligatoria y sin valor por defecto (el Worker de prod no tiene URL pública conocida). Si falta, el arranque falla con un mensaje claro. Se puede guardar en `.env.prod`, que sigue ignorado por git.
  - `WOL_API_TARGET` del entorno sobrescribe cualquiera de los anteriores.
- `.env.example` (versionado) documenta las variables.
- `vite.config.js` carga las variables `WOL_API_*` con `loadEnv` y sustituye el `DEV_API_URL` fijo.
- `changeOrigin` es `true` para destinos remotos y `false` para local.
- Se elimina `dev:remote`.
- `prod` imprime un aviso de que usa datos reales.
- Se actualiza el README.

### API (`wol-api`)

- `local` = `wrangler dev --local` (D1 local, flujo actual de `dev`).
- `dev` = `wrangler dev --remote --env dev`; `prod` = `wrangler dev --remote` (la configuración raíz de `wrangler.jsonc` es prod).
- Enmienda del 2026-11-29: no se añade bloque `env.prod`. Un entorno nombrado crearía el Worker `wol-api-prod` en vez de `wol-api` y obligaría a duplicar bindings.
- Los despliegues pasan a `deploy:dev` (`wrangler deploy --env dev`) y `deploy:prod` (`wrangler deploy`), para que nadie despliegue por accidente con un nombre corto.

## Cambios que rompen hábitos

- `npm run dev` en la web pasa de API local a API de desarrollo; local→local es `npm run local`.
- `npm run dev` en la API pasa a ser `npm run local`.

## Criterios de aceptación

1. En web, cada modo selecciona el destino del proxy esperado (test automatizado).
2. `WOL_API_TARGET` del entorno sobrescribe el valor del archivo de modo.
3. `npm test` y `npm run build` pasan en la web.
4. En la API, `npm test` y `npm run typecheck` pasan y los scripts existen con los comandos indicados.
5. El README de ambos proyectos documenta los tres entornos y la limitación del login.

## Abierto para el constructor

- La URL de producción la aporta el usuario en `WOL_API_PROD_URL`; no se inventa ni se versiona.
