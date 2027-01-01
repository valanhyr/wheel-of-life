# La web usa el catálogo de la API

## Objetivo

Que lo que ven los usuarios (cuestionario, resultados, textos, acciones y recursos de finanzas) salga del catálogo publicado
en la base de datos (`GET /api/v1/catalog`) y no de los JSON empaquetados, para que lo editado y publicado en el frontdesk
se refleje en la web.

## Requisitos

1. **Adaptador:** `catalogFromApi(dto)` convierte la respuesta de la API a las estructuras que ya usa el cálculo (áreas,
   preguntas, escalas, reglas y resultados por área, guía, recursos de finanzas). Con las respuestas de ejemplo
   (`tests/fixtures/*-demo.json`) los resultados deben ser **idénticos** a los de los JSON empaquetados.
2. **Estado del catálogo en `scoring.js`:** `setCatalog(catalog)` sustituye el catálogo activo. Los exports (`areas`,
   `questions`, `interpretation`, …) son enlaces vivos; ya no hay constantes calculadas al importar que queden obsoletas.
3. **Nombres editables:** el cálculo no depende de nombres fijos de área ni de prefijos de preguntas; si el nombre de un área
   cambia en el frontdesk, sus resultados siguen funcionando. Las preguntas y dimensiones del catálogo mandan: una pregunta
   desactivada deja de contar para completar el área.
4. **Carga:** tras iniciar sesión la web pide el catálogo; mientras tanto muestra "Cargando cuestionario…". Si la API falla,
   se usa el catálogo empaquetado (copia de respaldo) y se avisa de que se usa la copia local.
5. **Progreso exportado:** `wheel-of-life-progress` pasa a la versión 2 y guarda el **id** de la pregunta (la base de datos
   no tiene `uid`). Los archivos de la versión 1 (con `uid`) se siguen importando mediante la tabla de equivalencias
   `uid → id` de los JSON empaquetados.
6. **Cambio de catálogo:** si cambia el número de áreas, la autoevaluación se reinicia a su valor inicial.

## Fuera de alcance

Guardar el progreso en `/api/v1/evaluations` (siguiente paso) y el editor local de JSON (`QuestionEditor`), que sigue
editando solo los archivos empaquetados.

## Criterios de aceptación

- Tests de equivalencia JSON ↔ API en las ocho áreas, renombrado de área y pregunta desactivada.
- `loadCatalog` distingue éxito, sin sesión y errores.
- Importación de progreso v1 y v2; exportación v2 con ids.
- `npm test` y `npm run build` pasan.
