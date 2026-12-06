# Niebla: tema visual escalable

## Objetivo
Aplicar a la web el tema Niebla de `docs/design/theme-gallery/index.html`, sin copiar su demo ni modificar el comportamiento del cuestionario.

## Alcance y criterios de aceptación
- Fuente única de tokens visuales: paleta gris cálida, cristal translúcido, acento pizarra, DM Sans, radios, sombras y colores de ocho áreas de la galería. Documentar cómo modificar el tema.
- Superficies, botones, campos, navegación, bienvenida, rueda, ranking, resultados y footer usan los mismos tokens/recetas reutilizables; el editor y recomendaciones permanecen legibles.
- La rueda funcional conserva sus interacciones, puntuaciones y accesibilidad y presenta pétalos al estilo Niebla; los valores no contestados nunca se muestran como resultados publicados.
- Composición mobile first: una columna en móvil, dos en tablet y rail de introducción + rueda + contenido en escritorio ancho; sin desbordamiento de controles ni bloqueo del contenido.
- Contraste, foco visible, teclado y movimiento reducido se mantienen. No se toca la lógica de scoring ni los cambios preexistentes en `src/data/`.
- Tests de estructura y SSR validan tokens, layout y rueda; `npm test` y `npm run build` verifican el resultado.

## Decisión
Conservar los nombres de clases existentes y añadir primitivas visuales (`ui-panel`, `ui-inset`, `ui-button`) y tokens semánticos; evitar una segunda librería de componentes y una cascada de parches específicos.
