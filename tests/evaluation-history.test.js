import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

async function withServer(check) {
  const server = await createServer({ configFile: false, cacheDir: "node_modules/.vite-evaluation-history-tests", optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom" });
  try { await check(server); } finally { await server.close(); }
}

const list = [
  { id: "c", status: "completed", answered: 224, createdAt: "2026-12-20T09:30:00.000Z", updatedAt: "2026-12-21T10:00:00.000Z", completedAt: "2026-12-21T10:00:00.000Z" },
  { id: "b", status: "in_progress", answered: 1, createdAt: "2026-12-28T10:00:00.000Z", updatedAt: "2026-12-28T10:05:00.000Z", completedAt: null },
];

test("el historial muestra cada estado: cargando, error, vacío y lista", async () => {
  await withServer(async (server) => {
    const { EvaluationHistoryView } = await server.ssrLoadModule("/src/components/EvaluationHistory.jsx");
    const render = (props) => renderToStaticMarkup(React.createElement(EvaluationHistoryView, { total: 224, ...props }));

    assert.match(render({ state: { status: "loading" } }), /Cargando tu historial/);
    const failed = render({ state: { status: "error", message: "No se pudo cargar tu historial." } });
    assert.match(failed, /No se pudo cargar tu historial/);
    assert.match(failed, />Reintentar</);
    assert.match(render({ state: { status: "ready", evaluations: [] } }), /Todavía no tienes evaluaciones/);
    assert.match(render({ state: { status: "ready", evaluations: [] } }), />Volver</);

    const html = render({ state: { status: "ready", evaluations: list }, currentId: "b" });
    assert.equal((html.match(/<li/g) ?? []).length, 2);
    assert.match(html, /2026/);
    assert.match(html, /224 de 224 respuestas/);
    assert.match(html, /1 de 224 respuestas/);
    assert.match(html, />Finalizada</);
    assert.match(html, />En curso</);
    assert.match(html, /Abierta ahora/);
  });
});

test("cada evaluación se abre con su botón y la actual no se puede reabrir", async () => {
  await withServer(async (server) => {
    const { EvaluationHistoryView } = await server.ssrLoadModule("/src/components/EvaluationHistory.jsx");
    const html = renderToStaticMarkup(React.createElement(EvaluationHistoryView, { total: 224, state: { status: "ready", evaluations: list }, currentId: "b" }));
    assert.equal((html.match(/>Ver resultados</g) ?? []).length, 1, "la finalizada se consulta");
    assert.match(html, /aria-label="Abrir evaluación del[^"]*"/);
    const current = html.slice(html.indexOf('data-evaluation="b"'), html.indexOf("</li>", html.indexOf('data-evaluation="b"')));
    assert.match(current, /disabled/);
    const other = html.slice(html.indexOf('data-evaluation="c"'), html.indexOf("</li>", html.indexOf('data-evaluation="c"')));
    assert.doesNotMatch(other, /disabled/);
    const inProgressOther = renderToStaticMarkup(React.createElement(EvaluationHistoryView, { total: 224, state: { status: "ready", evaluations: list }, currentId: null }));
    assert.match(inProgressOther, />Continuar</);
  });
});

test("la cabecera ofrece Mis evaluaciones y Nueva evaluación solo con sesión", async () => {
  await withServer(async (server) => {
    const { AppHeader } = await server.ssrLoadModule("/src/AppHeader.jsx");
    const render = (session) => renderToStaticMarkup(React.createElement(AppHeader, { session }));
    const signedIn = render({ status: "authenticated", user: { id: "u", email: "ana@example.com" } });
    assert.match(signedIn, />Mis evaluaciones</);
    assert.match(signedIn, />Nueva evaluación</);
    assert.doesNotMatch(signedIn, />Reiniciar</);
    assert.match(signedIn, />Exportar progreso</, "la copia de seguridad se mantiene");
    for (const session of [{ status: "anonymous" }, { status: "checking" }, { status: "error" }]) {
      assert.doesNotMatch(render(session), /Mis evaluaciones|Nueva evaluación/);
    }
  });
});

test("App guarda el progreso con useProgressSync y ofrece historial, finalizar y solo lectura", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.match(source, /useProgressSync\(/);
  assert.match(source, /EvaluationHistory/);
  assert.match(source, /Finalizar evaluación/);
  assert.match(source, /sync\.readOnly/);
  assert.match(source, /Progreso guardado/);
  assert.match(source, /onHistory=/);
  assert.match(source, /onNew=/);
});
