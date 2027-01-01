# wheel-of-life
Aplicación React para comparar la percepción inicial de ocho áreas de la vida con un cuestionario y explorar sus resultados.

## Desarrollo

- `npm install`
- `npm run dev`
- `npm test` (Node 22.12 o posterior)
- `npm run build`

## Conexión con la API

La web utiliza rutas relativas `/api/v1/*`. En desarrollo, Vite las reenvía al Worker local en `http://127.0.0.1:8787`; el editor local `/api/editor/questions` mantiene su ruta independiente.

1. En el proyecto `wol-api`, aplica las migraciones locales con `npx wrangler d1 migrations apply wol-api-db --local` y arranca el Worker con `npm run dev`.
2. En `wol-api/.dev.vars`, configura `APP_ORIGIN` con el origen exacto mostrado por Vite, por ejemplo `http://127.0.0.1:5173`, y configura las credenciales de Google. No compartas ese archivo.
3. En Google Cloud, registra la URI de redirección de ese mismo origen, por ejemplo `http://127.0.0.1:5173/api/v1/auth/google/callback`.
4. Arranca la web con `npm run local`. Si el Worker usa otro puerto, establece `WOL_API_LOCAL_URL` en el entorno de Vite; no incluyas secretos en esa variable.

### Entornos

- `npm run local`: web local contra la API local (`WOL_API_LOCAL_URL`, por defecto `http://127.0.0.1:8787`). Es el único modo donde funciona el login completo con Google.
- `npm run dev`: web local contra la API de desarrollo (`WOL_API_DEV_URL`, por defecto `wol-api-dev`). Sirve para ver datos reales; el login no completa porque Google vuelve al origen de Pages.
- `npm run prod`: web local contra la API de producción. Exige `WOL_API_PROD_URL` (por ejemplo en `.env.prod`, ignorado por git; ver `.env.example`) y avisa de que usa datos reales. Hoy no existe Worker de producción, así que falla hasta que se cree.
- `WOL_API_TARGET` sobrescribe el destino de cualquiera de los modos.

En Cloudflare Pages, configura un Service Binding llamado `WOL_API` hacia el Worker `wol-api` y registra en Google la URI `https://TU-PROYECTO.pages.dev/api/v1/auth/google/callback`. Ajusta el `APP_ORIGIN` del Worker al origen de Pages y aplica las migraciones remotas antes de desplegar. La función `functions/api/v1/[[path]].js` reenvía las peticiones sin exponer el Worker directamente.

La cabecera muestra «Iniciar sesión» cuando no hay una sesión activa y el nombre anterior a `@` cuando Google ha verificado el email. Las sesiones antiguas sin email muestran «Mi cuenta» hasta el siguiente inicio de sesión. Si hay progreso en memoria, la aplicación avisa antes de salir hacia Google; se puede exportar primero. Cerrar sesión no borra el progreso actual.

## Versión Esencial

La aplicación recorre las 96 preguntas de nivel `core` (12 por área, tres por dimensión) y calcula la nota solo con ellas. Finanzas se puede probar sin cuenta, con las respuestas solo en `localStorage` (`src/data/finance-trial.js`); las demás áreas exigen iniciar sesión y se guardan en la cuenta. Las preguntas `extended`, la prioridad, el contexto y las señales se conservan en el código, sin acceso desde la aplicación; lo que sigue sobre 22 puntuables describe ese banco completo. Los libros de cada área están en `src/data/area-resources.json`; los de Finanzas, en sus rutas. Spec: `docs/superpowers/specs/2026-11-28-v1-esencial.md`.

## Datos y cálculo

- `src/data/questions.json`: ocho áreas y 216 preguntas. Cada área aporta 22 puntuables con factores transversales, 1 de prioridad y 4 de contexto.
- `src/data/response-scales.json`: escalas compartidas de respuesta. Las opciones incluyen su puntuación y las escalas numéricas indican si se invierten.
- `src/data/finance-rules.json`: dependencias por dimensión, pesos, desempates y notas de contexto.
- `src/data/finance-results.json`: catálogo de interpretaciones financieras.
- `src/data/work-rules.json`: dependencias, pesos, desempates y notas de contexto de Trabajo.
- `src/data/work-results.json`: interpretaciones por área, dimensión, percepción, factores transversales y patrones de Trabajo.
- Las seis áreas restantes tienen sus propios archivos `*-rules.json`, `*-results.json` y ejemplos `tests/fixtures/*-demo.json`, según la tabla siguiente.
- `src/data/additional-areas.js`: registro de los catálogos y reglas de las seis áreas ampliadas.
- `src/data/actions.json`: textos generales anteriores y ejercicios de reflexión compartidos.
- `src/data/scoring.js`: normalización, agregación y selección de resultados. Las expresiones descriptivas del catálogo no se ejecutan como código.

