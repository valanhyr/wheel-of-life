# Textos legales coherentes con la aplicación

## Objetivo

Que Cookies, Privacidad y Aviso legal describan lo que la aplicación hace de verdad. Es requisito para publicar. Esta spec define hechos que deben constar, no redacción jurídica: el texto final necesita revisión de un profesional.

## Problemas actuales (`src/data/legal-pages.json`)

- Cookies menciona cookies opcionales de análisis y un banner. Este repositorio no contiene ni lo uno ni lo otro.
- Privacidad solo declara los datos del formulario de contacto; el login con Google también trata el email y un identificador de usuario.
- El responsable es «Rueda de la Vida», sin identidad ni contacto.
- Desde `d7fe1ea` (2026-12-28) las respuestas y las percepciones se guardan en la cuenta, y Privacidad no lo dice.

## Estado (2027-01-01)

Hay un borrador en `legal-pages.json` (plan: `docs/superpowers/plans/2027-01-01-textos-legales.md`). Los datos que faltan están marcados como `[PENDIENTE: …]` y no se debe publicar mientras quede alguno. Además, la aplicación no pide consentimiento explícito antes de guardar respuestas que pueden revelar datos de salud: ese paso necesita su propia spec y es requisito para publicar.

## Información necesaria antes de implementar

De la propietaria:
1. Identidad del responsable, domicilio si procede y correo de contacto.
2. Plazos de conservación de cuentas, sesiones y mensajes.
3. Si habrá analítica. Por defecto, no.

Del repositorio `wol-api`, no revisado en este análisis:
4. Cookies emitidas: nombre, finalidad y duración.
5. Datos guardados de cada usuario y destino de los mensajes de contacto.
6. Proveedores que intervienen, además de Google y Cloudflare.

## Requisitos

1. **Cookies:** listar solo las cookies reales. Sin analítica, eliminar las menciones a análisis y banner.
2. **Privacidad:** cubrir login y contacto con datos tratados, finalidad, base jurídica, conservación, destinatarios, transferencias internacionales si las hay, derechos y cómo ejercerlos, y reclamación ante la autoridad de control.
3. **Respuestas del cuestionario:** explicar que se guardan en la cuenta mientras se responde (`/api/v1/evaluations`), que hay historial y que el archivo exportado no está cifrado. Pueden revelar datos de salud (artículo 9 del RGPD): indicar la base jurídica y que responder es voluntario.
4. **Aviso legal:** identificar al titular y mencionar los enlaces de afiliación de Amazon del pie.
5. Actualizar `effectiveDate` con la fecha real de publicación.
6. Mantener el formato JSON y las rutas `/cookies`, `/privacidad` y `/aviso-legal`.

## Criterios de aceptación

1. Los textos no mencionan funciones inexistentes (analítica, banner).
2. Cada dato que recogen la web y la API aparece en Privacidad, contrastado con `wol-api`.
3. No quedan marcadores ni datos inventados; si falta un dato, no se publica.
4. La propietaria confirma la revisión profesional.
5. `npm test` y `npm run build` pasan.

## Fuera de alcance

- Implementar analítica o un gestor de consentimiento.
- Borrado de cuenta en la API: abrir una spec en `wol-api` si no existe.
- Pantalla de consentimiento explícito: necesita su propia spec.
