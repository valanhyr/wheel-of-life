# Página de bienvenida y acceso restringido a la rueda

## Objetivo

Los visitantes sin sesión ven una página de bienvenida. Solo los usuarios autenticados, cuyo email la API ha admitido, acceden a la rueda y al cuestionario. La API restringe el acceso mediante `allowed_emails` (repositorio `wol-api`); este documento cubre solo el frontend.

## Requisitos

1. **Visitante anónimo** (`/api/v1/me` devuelve 401): se muestra la página de bienvenida y no se muestra la rueda, el ranking, el cuestionario ni el editor.
2. **Bienvenida:** título, subtítulo, descripción y un hero con una ilustración de la rueda de ocho áreas. El hero es decorativo y no interactivo (sin botones ni etiquetas de acción). El botón «Iniciar sesión» sigue siendo el del encabezado (`/api/v1/auth/google`); no hay un segundo botón.
3. **Usuario autenticado:** se muestra la vista actual de la rueda sin cambios.
4. **Comprobando sesión:** no se muestra ni la bienvenida ni la rueda; el encabezado indica «Comprobando sesión…».
5. **Error de sesión (503 u otro):** no se muestra ni la bienvenida ni la rueda; el encabezado mantiene el aviso y «Reintentar».
6. **Login denegado:** si la URL contiene `?login=denied`, la bienvenida muestra un aviso (`role="alert"`) indicando que la cuenta no tiene acceso. El parámetro se elimina de la URL con `history.replaceState`.
7. **Encabezado:** las acciones «Editar preguntas», «Exportar progreso», «Importar progreso» y «Reiniciar» solo aparecen con sesión autenticada. La nota sobre el archivo JSON solo aparece con sesión autenticada.
8. `App` acepta una prop opcional `initialSession` (por defecto `{ status: "checking" }`) para renderizar estados concretos en pruebas de servidor.
9. Se mantiene el aviso de confirmación antes de iniciar sesión cuando hay progreso sin exportar.

## Criterios de aceptación

- Con 401, el DOM contiene la bienvenida y el enlace `a[href="/api/v1/auth/google"]`, y no contiene `.layout`, el ranking ni `Exportar progreso`.
- Con usuario autenticado, el DOM contiene la rueda, `Ranking sugerido` y las acciones de transferencia.
- Con `?login=denied`, aparece el aviso y la URL queda sin ese parámetro.
- `npm test` y `npm run build` pasan.

## Fuera de alcance

- Servir las preguntas desde la API: el contenido sigue en el bundle, por lo que esto es control de acceso de interfaz y no confidencialidad.
- Un segundo botón de login en la bienvenida.
