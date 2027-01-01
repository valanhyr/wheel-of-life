# Prueba de Finanzas implementation plan

> Governing spec: `docs/superpowers/specs/2027-01-01-prueba-finanzas.md`.

## Task 1 — Almacenamiento en el dispositivo
Files: `src/data/finance-trial.js`, `tests/finance-trial.test.js`. Interfaces: `loadTrial`, `saveTrial`, `clearTrial`. RED/GREEN: `node --test tests/finance-trial.test.js`.

## Task 2 — Recorrido, recursos e invitación
Files: `src/App.jsx`, `src/Welcome.jsx`, `src/FinanceRecommendations.jsx`, `src/data/area-resources.json`, `src/index.css`, `tests/finance-trial.test.js`, `tests/v1-rendering.test.js`. Interfaces: `FinanceTrial`, `Welcome({ onTrial, trialStarted })`, `FinanceRecommendations({ defaultRoute })`. RED/GREEN: same and `tests/v1-rendering.test.js`.

## Task 3 — Paso a la cuenta
Files: `src/App.jsx`, `tests/finance-trial.test.js`. RED/GREEN: same, then `npm test` and `npm run build`.
