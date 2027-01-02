# Textos legales coherentes con la aplicación

## Objetivo

Que Cookies, Privacidad y Aviso legal describan lo que la aplicación hace de verdad. Es requisito para publicar. Esta spec define hechos que deben constar, no redacción jurídica: el texto final necesita revisión de un profesional.

## Problemas actuales (`src/data/legal-pages.json`)

- Cookies menciona cookies opcionales de análisis y un banner. Este repositorio no contiene ni lo uno ni lo otro.
- Privacidad solo declara los datos del formulario de contacto; el login con Google también trata el email y un identificador de usuario.
- El responsable es «Rueda de la Vida», sin identidad ni contacto.
- Desde `d7fe1ea` (2026-12-28) las respuestas y las percepciones se guardan en la cuenta, y Privacidad no lo dice.

## Estado (2027-01-01)

Hay un borrador en `legal-pages.json` (plan: `docs/superpowers/plans/2027-01-01-textos-legales.md`). Los datos que faltan están marcados como `[PENDIENTE: …]` y no se debe publicar mientras quede alguno. El consentimiento explícito antes de guardar respuestas está en la PR 6 y en la PR 1 de `wol-api`: ambas tienen que estar desplegadas antes de publicar estos textos.

## Información necesaria antes de implementar

De la propietaria:
1. Identidad del responsable, domicilio si procede y correo de contacto.
2. Plazos de conservación de cuentas, sesiones y mensajes.
3. Si habrá analítica. Por defecto, no.
   Edad mínima: 18 años (decidido por vanessa el 2027-01-02). La PR 6 pide confirmarla para aceptar el guardado en la cuenta, pero no al continuar sin guardar ni en la prueba de Finanzas.
   Conservación de la cuenta y las respuestas: hasta 2 años sin actividad, o antes si la persona lo pide (decidido por vanessa el 2027-01-02). Requisito previo a publicar: el borrado por inactividad de la PR 2 de `wol-api` (730 días desde el último uso con sesión iniciada). Borra la cuenta, las sesiones, las evaluaciones y el registro del permiso, sin aviso previo, pero no el email de `allowed_emails`. El plazo de los mensajes de contacto sigue pendiente.

Del repositorio `wol-api` (revisado el 2027-01-01 en `ed48dc5`):
4. Cookies: `__Host-wol_oauth` (10 minutos) y `__Host-wol_session` (7 días). Ambas son técnicas.
5. Datos: `google_sub`, email, rol y fecha de alta; lista `allowed_emails`; sesiones (solo el hash del token); evaluaciones con percepciones, respuestas y fechas. No se guardan resultados. Nada se borra por antigüedad, salvo las sesiones caducadas.
6. Proveedores: solo Google y Cloudflare (Workers y D1). El código no escribe registros. La región de D1 no está fijada en la configuración.
7. No existe `/api/v1/contacto`, así que el formulario de contacto no entrega mensajes con el destino por defecto.
8. Existe `DELETE /api/v1/evaluations/:id`, que la web no usa. No hay ruta para borrar la cuenta.

## Requisitos

1. **Cookies:** listar solo las cookies reales. Sin analítica, eliminar las menciones a análisis y banner.
2. **Privacidad:** cubrir login y contacto con datos tratados, finalidad, base jurídica, conservación, destinatarios, transferencias internacionales si las hay, derechos y cómo ejercerlos, y reclamación ante la autoridad de control.
3. **Respuestas del cuestionario:** explicar que se guardan en la cuenta mientras se responde (`/api/v1/evaluations`), que hay historial y que el archivo exportado no está cifrado. Pueden revelar datos de salud (artículo 9 del RGPD): indicar la base jurídica y que responder es voluntario.
   - Prueba de Finanzas sin registro (PR 5): las respuestas se guardan solo en `localStorage` (`wol-finance-trial`), se pueden borrar desde la prueba y solo se suben a la cuenta si la persona pulsa el botón. Los textos ya lo recogen, así que no se deben publicar antes que esa función. Si el registro se abre a todo el mundo, quitar las menciones a la lista de correos autorizados.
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
