import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React, { act } from "react";
import { createServer } from "vite";
import { Window } from "happy-dom";
import { CONSENT_VERSION } from "../src/data/consent-client.js";
import { clearTrial, loadTrial, saveTrial, TRIAL_KEY } from "../src/data/finance-trial.js";
import { optionsFor, questionsForTier } from "../src/data/scoring.js";

const catalog = JSON.parse(readFileSync(new URL("./fixtures/catalog-api.json", import.meta.url), "utf8"));
const user = { id: "u1", email: "ana@example.com" };
const core = questionsForTier("core", "finanzas");
const complete = Object.fromEntries(core.map((q) => [q.id, optionsFor(q).at(-1).value]));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const memory = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) };
};

test("la prueba se guarda, se recupera y se borra en el dispositivo", () => {
  const storage = memory();
  assert.equal(loadTrial(storage), null);
  assert.equal(saveTrial({ answers: complete, perception: 7 }, storage), true);
  assert.deepEqual(loadTrial(storage), { answers: complete, perception: 7 });
  clearTrial(storage);
  assert.equal(loadTrial(storage), null);
});

test("al recuperar la prueba se descarta lo que no es una respuesta válida de Finanzas", () => {
  const storage = memory();
  const [first] = core;
  storage.setItem(TRIAL_KEY, JSON.stringify({ perception: 99, answers: { [first.id]: complete[first.id], [core[1].id]: "inventada", SAL_HAB_02: "siempre", FIN_CTX_01: "no" } }));
  assert.deepEqual(loadTrial(storage), { answers: { [first.id]: complete[first.id] }, perception: 5 });
  for (const broken of ["{", "null", "[]", '{"answers":null}']) { storage.setItem(TRIAL_KEY, broken); assert.equal(loadTrial(storage), null, broken); }
});

test("sin almacenamiento disponible la prueba no falla", () => {
  const blocked = { getItem() { throw new Error("bloqueado"); }, setItem() { throw new Error("bloqueado"); }, removeItem() { throw new Error("bloqueado"); } };
  assert.equal(loadTrial(blocked), null);
  assert.equal(saveTrial({ answers: {}, perception: 5 }, blocked), false);
  assert.doesNotThrow(() => clearTrial(blocked));
});

async function run({ signedIn = false, evaluations = [], listFails = false, consent = CONSENT_VERSION, stored, search = "" }, check) {
  const window = new Window({ url: `http://127.0.0.1:5173/${search}` });
  if (stored) window.localStorage.setItem(TRIAL_KEY, JSON.stringify(stored));
  window.confirm = () => true;
  const calls = [];
  const fetch = async (url, options = {}) => {
    const method = options.method ?? "GET";
    calls.push({ method, url, body: options.body ? JSON.parse(options.body) : undefined });
    if (url === "/api/v1/me") return signedIn ? Response.json({ user }) : new Response(null, { status: 401 });
    if (url === "/api/v1/catalog") return Response.json(catalog);
    if (url === "/api/v1/consent") {
      if (method === "PUT") consent = calls.at(-1).body.version;
      return Response.json({ consent: consent && { version: consent }, savedEvaluations: evaluations.length });
    }
    if (url === "/api/v1/evaluations" && method === "GET") return listFails ? new Response(null, { status: 503 }) : Response.json({ evaluations });
    if (url === "/api/v1/evaluations") return Response.json({ id: "new" });
    const found = evaluations.find((e) => url.endsWith(`/${e.id}`));
    if (method === "PATCH") return Response.json({});
    return found ? Response.json(found) : new Response(null, { status: 404 });
  };
  const previous = new Map();
  for (const [key, value] of Object.entries({ window, document: window.document, navigator: window.navigator, HTMLElement: window.HTMLElement, Event: window.Event, MouseEvent: window.MouseEvent, IS_REACT_ACT_ENVIRONMENT: true, fetch })) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  const server = await createServer({ configFile: false, cacheDir: "node_modules/.vite-finance-trial-tests", optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: "custom" });
  const { createRoot } = await import("react-dom/client");
  const host = window.document.createElement("div");
  window.document.body.appendChild(host);
  const root = createRoot(host);
  try {
    const { default: App } = await server.ssrLoadModule("/src/App.jsx");
    const settle = async (ms = 15) => { for (let i = 0; i < 5; i += 1) await act(async () => { await wait(ms); }); };
    const click = async (text) => {
      const button = [...host.querySelectorAll("button")].find((b) => b.textContent.trim() === text);
      assert.ok(button, `no hay botón "${text}"`);
      await act(async () => { button.dispatchEvent(new window.MouseEvent("click", { bubbles: true })); });
      await settle();
    };
    await act(async () => { root.render(React.createElement(App)); });
    await settle();
    await check({ window, host, click, settle, calls, stored: () => JSON.parse(window.localStorage.getItem(TRIAL_KEY)) });
  } finally {
    await act(async () => { root.unmount(); });
    await server.close();
    for (const [key, descriptor] of previous) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; }
    await window.happyDOM.abort();
  }
}

