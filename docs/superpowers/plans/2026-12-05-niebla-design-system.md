# Niebla Design System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Llevar Niebla a la app con tokens y primitivas reutilizables, mobile first.

**Architecture:** `src/styles/niebla.css` define tokens, primitivas y variantes para las clases de UI existentes, cargado tras `src/index.css`. `App.jsx` adapta la geometría SVG de la rueda y reutiliza primitivas en superficies comunes. Guía de mantenimiento en `docs/design/niebla.md`.

**Tech Stack:** React, CSS, Vite, node:test.

**Spec:** `docs/superpowers/specs/2026-12-05-niebla-design-system.md`

### Task 1: Tokens, primitivas y vistas responsive
**Files:** `src/styles/niebla.css`, `src/main.jsx`, `src/App.jsx`, `docs/design/niebla.md`, `tests/niebla-design.test.js`.
**Interfaces:** tokens CSS `--bg-0`, `--surface`, `--text`, `--accent-1`, etc. compatibles con CSS existente; `.ui-panel`, `.ui-inset`, `.ui-button`; `layout` mobile-first.
- [ ] RED: prueba de tokens, carga de tema y composición responsive; `node --test tests/niebla-design.test.js`.
- [ ] GREEN: implementar CSS y documentación; misma prueba y `npm test`.
- [ ] Review: comprobar cascada, controles de 44px, foco y reglas a 768px / 1200px.
- [ ] Commit boundary: estilos y guía (no hacer commit sin autorización).

### Task 2: Rueda de pétalos y bienvenida
**Files:** `src/App.jsx`, `src/Welcome.jsx`, `tests/niebla-design.test.js`.
**Interfaces:** `Wheel` mantiene props, callbacks, labels accesibles; `WheelHero` conserva SVG decorativo.
- [ ] RED: SSR exige ocho pétalos interactivos y estados pendientes; `node --test tests/niebla-design.test.js`.
- [ ] GREEN: adaptar SVG y verificar `node --test tests/niebla-design.test.js` + `npm test`.
- [ ] Review: conservar test de renderizado y puntuaciones parciales; responsive y movimiento reducido.
- [ ] Commit boundary: geometría SVG (no hacer commit sin autorización).

### Verificación de rama
- [ ] `npm test` y `npm run build`; revisar `git diff --check` y no incluir cambios ajenos.