Finanzas procede de `work/rueda_vida_demo_finanzas_trabajo_v02_cuestionario_finanzas.json`, sección `questionnaires.Finanzas`. Las respuestas antiguas de `answers` corresponden al piloto anterior y no se usan. El ejemplo v02 está aislado en `tests/fixtures/finance-demo.json`; nunca se precarga en la aplicación.

Trabajo conserva las doce preguntas de trabajo del piloto y amplía el cuestionario a 22 puntuables: Satisfacción (5), Desarrollo (5), Condiciones (6) y Proyección (6). Todas alimentan factores transversales mediante `factors` y `factorWeights`, como en Finanzas; no son preguntas adicionales. La pregunta de prioridad y las cuatro de contexto completan las 27 del bloque. El ejemplo sintético está en `tests/fixtures/work-demo.json` y nunca se precarga. La prioridad usa números enteros del 1 al 10. Las escalas reutilizan las de Finanzas.

## Áreas completas

Las seis áreas ampliadas conservan sus cuatro dimensiones y sus preguntas originales. Cada bloque contiene 5, 5, 6 y 6 preguntas puntuables en el orden de dimensiones indicado. Todas incluyen asociaciones a factores transversales; no se añaden preguntas extra para calcular esos factores.

| Área | Prefijo de archivos | Dimensiones (5 / 5 / 6 / 6 preguntas) |
| --- | --- | --- |
| Salud | `health` | Hábitos · Energía y vitalidad · Cuidado preventivo · Relación con el cuerpo |
| Emocional | `emotional` | Gestión emocional · Estrés y carga mental · Autoestima · Calma y satisfacción |
| Relaciones | `relationships` | Calidad de los vínculos · Comunicación · Límites · Apoyo y reciprocidad |
| Familia | `family` | Conexión · Comunicación · Reparto de responsabilidades · Tiempo y presencia |
| Trabajo | `work` | Satisfacción · Desarrollo · Condiciones · Proyección |
| Finanzas | `finance` | Control · Seguridad · Hábitos financieros · Proyección |
| Crecimiento | `growth` | Autoconocimiento · Aprendizaje · Objetivos · Coherencia |
| Ocio | `leisure` | Tiempo disponible · Disfrute · Descanso · Prioridad personal |

Por ejemplo, Salud utiliza `src/data/health-rules.json`, `src/data/health-results.json` y `tests/fixtures/health-demo.json`. Los ejemplos son sintéticos y nunca se precargan en la aplicación. Los seis nuevos ejemplos incluyen puntuaciones esperadas para verificar sus cálculos.

La percepción de cada área se recoge al iniciar su sección del cuestionario. La prioridad y el contexto se preguntan dentro del cuestionario y no afectan a la nota. Cada dimensión pesa un 25 %, independientemente de su número de preguntas. No se publica la nota del área hasta completar sus 22 preguntas puntuables; las dimensiones incompletas se etiquetan como parciales. Solo se redondea al mostrar el resultado. La rueda, la comparación, las alertas y el detalle utilizan el mismo resultado calculado.

Las señales transversales se calculan por separado en las ocho áreas, exigen al menos dos respuestas por factor y se muestran como provisionales. No se combinan todavía entre áreas. El primer foco es la dimensión más baja; entre dimensiones a no más de 0,25 puntos del mínimo se utiliza el orden `focusOrder` de cada archivo de reglas. Los patrones globales de puntuaciones bajas o estables tienen precedencia sobre los patrones parciales. Finanzas y Trabajo conservan sus patrones anteriores.

