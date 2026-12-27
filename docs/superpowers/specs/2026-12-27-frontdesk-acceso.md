# Frontdesk: acceso a la edición del catálogo

## Objetivo

Página `/frontdesk` para editar el catálogo de preguntas y textos que sirve la API (`/api/v1/admin/catalog/draft`).
Resuelve el **acceso**, el flujo de borrador (crear, publicar) y la edición de filas de cada recurso.

## Requisitos

1. **Local sin restricciones:** con la API local (`npm run local`) y `LOCAL_ADMIN="true"` en `wol-api/.dev.vars`,
   `/frontdesk` funciona sin iniciar sesión ni configurar Google.
2. **Cloudflare solo para administradores:** en Pages/Workers la API exige sesión con `role = 'admin'`. El frontal
   muestra "iniciar sesión" ante 401 y "sin permisos" ante 403; la autorización real es siempre la de la API.
3. El acceso local solo se activa con `LOCAL_ADMIN="true"` **y** un `APP_ORIGIN` http en `localhost`/`127.0.0.1`.
   Un `APP_ORIGIN` https lo desactiva aunque la variable exista.
4. Las operaciones que modifican datos siguen exigiendo el encabezado `Origin` (protección CSRF).

## Criterios de aceptación

- `loadDraft` distingue borrador / sin borrador (404) / sin sesión (401) / sin permisos (403) y rechaza errores de red,
  caídas y respuestas mal formadas.
- `createDraft` y `publishDraft` usan POST con `credentials: "same-origin"` y exponen el mensaje de error de la API.
- `FrontdeskView` muestra un estado por cada caso y deshabilita las acciones mientras hay una operación en curso.
- `/frontdesk` se enruta a `Frontdesk` sin exigir el flujo de la rueda.
- Cada fila se puede editar (solo se envían los campos modificados; las claves no se cambian), ocultar o mostrar (`active`) y se
  pueden crear filas nuevas. Nunca se borra. Los errores de la API se muestran en el formulario.
- El formulario se genera a partir de la descripción de recursos de la API: texto, número, entero, booleano, enumerado, lista
  de textos (una por línea) y objeto JSON; los campos anulables vacíos se guardan como `null`.

## Editor tipo CMS (ampliación)

- **Categorías:** el menú lateral agrupa los recursos (Estructura, Preguntas, Escalas y bandas, Resultados, Contexto, Guía y acciones,
  Finanzas) con nombres legibles; los recursos nuevos de la API aparecen en "Otros".
- **Versión:** un selector permite ver el borrador (editable), la versión publicada y las archivadas (solo lectura).
- **Filtros:** búsqueda de texto sin distinguir acentos ni mayúsculas, filtro por área y por estado (visibles / ocultas).
- **Desplegables:** las claves que referencian otros recursos (`area_id`, `response_scale`, `scale_id`, `band_id`, `question_id`,
  `dimension`, `tier`) y los enumerados se eligen de una lista; la dimensión se limita al área de la fila.
- **Edición en bloque:** las celdas se editan en línea y los cambios quedan marcados como pendientes hasta "Guardar N cambios"
  (una sola petición atómica) o "Descartar". Con filas seleccionadas se pueden ocultar, mostrar o asignar un valor a una columna.
- **API:** `GET /versions`, `GET /versions/:id/:recurso` y `PATCH /draft/:recurso` con `{changes:[{key, values}]}` (máx. 200).

## Visualizar / Editar, orden y columnas (ajuste)

- **Dos modos en el borrador:** "Visualizar" (por defecto) es una tabla de solo texto, sin controles; "Editar" habilita las celdas
  editables, la selección de filas, las acciones en bloque, "Nueva fila" y el formulario completo (botón "Editar fila").
  Las versiones publicadas y archivadas siempre se ven en solo lectura. Salir de Editar con cambios pendientes pide confirmación.
- **Orden:** cada cabecera ordena ascendente, descendente y sin orden (con `aria-sort`); los textos se comparan con acentos y los
  números como números; los valores vacíos quedan siempre al final.
- **Columnas:** el menú "Columnas" elige qué columnas se muestran por recurso (las claves no se pueden ocultar) y se recuerda en el
  navegador (`localStorage`, clave `wol-frontdesk-columns`). "Restablecer columnas" vuelve a mostrar todas.
- **Contraste:** los campos del frontdesk usan fondo y texto propios (tema oscuro) para que se lean siempre.
