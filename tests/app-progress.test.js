import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React, { act } from "react";
import { createServer } from "vite";
import { Window } from "happy-dom";

const catalog = JSON.parse(readFileSync(new URL("./fixtures/catalog-api.json", import.meta.url), "utf8"));
const user = { id: "u1", email: "ana@example.com" };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function run(check) {
  const window = new Window({ url: "http://127.0.0.1:5173/" });
  const previous = new Map();
  const define = (key, value) => {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  for (const [key, value] of Object.entries({
    window, document: window.document, navigator: window.navigator, HTMLElement: window.HTMLElement, Event: window.Event,
    MouseEvent: window.MouseEvent, IS_REACT_ACT_ENVIRONMENT: true,
  })) define(key, value);
  window.confirm = () => true;
  const server = await createServer({ configFile: false, cacheDir: "node_modules/.vite-app-progress-tests", optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom" });
  const { createRoot } = await import("react-dom/client");
  const host = window.document.createElement("div");
  window.document.body.appendChild(host);
  const root = createRoot(host);
  const realFetch = globalThis.fetch;
  try {
    const { default: App } = await server.ssrLoadModule("/src/App.jsx");
    const scoring = await server.ssrLoadModule("/src/data/scoring.js");
    const { bundledCatalog } = await server.ssrLoadModule("/src/data/catalog-bundle.js");
    const settle = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await wait(15); }); };
    const click = async (text) => {
      const button = [...host.querySelectorAll("button")].find((b) => b.textContent.trim() === text);
      assert.ok(button, `no hay botón "${text}"`);
      await act(async () => { button.dispatchEvent(new window.MouseEvent("click", { bubbles: true })); });
      await settle();
    };
    const mount = async () => { await act(async () => { root.render(React.createElement(App, { initialSession: { status: "authenticated", user } })); }); await settle(); };
    try {
      await check({ host, mount, click, settle, setFetch: (fn) => { globalThis.fetch = fn; }, scoring });
    } finally {
      scoring.setCatalog(bundledCatalog);
    }
  } finally {
    await act(async () => { root.unmount(); });
    await server.close();
    globalThis.fetch = realFetch;
    for (const [key, descriptor] of previous) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; }
    await window.happyDOM.close();
  }
}

function api({ evaluations = [], catalogStatus = 200 } = {}) {
  const calls = [];
  const handler = async (url, options = {}) => {
    const method = options.method ?? "GET";
    calls.push({ method, url, body: options.body ? JSON.parse(options.body) : undefined });
    if (url === "/api/v1/me") return Response.json({ user });
    if (url === "/api/v1/catalog") return catalogStatus === 200 ? Response.json(catalog) : new Response(null, { status: catalogStatus });
    if (url === "/api/v1/evaluations" && method === "GET") return Response.json({ evaluations: evaluations.map(({ answers, perceptions, ...summary }) => ({ ...summary, answered: Object.keys(answers ?? {}).length })) });
    const match = /^\/api\/v1\/evaluations\/([\w-]+)$/.exec(url);
    const found = match && evaluations.find((e) => e.id === match[1]);
    if (found && method === "GET") return Response.json({ ...found, answered: Object.keys(found.answers ?? {}).length });
    return new Response(null, { status: 404 });
  };
  return { handler, calls, writes: () => calls.filter((c) => c.method !== "GET") };
}

const evaluation = (extra = {}) => ({
  id: "ev-1", catalogVersion: catalog.version.id, status: "in_progress", createdAt: "2026-12-28T10:00:00.000Z", updatedAt: "2026-12-28T10:05:00.000Z", completedAt: null,
  perceptions: { salud: 8 }, answers: { SAL_HAB_01: "a_menudo" }, ...extra,
});

