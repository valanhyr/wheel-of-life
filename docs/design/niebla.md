# Guía del tema Niebla — diseño escalable

## Qué es

El tema Niebla es la paleta gris cálida translúcida de `docs/design/theme-gallery/index.html`, aplicada a la web como un **sistema de diseño con tokens y primitivas reutilizables**. Todo vive en:

- `src/styles/niebla.css` — tokens, primitivas (`ui-*`), layout y componentes visuales.
- `src/main.jsx` — importa `niebla.css` tras `index.css`.
- `docs/superpowers/specs/2026-12-05-niebla-design-system.md` — especificación.
- `docs/superpowers/plans/2026-12-05-niebla-design-system.md` — plan de implementación.
- `tests/niebla-design.test.js` — pruebas de tokens, layout y rueda.

## Tokens (fuente única)

Los tokens base empiezan con `--niebla-*` y se reexportan como variables semánticas públicas (`--bg-0`, `--panel`, `--text`, `--accent-1`, etc.) para que el resto del CSS de `index.css` siga funcionando sin cambios.

Para cambiar el tema, edita solo los valores de `src/styles/niebla.css`:

```css
:root {
  --niebla-bg: #e9e7e4;           /* fondo de página */
  --niebla-panel: rgba(255,255,255,.44); /* superficie principal */
  --niebla-panel2: rgba(255,255,255,.6); /* superficie secundaria */
  --niebla-line: rgba(255,255,255,.76);  /* bordes y divisores */
  --niebla-ink: #2a2a2e;          /* texto principal */
  --niebla-muted: #76757a;        /* texto secundario */
  --niebla-accent: #5a5f73;       /* acento principal (botones, estados activos) */
  --niebla-shadow: 0 18px 44px -22px rgba(42,42,46,.25);
  --radius-sm: 12px;
  --radius: 22px;
  --radius-lg: 26px;
  --font-display: "DM Sans", system-ui, sans-serif;
  --font-body: "DM Sans", system-ui, sans-serif;
}
```

Los colores de las ocho áreas se ajustan en `--area-salud`, `--area-emocional`, etc. No edites `src/data/questions.json` para cambiar el color de un área.

## Primitivas reutilizables

Todas empiezan en `ui-` para no colisionar con clases existentes:

| Clase | Uso |
|-------|-----|
| `.ui-panel` | Tarjeta/panel principal con fondo cristal, borde y sombra. |
| `.ui-inset` | Inset más sutil dentro de un panel. |
| `.ui-button` | Botón base (42px, redondo, borde sutil). |
| `.ui-button--primary` | Acción principal con acento. |
| `.ui-button--ghost` | Acción secundaria sin fondo. |
| `.ui-text` | Título grande de cabecera. |
| `.ui-subtitle` | Subtexto mayúscula, gris. |
| `.ui-label` / `.ui-badge` | Etiquetas redondeadas. |

Las clases existentes de la app (`.btn`, `.section`, `.scale__label`, `.stepper__button`, `.ranking__item`, etc.) se reasignan a los tokens Niebla en lugar de crear duplicados.

## Layout mobile first

- Móvil (por defecto): una columna — cabecera, rueda, contenido apilados.
- Tablet (`min-width: 48em` / 768px): dos columnas, se amplían gutters y padding.
- Escritorio ancho (`min-width: 75em` / 1200px): rail lateral de 17rem con áreas, rueda y contenido en paralelo. El rail se muestra como panel lateral pegajoso.

No hay breakpoints fijos en px salvo los definidos en `--gutter`; se usan `em`/`rem` para respetar el tamaño de fuente del usuario.

## Rueda de pétalos (estilo Niebla)

La rueda funcional (`Wheel` en `src/App.jsx`) y el hero decorativo (`WheelHero` en `src/Welcome.jsx`) dibujan **ocho pétalos**, uno por área, en lugar de sectores concéntricos. Cada pétalo:

- Usa `var(--area-<id>)` como relleno.
- Si el área no tiene puntuación publicada, lleva `is-pending` (opacidad reducida).
- Es un botón accesible (`role="button"` en las etiquetas de texto, activable con Enter/Espacio).
- El centro muestra la media de áreas completadas y la etiqueta "MEDIA".

Los valores pendientes nunca se publican como puntuación final; esa lógica permanece en `src/data/scoring.js` sin cambios.

## Accesibilidad y movimiento

- Foco visible con `var(--accent-1)` en botones, enlaces, campos y etiquetas de la rueda.
- Controles táctiles mínimos de 44px.
- `prefers-reduced-motion: reduce` cancela animaciones y transiciones.
- Los textos de la rueda usan `pointer-events: none` salvo las etiquetas interactivas.

## Cómo añadir un componente nuevo

1. Define los tokens que necesite en `niebla.css` (no valores hardcodeados).
2. Crea una clase `ui-*` si es una pieza visual genérica, o reutiliza una existente.
3. Añade una prueba en `tests/niebla-design.test.js` o en el archivo de pruebas del componente.
4. Ejecuta `npm test` y `npm run build` antes de considerar la tarea terminada.

## Qué no tocar

- `src/data/scoring.js` y los JSON de reglas/resultados: lógica de puntuación, fuera del alcance del tema.
- Las firmas de las funciones exportadas de `App.jsx` y `Welcome.jsx`.
- Las pruebas existentes en `tests/rendering.test.js` y `tests/welcome.test.js`.
