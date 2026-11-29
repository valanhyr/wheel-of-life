# Cabecera fija y sesión de usuario

## Objetivo

Mantener visibles el título, la descripción y las acciones de la aplicación al desplazarse, e incorporar una sesión real de Google sin confundir al usuario con una cuenta simulada.

## Alternativas

- Una maqueta con usuario de ejemplo permite ver el desplegable, pero puede sugerir que existe una sesión real.
- **Sesión real mediante la API existente:** mostrar la identidad verificada y mantener separado el estado sin sesión. Se elige esta opción; requiere ampliar la API para disponer del email.

## Diseño

- La cabecera permanece visible durante el scroll, mantiene el título y la descripción, y presenta exportar, importar, reiniciar y el editor local como acciones con aspecto de enlaces. Las acciones conservan su comportamiento y semántica accesible.
- La cabecera y el menú se adaptan a móvil, mantienen el foco visible y no impiden utilizar el contenido. El desplegable se puede abrir y cerrar con teclado, incluido Escape.
- Mientras se consulta la sesión, la interfaz no inventa una identidad. Una respuesta `401` muestra «Iniciar sesión»; una sesión válida muestra el nombre anterior a `@` y un menú con «Cerrar sesión». Si la sesión anterior no dispone de email, se muestra una etiqueta genérica de cuenta. Un fallo de conexión se comunica sin presentarlo como un login exitoso.
- Las respuestas actuales solo están en memoria. Si existe progreso sin exportar o conservar, iniciar sesión solicita confirmación y recuerda la posibilidad de exportarlo; no se añade almacenamiento automático. Cerrar sesión se hace sin recargar la página y sin borrar el progreso en memoria.
- Google solicita los permisos `openid email`. La API comprueba que el email recibido está verificado, lo conserva junto al usuario y lo devuelve desde `/api/v1/me`; no registra tokens ni correos. La migración admite usuarios ya existentes sin email, que lo obtendrán en el siguiente login válido.
- El navegador usa rutas relativas `/api/v1/*`. Una Pages Function reenvía esas rutas al Worker mediante un Service Binding. En desarrollo, Vite reenviará ese prefijo al Worker local sin interferir con `/api/editor/questions`. Las credenciales y el origen se configuran localmente sin incluir secretos en el repositorio.

## Criterios de aceptación

1. Título, descripción y acciones existentes siguen visibles y funcionan; la cabecera permanece visible al desplazar la página.
2. Sin sesión se muestra el inicio de sesión; con sesión se muestra el prefijo del email y el menú permite cerrar sesión. Una sesión sin email usa un texto genérico.
3. La API solo acepta un email de Google verificado y conserva las comprobaciones existentes de OAuth, sesión y CSRF.
4. El login no abandona silenciosamente respuestas que solo están en memoria; cerrar sesión no las borra.
5. Se cubren con pruebas los estados de sesión, la navegación y la validación del email; se ejecutan las pruebas y compilaciones de ambos proyectos.

## Fuera de alcance

Guardar evaluaciones en D1, modificar el contrato de resultados, crear cuentas de prueba o desplegar recursos remotos. El alta de credenciales, las URI de redirección y el Service Binding reales deben configurarse en las cuentas correspondientes.
