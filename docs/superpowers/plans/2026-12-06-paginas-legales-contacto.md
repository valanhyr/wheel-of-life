# Páginas legales y formulario de contacto — Plan

> **For agentic workers:** Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Páginas legales (Cookies, Privacidad, Aviso legal) + formulario de contacto con envío seguro a API y manejo de respuestas.

**Spec:** `docs/superpowers/specs/2026-12-06-paginas-legales-contacto.md`

**Tech Stack:** React, CSS, Vite, node:test, fetch.

---

### Task 1: JSON de páginas legales y componente LegalPage
**Files:**
- Create: `src/data/legal-pages.json`
- Create: `src/components/LegalPage.jsx`
- Create: `tests/legal-page.test.js`
- Modify: `src/App.jsx` (rutas /cookies, /privacidad, /aviso-legal)

**Interfaces:**
- `LegalPage({ slug })`: lee `legal-pages.json`, renderiza título, intro, secciones y fecha. Si no existe la página, muestra 404 suave.
- `tests/legal-page.test.js`: SSR render para cada slug, verifica título y contenido.

- [ ] RED: test fallante (módulo inexistente).
- [ ] GREEN: crear JSON y componente, test pasa.
- [ ] Review: comprobar que se usa tokens Niebla (ui-panel, etc.).
- [ ] Commit boundary: `git add src/data/legal-pages.json src/components/LegalPage.jsx tests/legal-page.test.js; git commit`

---

### Task 2: Servicio de contacto y formulario
**Files:**
- Create: `src/services/contactService.js`
- Create: `src/components/ContactForm.jsx`
- Create: `tests/contact-service.test.js`
- Create: `tests/contact-form.test.js`
- Modify: `src/App.jsx` (ruta /contacto)

**Interfaces:**
- `sendContactMessage(data, { fetchImpl = fetch } = {})`: POST JSON a endpoint de contacto, valida respuesta `{ ok, message }`.
- `ContactForm()`: formulario con validación client-side, estados de carga/éxito/error.
- Tests: servicio rechaza respuestas no OK; formulario valida email, campos vacíos, checkbox.

- [ ] RED: tests fallantes.
- [ ] GREEN: implementar servicio y formulario.
- [ ] Review: validación de email, botón deshabilitado durante carga, mensaje de error visible.
- [ ] Commit boundary: `git add src/services/contactService.js src/components/ContactForm.jsx tests/; git commit`

---

### Task 3: Integración en rutas y footer
**Files:**
- Modify: `src/App.jsx` (montar LegalPage y ContactForm en rutas)
- Modify: `src/App.jsx` o `src/components` (enlaces del footer ya existen, verificar que apuntan a las rutas correctas)
- Modify: `src/index.css` o `src/styles/niebla.css` (estilos de formulario y páginas legales usando tokens Niebla)

**Interfaces:**
- Rutas: `/cookies`, `/privacidad`, `/aviso-legal`, `/contacto`.
- Formulario usa variables de entorno para la URL de la API (`VITE_CONTACT_API_URL` o similar).

- [ ] RED: test de rutas renderiza componentes correctos.
- [ ] GREEN: montar en App.jsx con rutas condicionales.
- [ ] Review: formulario móvil-first, campos apilados, botón ancho completo en móvil.
- [ ] Commit boundary: `git add src/App.jsx src/styles/niebla.css; git commit`

---

### Verificación final
- [ ] `npm test` completo → PASS
- [ ] `npm run build` → PASS
- [ ] `git diff --check` → sin errores de espacio en blanco
