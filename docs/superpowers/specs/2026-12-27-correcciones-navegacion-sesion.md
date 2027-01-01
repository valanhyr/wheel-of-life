# Correcciones de navegación, reinicio, sesión y contacto

## Objetivo

Corregir cuatro fallos de comportamiento existentes, sin cambiar el cálculo ni el diseño visual.

## Requisitos

### 1. Pétalos de la rueda
**Hoy:** en `src/App.jsx`, el pétalo llama a `onSelect={setActiveIndex}`, que cambia el área pero conserva `sectionFlow` y `qIndex`. Reproducido: tras 5 respuestas en Salud, pulsar el pétalo de Emocional abre su pregunta 6/27. Sin flujo activo, muestra el stepper junto a las instrucciones generales.

**Esperado:** pulsar un pétalo equivale a pulsar el nombre de su área (`handleStartSection`): introducción si no hay respuestas, primera pregunta sin responder si está a medias, resultado si hay nota. Los nombres siguen siendo el control accesible por teclado; no se añaden paradas de tabulación duplicadas.

### 2. Reiniciar
**Hoy:** `reset()` borra las respuestas sin confirmar y conserva las percepciones.

**Esperado:** si `hasUnsavedProgress(answers, selfEval)`, pedir confirmación indicando que se borrarán respuestas y percepciones y que se puede exportar antes. Al cancelar no cambia nada. Al aceptar, las percepciones vuelven a 5 y se vacían respuestas y navegación. Sin progreso, no se pregunta.

**Actualización 2027-01-01:** «Reiniciar» es ahora «Nueva evaluación» (`2026-12-28-progreso-en-la-cuenta.md`, requisito 5). Si el progreso queda guardado en la cuenta, no se pregunta, porque sigue en el historial. Se pide confirmación cuando el guardado no está activo o ha fallado y hay progreso que se perdería.

### 3. Fallo al revalidar la sesión
**Hoy:** al volver a la pestaña se consulta `/api/v1/me`; un fallo de red o 5xx pasa la sesión a `error` y oculta el cuestionario.

**Esperado:**
- Con sesión ya autenticada, un fallo de revalidación mantiene al usuario y la pantalla actual. La cabecera muestra un aviso no bloqueante con «Reintentar», que tampoco oculta la pantalla mientras consulta.
- Una revalidación correcta retira el aviso.
- Un 401 sigue llevando a la bienvenida: es una respuesta válida, no un fallo.
- Un fallo en la carga inicial, sin sesión previa, conserva el comportamiento actual (`2026-11-29-welcome-gate.md`, requisito 5).

### 4. Error del formulario de contacto
**Hoy:** `sendContactMessage` incluye el cuerpo de la respuesta del servidor en el error y `ContactForm` lo muestra.

**Esperado:** el usuario ve un mensaje genérico en español, sin código HTTP, cuerpo ni excepción técnica, también ante fallos de red. Lo escrito se conserva. El error puede llevar el código de estado para uso interno, pero no el cuerpo.

### 5. Respuestas que se pierden al cambiar de evaluación (añadido 2027-01-01)
**Hoy:** abrir otra evaluación tras un guardado fallido descarta lo que no se guardó. Si el historial no ha cargado, «Nueva evaluación» y abrir una evaluación indican que se guarda, pero no se guarda nada, y «Reintentar» sustituye lo respondido por la evaluación en curso.

**Esperado:**
- Al abrir otra evaluación se intenta guardar lo pendiente; si no se puede, se pide confirmación. Al cancelar no cambia nada.
- Tras «Nueva evaluación» o abrir una evaluación, los cambios se guardan aunque el historial no hubiera cargado.
- «Reintentar» conserva lo respondido mientras el historial no cargaba y lo guarda como evaluación nueva; la que estaba en curso sigue en el historial. Sin nada respondido, retoma la evaluación en curso.
- Con el guardado desactivado, abrir una evaluación no empieza a guardar.

## Criterios de aceptación

1. Con Salud en la pregunta 6, pulsar el pétalo de Emocional sin respuestas muestra su introducción.
2. Pulsar el pétalo de un área a medias abre su primera pregunta sin responder; el de un área completa, su resultado.
3. Cancelar «Reiniciar» conserva respuestas y percepciones; aceptar restablece ambas.
4. Autenticado y a mitad de cuestionario, un 503 o fallo de red tras `visibilitychange` conserva la pregunta y muestra «Reintentar»; un 401 muestra la bienvenida.
5. Un 500 con cuerpo `detalle interno` no muestra ni `500` ni `detalle interno`, y conserva los campos.
6. `npm test` y `npm run build` pasan.

## Impacto en tests

- `tests/contact-service.test.js` espera `/500/` en el mensaje del error: adaptarlo al nuevo contrato.
- `tests/header-mobile-menu.test.js` usa «Reiniciar» y `tests/header-session.test.js` cubre `visibilitychange`: revisar ambos.

## Fuera de alcance

- Persistencia en `localStorage` (`2026-11-28-v1-esencial.md`, tarea 2). Cuando exista, «Reiniciar» también deberá vaciarla.
- Cambios en `wol-api` y división de `App.jsx`.
