# Mantenimiento: dependencias, CI y documentación

## Objetivo

Eliminar vulnerabilidades conocidas y dependencias sin uso, automatizar la verificación y corregir información desfasada, sin cambios visibles salvo los textos y enlaces indicados.

## Requisitos

### 1. Vulnerabilidades
`npm audit` (2026-12-27) informa de 1 crítica y 2 altas: `vite` 8.3.0, `source-map-js` 1.2.1 (vía `postcss`) y `es-toolkit` 1.52.0 (vía `recharts`). Actualizar a versiones corregidas compatibles, sin `--force`, y repetir la auditoría.

### 2. Dependencias sin uso
- Retirar `framer-motion`, `recharts`, `tailwindcss` y `autoprefixer`, y `tailwind.config.cjs`. No hay importaciones en `src/` ni `tests/`, ni configuración de PostCSS que los cargue. Volver a comprobarlo antes.
- Mantener `css.transformer: 'postcss'` en `vite.config.js`: `AGENTS.md` prohíbe quitarlo. Retirarlo sería una decisión aparte.
- Declarar en `package.json` `engines.node` `>=22.12`.

### 3. CI
Workflow de GitHub Actions en cada pull request y push a `main`: `npm ci`, `npm test` y `npm run build` con Node 22 y permisos de solo lectura. Sin despliegue ni secretos.

### 4. Recuentos
- El banco tiene 216 preguntas, 27 por área: 22 puntuables, 1 de prioridad y 4 de contexto.
- Corregir «28 preguntas» en `WheelInstructions` (`src/App.jsx`) y en `tests/rendering.test.js`; 224/28/2 prioridades en `AGENTS.md`; y 224 en la sección Verificación del README.
- El README dice que en desarrollo Vite apunta al Worker local: eso solo ocurre con `npm run local`; `npm run dev` usa la API de desarrollo.
- Si la tarea 3 de la v1 se hace antes, la interfaz mostrará 12 preguntas y solo se corrige la documentación del banco.

### 5. Código sin uso
En `scoring.js`, `priorityFor`, `gapPrompts`, `animals` y `shed` no tienen consumidores: retirar esas exportaciones. **Conservar `guidanceFor` e `interpretationFor`** hasta cerrar la v1, que necesita una acción por área y puede reutilizarlas.

### 6. Pie de página
Los enlaces de Instagram, LinkedIn y YouTube llevan a portadas genéricas. Sustituirlos por perfiles reales o dejar `social` vacío en `public/assets/footer.json`.

## Criterios de aceptación

1. `npm audit` no informa de vulnerabilidades altas ni críticas; cualquier excepción queda documentada.
2. Las dependencias retiradas no aparecen en `package.json`, y la web conserva su aspecto en móvil y escritorio.
3. El workflow pasa en un pull request.
4. No quedan recuentos 224 o 28 referidos al banco actual en interfaz, README ni `AGENTS.md`. Specs y planes antiguos no se reescriben.
5. `npm test` y `npm run build` pasan.

## Fuera de alcance

- Fusionar `src/index.css` y `src/styles/niebla.css`, y dividir `App.jsx`: refactorizaciones con spec propia, preferiblemente después de la v1.
- Cambios de versión mayor no necesarios para corregir vulnerabilidades.
