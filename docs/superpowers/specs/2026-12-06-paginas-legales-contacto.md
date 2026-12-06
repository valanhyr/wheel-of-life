# Páginas legales y formulario de contacto

## Intención
Añadir vistas para los enlaces legales del footer (Cookies, Privacidad, Aviso legal) y un formulario de contacto que envíe los datos a una API de forma segura, mostrando respuesta de éxito o error.

## Objetivos
- Cada enlace legal del footer tiene su propia ruta (`/cookies`, `/privacidad`, `/aviso-legal`) que renderiza el contenido desde un JSON estático.
- El formulario de contacto (ruta `/contacto`) valida los campos antes de enviar, segura los datos (HTTPS, no envía datos sensibles innecesarios, CSP-friendly) y muestra respuesta de éxito o error según lo que devuelva la API.
- Todo mobile first y responsive.
- Sin dependencias nuevas.

## Forma del JSON de páginas legales
`src/data/legal-pages.json`:
```json
{
  "pages": {
    "cookies": {
      "title": "Política de Cookies",
      "intro": "...",
      "sections": [{"heading": "...", "content": "..."}],
      "effectiveDate": "..."
    },
    "privacidad": { ... },
    "aviso-legal": { ... }
  }
}
```

## Formulario de contacto
- Campos: nombre, email, asunto, mensaje, aceptación de privacidad (checkbox obligatorio).
- Validación client-side: email con formato, campos requeridos, checkbox marcado.
- Envío: POST a `/api/v1/contacto` (o variable de entorno) con `Content-Type: application/json`.
- Respuesta API: `{ ok: true/false, message: "..." }`. Mostrar mensaje de éxito o error al usuario.
- Estado de carga durante el envío. Botón deshabilitado mientras se envía.

## No objetivos
- Backend real (la API puede ser un mock para desarrollo).
- Autenticación de usuario para enviar el formulario.
- Almacenamiento persistente de mensajes en el frontend.

## Criterios de aceptación
1. Páginas legales renderizan título, intro, secciones y fecha de entrada en vigor desde `legal-pages.json`.
2. Formulario de contacto valida campos y no envía si hay errores.
3. Formulario muestra estado de carga, éxito y error según respuesta de la API.
4. Enlaces del footer apuntan a las rutas legales y de contacto.
5. `npm test` y `npm run build` pasan.
6. Diseño mobile first y tokens Niebla reutilizados.