Las seis áreas nuevas incluyen ocho lecturas de patrones: puntuaciones bajas en todo, estabilidad en todo, cuatro contrastes entre dimensiones, base equilibrada para mejorar y lectura mixta. Las reglas `patternRules` contienen comparaciones explícitas `gte` y `lt` y se comprueban en orden, después de los patrones globales. Las cadenas `condition` de los catálogos son documentación; no se evalúan como código. Las reglas `contextRules` seleccionan notas por respuestas concretas sin alterar las puntuaciones.

La brecha visible conserva el sentido de la aplicación: resultado menos percepción. Los catálogos usan internamente el signo opuesto. Todas las áreas aplican las bandas 4, 6 y 7,5 y la tolerancia de alineación de menos de 1 punto. Las seis áreas ampliadas dejan de publicar medias parciales y adoptan las mismas reglas de completitud y comparación que Finanzas y Trabajo.

Los textos de Salud y Emocional describen experiencias cotidianas de cuidado y bienestar, sin diagnóstico clínico. El contexto de cada bloque permite recoger cambios recientes, límites de recursos y preocupaciones. Familia admite como referencia la familia elegida y contempla la distancia sin convertir más contacto en un objetivo obligatorio.

La navegación usa «Siguiente» para permitir revisar cada selección antes de continuar.

## Verificación

`npm test` comprueba estructura, escalas, ponderación, contexto, factores, patrones, umbrales, respuestas incompletas e independencia entre áreas. También renderiza las 224 preguntas, los ocho detalles de resultado y los puntos de la rueda con ejemplos completos y parciales. `npm run build` verifica la compilación de producción.

## Frontdesk (edición del catálogo)

`/frontdesk` es un editor tipo CMS del catálogo: modo Visualizar (tabla de solo texto, con orden por columna y menú para elegir qué columnas ver) y modo Editar, menú por categorías, selector de versión (borrador editable, publicada y archivadas en solo lectura), búsqueda y filtros por área y estado, desplegables para las referencias, edición en línea con guardado en bloque, acciones sobre varias filas (ocultar, mostrar, asignar un valor) y publicación. Nunca se borra: se oculta. Consume `/api/v1/admin/catalog/draft` de `wol-api`.

- **Local:** añade `LOCAL_ADMIN="true"` a `wol-api/.dev.vars` (con `APP_ORIGIN` en `http://127.0.0.1:5173`), arranca el Worker y `npm run local`, y abre `http://127.0.0.1:5173/frontdesk`. No hace falta iniciar sesión ni configurar Google.
- **Cloudflare (dev/prod):** la API exige una sesión con rol de administrador. Sin sesión la página ofrece iniciar sesión con Google; con una cuenta que no es administradora muestra un aviso de permisos. Para dar el rol, ver `scripts/make-admin.sql` en `wol-api`.

## Catálogo desde la API

Tras iniciar sesión, la web pide `GET /api/v1/catalog` y usa el catálogo **publicado** en la base de datos (áreas, preguntas, escalas, reglas, textos de resultado, acciones y recursos de finanzas). Lo que se edita y publica en `/frontdesk` se ve en la web al recargar. Mientras carga muestra "Cargando cuestionario…"; si la API no responde se usa la copia empaquetada de `src/data/*.json` y se avisa de ello. Esos JSON también son la base de los tests y de la importación inicial (`scripts/seed-catalog.mjs` en `wol-api`), y `QuestionEditor` (solo en desarrollo) sigue editando únicamente esos archivos.

- `src/data/catalog-bundle.js`: `bundledCatalog` (copia empaquetada) y `catalogFromApi` (adapta la respuesta de la API; los tests comprueban que da exactamente los mismos resultados que los JSON).
- `src/data/scoring.js`: `setCatalog(catalog)` sustituye el catálogo activo; sus exports son enlaces vivos.
- Con sesión y catálogo de la API, el progreso se **guarda en tu cuenta mientras respondes** (`/api/v1/evaluations`): se retoma la evaluación en curso, "Mis evaluaciones" muestra el historial, "Nueva evaluación" empieza otra y "Finalizar evaluación" la cierra (solo lectura). Si se usa la copia local del catálogo, el progreso no se guarda en la cuenta. Exportar e importar siguen como copia de seguridad.
- El archivo de progreso exportado pasa a la **versión 2** (id de la pregunta en lugar de `uid`); los de la versión 1 se siguen importando.
