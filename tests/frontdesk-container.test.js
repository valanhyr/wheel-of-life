import test from "node:test";
import assert from "node:assert/strict";
import React, { act } from "react";
import { createServer } from "vite";
import { Window } from "happy-dom";

const col = (name, kind, extra = {}) => ({ name, kind, ...extra });
const areas = { path: "areas", keys: [col("id", "string")], columns: [col("name", "string"), col("position", "int"), col("active", "bool", { optional: true })] };
const rowsByVersion = {
  1: [{ id: "salud", name: "Salud", position: 1, active: true }, { id: "ocio", name: "Ocio", position: 0, active: true }],
};
rowsByVersion[2] = rowsByVersion[1];

function setup() {
  const calls = [];
  const fetchStub = async (url, options = {}) => {
    const method = options.method ?? "GET";
    calls.push({ url, method, body: options.body });
    if (url === "/api/v1/admin/catalog/draft") return Response.json({ version: { id: 2, status: "draft", note: null }, resources: [areas] });
    if (url === "/api/v1/admin/catalog/versions") return Response.json([{ id: 2, status: "draft", note: null }, { id: 1, status: "published", note: null }]);
    const version = /versions\/(\d+)\/([\w-]+)$/.exec(url);
    if (version) return Response.json(rowsByVersion[version[1]] ?? []);
    if (url === "/api/v1/admin/catalog/draft/areas" && method === "GET") return Response.json(rowsByVersion[2]);
    if (url === "/api/v1/admin/catalog/draft/areas" && method === "PATCH") return Response.json([]);
    return new Response(null, { status: 404 });
  };
  return { calls, fetchStub };
}

async function flush() {
  for (let i = 0; i < 6; i += 1) await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
}

test("el contenedor separa visualizar y editar, ordena y recuerda las columnas elegidas", async () => {
  const window = new Window({ url: "http://127.0.0.1:5173/frontdesk" });
  const previous = new Map();
  const define = (key, value) => {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  for (const [key, value] of Object.entries({
    window, document: window.document, navigator: window.navigator, HTMLElement: window.HTMLElement, Event: window.Event,
    MouseEvent: window.MouseEvent, HTMLInputElement: window.HTMLInputElement, HTMLSelectElement: window.HTMLSelectElement,
    IS_REACT_ACT_ENVIRONMENT: true,
  })) define(key, value);  const { calls, fetchStub } = setup();
  const realFetch = globalThis.fetch;
  globalThis.fetch = fetchStub;
  window.confirm = () => true;

  const server = await createServer({ configFile: false, cacheDir: "node_modules/.vite-frontdesk-container-tests", optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom" });
  // react-dom decide si hay DOM al cargarse, así que se importa después de definir los globales.
  const { createRoot } = await import("react-dom/client");
  const host = window.document.createElement("div");
  window.document.body.appendChild(host);
  const root = createRoot(host);
  try {
    const { default: Frontdesk } = await server.ssrLoadModule("/src/components/Frontdesk.jsx");
    await act(async () => { root.render(React.createElement(Frontdesk)); });
    await flush();

    const button = (text) => [...host.querySelectorAll("button")].find((b) => b.textContent.trim() === text);
    const click = async (element) => { await act(async () => { element.dispatchEvent(new window.MouseEvent("click", { bubbles: true })); }); await flush(); };
    const bodyText = () => [...host.querySelectorAll("tbody tr")].map((tr) => tr.querySelector("td")?.textContent);
    const type = async (element, value) => {
      const proto = element.tagName === "SELECT" ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value").set.call(element, value);
      await act(async () => { element.dispatchEvent(new window.Event(element.tagName === "SELECT" ? "change" : "input", { bubbles: true })); });
    };

    await click(button("Áreas"));
    assert.deepEqual(bodyText(), ["salud", "ocio"]);
    assert.equal(host.querySelectorAll("tbody input, tbody select").length, 0, "visualizar no muestra controles");

    // Ordenar por position ascendente y descendente
    await click(button("position"));
    assert.deepEqual(bodyText(), ["ocio", "salud"]);
    await click(host.querySelector("th[aria-sort=ascending] button"));
    assert.deepEqual(bodyText(), ["salud", "ocio"]);
    await click(host.querySelector("th[aria-sort=descending] button"));
    assert.deepEqual(bodyText(), ["salud", "ocio"], "sin orden vuelve al original");

    // Ocultar una columna y recordarla
    const nameToggle = host.querySelector('input[aria-label="Mostrar columna name"]');
    await click(nameToggle);
    assert.ok(![...host.querySelectorAll("thead th")].some((th) => th.textContent.trim() === "name"));
    assert.deepEqual(JSON.parse(window.localStorage.getItem("wol-frontdesk-columns")), { areas: ["name"] });
    await click(button("Restablecer columnas"));
    assert.ok([...host.querySelectorAll("thead th")].some((th) => th.textContent.trim().startsWith("name")));

    // Modo editar: aparecen controles y los cambios quedan pendientes hasta guardar
    await click(button("Editar"));
    const nameInput = host.querySelector('input[aria-label="name salud"]');
    assert.ok(nameInput, "en editar hay celdas editables");
    await type(nameInput, "Salud física");
    assert.ok(button("Guardar 1 cambio"));
    await click(button("Guardar 1 cambio"));
    const patch = calls.find((c) => c.method === "PATCH");
    assert.equal(patch.url, "/api/v1/admin/catalog/draft/areas");
    assert.deepEqual(JSON.parse(patch.body), { changes: [{ key: ["salud"], values: { name: "Salud física" } }] });

    // Volver a visualizar y ver la versión publicada en solo lectura
    await click(button("Visualizar"));
    assert.equal(host.querySelectorAll("tbody input").length, 0);
    await type(host.querySelector('select[aria-label="Versión"]'), "1");
    await flush();
    assert.match(host.textContent, /Solo lectura/);
    assert.ok(!button("Editar"));
    assert.ok(calls.some((c) => c.url === "/api/v1/admin/catalog/versions/1/areas"));
  } finally {
    await act(async () => { root.unmount(); });
    await server.close();
    globalThis.fetch = realFetch;
    for (const [key, descriptor] of previous) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; }
    await window.happyDOM.close();
  }
});
