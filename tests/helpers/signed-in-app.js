import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React, { act } from "react";
import { createServer } from "vite";
import { Window } from "happy-dom";
import { CONSENT_VERSION } from "../../src/data/consent-client.js";

export const catalog = JSON.parse(readFileSync(new URL("../fixtures/catalog-api.json", import.meta.url), "utf8"));
export const user = { id: "u1", email: "ana@example.com" };
export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function run(check) {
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
  const server = await createServer({ configFile: false, cacheDir: `node_modules/.vite-app-progress-tests-${process.pid}`, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom" });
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

export function api({ evaluations = [], catalogStatus = 200, consent = CONSENT_VERSION } = {}) {
  const calls = [];
  const state = { user, consent, consentStatus: 200 };
  const handler = async (url, options = {}) => {
    const method = options.method ?? "GET";
    calls.push({ method, url, body: options.body ? JSON.parse(options.body) : undefined });
    if (url === "/api/v1/me") return Response.json({ user: state.user });
    if (url === "/api/v1/catalog") return catalogStatus === 200 ? Response.json(catalog) : new Response(null, { status: catalogStatus });
    if (url === "/api/v1/consent") {
      if (state.consentStatus !== 200) return new Response(null, { status: state.consentStatus });
      if (method === "DELETE") { state.consent = null; evaluations.length = 0; return new Response(null, { status: 204 }); }
      if (method === "PUT") state.consent = calls.at(-1).body.version;
      return Response.json({ consent: state.consent && { version: state.consent, grantedAt: "2027-01-01T10:00:00.000Z" }, savedEvaluations: evaluations.length });
    }
    if (url === "/api/v1/evaluations" && method === "GET") return Response.json({ evaluations: evaluations.map(({ answers, perceptions, ...summary }) => ({ ...summary, answered: Object.keys(answers ?? {}).length })) });
    const match = /^\/api\/v1\/evaluations\/([\w-]+)$/.exec(url);
    const found = match && evaluations.find((e) => e.id === match[1]);
    if (found && method === "GET") return Response.json({ ...found, answered: Object.keys(found.answers ?? {}).length });
    if (url === "/api/v1/evaluations" && method === "POST") {
      const created = evaluation({ id: `new-${evaluations.length}`, perceptions: {}, answers: {} });
      evaluations.unshift(created);
      return Response.json(created, { status: 201 });
    }
    if (found && method === "PATCH") {
      Object.assign(found.perceptions, calls.at(-1).body.perceptions);
      Object.assign(found.answers, calls.at(-1).body.answers);
      return Response.json(found);
    }
    return new Response(null, { status: 404 });
  };
  return { handler, calls, state, evaluations, writes: () => calls.filter((c) => c.method !== "GET") };
}

export const evaluation = (extra = {}) => ({
  id: "ev-1", catalogVersion: catalog.version.id, status: "in_progress", createdAt: "2026-12-28T10:00:00.000Z", updatedAt: "2026-12-28T10:05:00.000Z", completedAt: null,
  perceptions: { salud: 8 }, answers: { SAL_HAB_01: "a_menudo" }, ...extra,
});
