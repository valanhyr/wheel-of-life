import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React, { act } from "react";
import { createServer } from "vite";
import { Window } from "happy-dom";
import { loadCatalog } from "../src/data/catalog-client.js";

const api = JSON.parse(readFileSync(new URL("./fixtures/catalog-api.json", import.meta.url), "utf8"));
const renamed = () => { const copy = structuredClone(api); copy.areas[0].name = "Salud desde la API"; return copy; };

test("loadCatalog devuelve el catálogo adaptado, distingue la falta de sesión y falla con claridad", async () => {
  const calls = [];
  const catalog = await loadCatalog(async (url, options) => { calls.push([url, options.credentials]); return Response.json(api); });
  assert.deepEqual(calls, [["/api/v1/catalog", "same-origin"]]);
  assert.equal(catalog.document.areas.length, 8);
  assert.equal(catalog.document.questions.length, 216);

  assert.equal(await loadCatalog(async () => new Response(null, { status: 401 })), null);
  await assert.rejects(loadCatalog(async () => new Response(null, { status: 503 })), /cat[aá]logo/i);
  await assert.rejects(loadCatalog(async () => Response.json({ areas: [] })), /cat[aá]logo/i);
  await assert.rejects(loadCatalog(async () => new Response("no json", { status: 200 })));
  await assert.rejects(loadCatalog(async () => { throw new Error("offline"); }));
});

test("App carga el catálogo tras iniciar sesión y ya no fija el número de áreas al importar", () => {
  const source = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.match(source, /useCatalog\(/);
  assert.match(source, /Cargando cuestionario/);
  assert.doesNotMatch(source, /const TOTAL = areas\.length/);
  assert.doesNotMatch(source, /\bTOTAL\b/);
});

async function withDom(check) {
  const window = new Window({ url: "http://127.0.0.1:5173/" });
  const previous = new Map();
  const define = (key, value) => {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  for (const [key, value] of Object.entries({ window, document: window.document, navigator: window.navigator, HTMLElement: window.HTMLElement, Event: window.Event, IS_REACT_ACT_ENVIRONMENT: true })) define(key, value);
  const server = await createServer({ configFile: false, cacheDir: "node_modules/.vite-catalog-loading-tests", optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom" });
  const { createRoot } = await import("react-dom/client");
  const host = window.document.createElement("div");
  window.document.body.appendChild(host);
  const root = createRoot(host);
  const realFetch = globalThis.fetch;
  try {
    await check({ server, host, root, setFetch: (fn) => { globalThis.fetch = fn; } });
  } finally {
    await act(async () => { root.unmount(); });
    await server.close();
    globalThis.fetch = realFetch;
    for (const [key, descriptor] of previous) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; }
    await window.happyDOM.close();
  }
}

const flush = async () => { for (let i = 0; i < 5; i += 1) await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); }); };

test("useCatalog carga el catálogo de la API, lo activa y avisa del estado", async () => {
  await withDom(async ({ server, host, root, setFetch }) => {
    const { useCatalog } = await server.ssrLoadModule("/src/data/use-catalog.js");
    const scoring = await server.ssrLoadModule("/src/data/scoring.js");
    const { bundledCatalog } = await server.ssrLoadModule("/src/data/catalog-bundle.js");
    const calls = [];
    let release;
    let respond = () => new Promise((resolve) => { release = () => resolve(Response.json(renamed())); });
    setFetch(async (url) => { calls.push(url); return respond(); });
    function Probe({ enabled }) {
      const catalog = useCatalog(enabled);
      return React.createElement("p", { id: "probe" }, `${catalog.status}|${catalog.version}|${scoring.areas[0].name}`);
    }
    const text = () => host.querySelector("#probe").textContent;
    try {
      await act(async () => { root.render(React.createElement(Probe, { enabled: false })); });
      await flush();
      assert.equal(text(), "idle|0|Salud");
      assert.deepEqual(calls, [], "sin sesión no se pide el catálogo");

      await act(async () => { root.render(React.createElement(Probe, { enabled: true })); });
      assert.match(text(), /^loading\|0\|Salud$/);
      await act(async () => { release(); });
      await flush();
      assert.equal(text(), "ready|1|Salud desde la API");
      assert.deepEqual(calls, ["/api/v1/catalog"]);

      // Cerrar sesión y volver a entrar: se recarga y, si falla, se vuelve a la copia empaquetada
      scoring.setCatalog(bundledCatalog);
      respond = async () => new Response(null, { status: 503 });
      await act(async () => { root.render(React.createElement(Probe, { enabled: false })); });
      await act(async () => { root.render(React.createElement(Probe, { enabled: true })); });
      await flush();
      assert.equal(text(), "fallback|1|Salud");
      assert.equal(calls.length, 2);
    } finally {
      scoring.setCatalog(bundledCatalog);
    }
  });
});
