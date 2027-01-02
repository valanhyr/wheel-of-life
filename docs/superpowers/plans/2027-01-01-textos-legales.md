# Textos legales coherentes Implementation Plan

**Goal:** Que Cookies, Privacidad y Aviso legal describan lo que hace la aplicación, con huecos marcados para los datos que faltan.

**Architecture:** Solo cambia el contenido de `src/data/legal-pages.json`; `LegalPage.jsx` y las rutas no cambian.

**Tech Stack:** JSON, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-27-textos-legales.md`

## Global Constraints

- No inventar datos del titular, plazos, cookies ni proveedores: usar `[PENDIENTE: …]`.
- No publicar hasta completar los huecos y tener la revisión de un profesional.

### Task 1: Borrador de los textos

**Files:** `src/data/legal-pages.json`, `tests/legal-content.test.js`

- [x] RED: `node --test tests/legal-content.test.js` falla con los textos anteriores.
- [x] GREEN: redactar los textos; los tres tests de contenido pasan y el de huecos queda como `todo`.
- [x] `npm test` y `npm run build`.

### Task 2: Cierre antes de publicar

**Files:** los mismos

- [ ] Completar los huecos con la propietaria y contrastar con `wol-api`.
- [ ] Confirmar que existe el paso de consentimiento explícito (spec propia).
- [ ] Revisión profesional confirmada por la propietaria.
- [ ] Quitar `todo` del test de huecos y comprobar que pasa.