test("sin cuenta se completa Finanzas, se ven recursos y se invita a registrarse, sin enviar respuestas", async () => {
  await run({}, async ({ host, click, calls, stored }) => {
    await click("Probar Finanzas sin registrarme");
    assert.match(host.textContent, /solo en este dispositivo/);
    assert.doesNotMatch(host.textContent, /Regístrate para continuar/);
    await click("Comenzar");
    await click("Continuar a las preguntas");
    for (let i = 0; i < 12; i += 1) {
      const inputs = host.querySelectorAll(".scale__input");
      await act(async () => { inputs[inputs.length - 1].click(); });
      await click(i === 11 ? "Ver resumen" : "Siguiente");
    }
    assert.deepEqual(stored().answers, complete);
    for (const text of ["Resultado de Finanzas", "Tus dimensiones", "Una acción para empezar", "Rutas para avanzar", "Herramientas", "Libros recomendados"]) assert.ok(host.textContent.includes(text), text);
    assert.ok(host.querySelector('.resource-route a[href^="https://"]'), "el resumen ofrece enlaces");
    const invite = host.querySelector(".trial-invite");
    assert.match(invite.textContent, /Regístrate para continuar/);
    for (const area of ["Salud", "Emocional", "Relaciones", "Familia", "Trabajo", "Crecimiento", "Ocio"]) assert.ok(invite.textContent.includes(area), area);
    assert.ok(invite.querySelector('a[href="/api/v1/auth/google"]'));
    assert.deepEqual([...new Set(calls.map((c) => c.url).filter((url) => url.startsWith("/api")))], ["/api/v1/me"], "no sale ninguna respuesta del dispositivo");
  });
});

test("una prueba a medias continúa donde se dejó y se puede borrar", async () => {
  const answers = Object.fromEntries(Object.entries(complete).slice(0, 4));
  await run({ stored: { answers, perception: 6 } }, async ({ window, host, click }) => {
    await click("Continuar mi prueba de Finanzas");
    assert.match(host.textContent, /5\/12/);
    await click("Borrar mis respuestas");
    assert.equal(window.localStorage.getItem(TRIAL_KEY), null);
    assert.match(host.textContent, /12 preguntas/);
  });
});

test("una cuenta sin acceso puede seguir con la prueba", async () => {
  await run({ search: "?login=denied" }, async ({ host }) => {
    const alert = host.querySelector('[role="alert"]');
    assert.match(alert.textContent, /no tiene acceso/);
    assert.match(alert.textContent, /puedes probar Finanzas/);
    assert.match(host.textContent, /Probar Finanzas sin registrarme/);
  });
});

test("al iniciar sesión la prueba solo pasa a la cuenta si la persona lo pide", async () => {
  await run({ signedIn: true, stored: { answers: complete, perception: 7 } }, async ({ window, host, click, settle, calls }) => {
    assert.match(host.textContent, /respuestas de Finanzas guardadas en este dispositivo/);
    assert.equal(calls.some((c) => c.method !== "GET"), false);
    await click("Añadir a mi cuenta");
    assert.ok(window.localStorage.getItem(TRIAL_KEY), "se conserva hasta que la cuenta lo guarda");
    await settle(250);
    const write = calls.find((c) => c.method === "PATCH");
    assert.deepEqual(write.body, { perceptions: { finanzas: 7 }, answers: complete });
    assert.equal(window.localStorage.getItem(TRIAL_KEY), null);
    assert.doesNotMatch(host.textContent, /guardadas en este dispositivo/);
  });
});

test("la prueba no se ofrece ni se sube hasta que la persona acepta guardar sus respuestas", async () => {
  await run({ signedIn: true, consent: null, stored: { answers: complete, perception: 7 } }, async ({ window, host, click, settle, calls }) => {
    assert.match(host.textContent, /¿Guardamos tus respuestas en tu cuenta\?/);
    assert.doesNotMatch(host.textContent, /respuestas de Finanzas guardadas en este dispositivo/);
    await click("Continuar sin guardar");
    assert.doesNotMatch(host.textContent, /respuestas de Finanzas guardadas en este dispositivo/);
    assert.equal(calls.some((c) => c.method !== "GET" || c.url.startsWith("/api/v1/evaluations")), false);
    assert.ok(window.localStorage.getItem(TRIAL_KEY), "sigue solo en el dispositivo");

    await click("Guardar en mi cuenta");
    await act(async () => { host.querySelector('.consent input[type="checkbox"]').click(); });
    await click("Acepto que se guarden mis respuestas");
    assert.equal(calls.some((c) => c.method === "PATCH"), false, "aceptar no sube la prueba por sí solo");
    await click("Añadir a mi cuenta");
    await settle(250);
    assert.deepEqual(calls.find((c) => c.method === "PATCH").body, { perceptions: { finanzas: 7 }, answers: complete });
    assert.equal(window.localStorage.getItem(TRIAL_KEY), null);
  });
});

test("descartar la prueba la borra sin tocar la cuenta, y no se ofrece si la cuenta ya tiene Finanzas", async () => {
  await run({ signedIn: true, stored: { answers: complete, perception: 7 } }, async ({ window, click, calls }) => {
    await click("Descartar");
    assert.equal(window.localStorage.getItem(TRIAL_KEY), null);
    assert.equal(calls.some((c) => c.method !== "GET"), false);
  });
  const evaluation = { id: "ev", status: "in_progress", catalogVersion: catalog.version.id, createdAt: "2026-12-28T10:00:00.000Z", updatedAt: "2026-12-28T10:00:00.000Z", completedAt: null, answered: 1, perceptions: {}, answers: { [core[0].id]: complete[core[0].id] } };
  await run({ signedIn: true, evaluations: [evaluation], stored: { answers: complete, perception: 7 } }, async ({ host }) => {
    assert.doesNotMatch(host.textContent, /guardadas en este dispositivo/);
  });
});

test("si el historial no carga no se ofrece añadir la prueba, porque la cuenta podría tener ya Finanzas", async () => {
  await run({ signedIn: true, listFails: true, stored: { answers: complete, perception: 7 } }, async ({ window, host }) => {
    assert.match(host.textContent, /No se pudo guardar tu progreso/);
    assert.doesNotMatch(host.textContent, /guardadas en este dispositivo/);
    assert.ok(window.localStorage.getItem(TRIAL_KEY), "la prueba se conserva");
  });
});