test("al iniciar sesión carga el catálogo, retoma la evaluación en curso y muestra el historial", async () => {
  await run(async ({ host, mount, click, setFetch }) => {
    const server = api({ evaluations: [evaluation(), evaluation({ id: "ev-0", status: "completed", completedAt: "2026-12-20T10:00:00.000Z", createdAt: "2026-12-20T09:00:00.000Z", answers: {} })] });
    setFetch(server.handler);
    await mount();
    assert.doesNotMatch(host.textContent, /Cargando cuestionario/);
    assert.match(host.textContent, /Los cambios se guardan automáticamente/);
    assert.deepEqual(server.writes(), [], "retomar no escribe nada");

    await click("Mis evaluaciones");
    assert.match(host.textContent, /1 respuesta guardada/);
    assert.match(host.textContent, /Abierta ahora/);
    assert.match(host.textContent, /Finalizada/);

    await click("Volver");
    assert.doesNotMatch(host.textContent, /Mis evaluaciones\s*Cargando/);
    await click("Nueva evaluación");
    assert.deepEqual(server.writes(), [], "una evaluación nueva no se crea hasta que hay cambios");
    await click("Mis evaluaciones");
    assert.doesNotMatch(host.textContent, /Abierta ahora/, "la evaluación anterior ya no es la actual");
  });
});

test("si el catálogo de la API falla se usa la copia local y el progreso no se guarda en la cuenta", async () => {
  await run(async ({ host, mount, setFetch }) => {
    const server = api({ evaluations: [evaluation()], catalogStatus: 503 });
    setFetch(server.handler);
    await mount();
    assert.match(host.textContent, /se usa la copia local/);
    assert.match(host.textContent, /no se guarda en tu cuenta/);
    assert.equal(server.calls.some((c) => c.url.startsWith("/api/v1/evaluations")), false);
  });
});

test("una evaluación finalizada se abre en solo lectura", async () => {
  await run(async ({ host, mount, click, setFetch }) => {
    const done = evaluation({ id: "ev-9", status: "completed", completedAt: "2026-12-21T10:00:00.000Z" });
    const server = api({ evaluations: [done] });
    setFetch(server.handler);
    await mount();
    assert.doesNotMatch(host.textContent, /solo lectura|finalizada: los cambios/i, "no se retoma una finalizada");
    await click("Mis evaluaciones");
    await click("Ver resultados");
    assert.match(host.textContent, /evaluación finalizada: los cambios no se guardan/i);
    assert.deepEqual(server.writes(), []);
  });
});

test("el recorrido Esencial cuenta solo respuestas core y conserva las extended guardadas", async () => {
  await run(async ({ host, mount, click, settle, setFetch, scoring }) => {
    const core = scoring.questionsForTier("core", "salud");
    const answers = Object.fromEntries(core.slice(0, 11).map((q) => [q.id, scoring.optionsFor(q).at(-1).value]));
    const server = api({ evaluations: [evaluation({ answers: { ...answers, SAL_HAB_01: "a_menudo" } })] });
    setFetch(async (url, options = {}) => {
      if (options.method === "PATCH") { await server.handler(url, options); return Response.json({}); }
      return server.handler(url, options);
    });
    await mount();
    const label = host.querySelector('[aria-label="Comenzar cuestionario de Salud"]');
    await act(async () => { label.dispatchEvent(new window.MouseEvent("click", { bubbles: true })); });
    await settle();
    assert.match(host.textContent, /11 de 96 respondidas/);
    assert.match(host.textContent, /12\/12/, "abre la única pregunta core pendiente");

    const inputs = host.querySelectorAll(".scale__input");
    await act(async () => { inputs[inputs.length - 1].click(); });
    await act(async () => { await wait(900); });
    await settle();
    assert.match(host.textContent, /12 de 96 respondidas/);
    const [write] = server.writes();
    assert.deepEqual(Object.keys(write.body.answers), [core[11].id], "solo se guarda la respuesta nueva");

    await click("Ver resumen");
    assert.match(host.textContent, /Una acción para empezar/);
    assert.match(host.textContent, /Progreso guardado/);
  });
});
