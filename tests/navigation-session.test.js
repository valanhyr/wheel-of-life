import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React, { act } from "react";
import { createServer } from "vite";
import { Window } from "happy-dom";
import { CONSENT_VERSION } from "../src/data/consent-client.js";

const catalog = JSON.parse(readFileSync(new URL("./fixtures/catalog-api.json", import.meta.url), "utf8"));
const user = { id: "u1", email: "ana@example.com" };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Monta la aplicación completa. Sin `routes`, hay sesión y el catálogo falla: se usa la copia local y no se guarda. */
async function withApp(check, { path = "/", routes = {} } = {}) {
  const window = new Window({ url: `http://127.0.0.1:5173${path}` });
  const handlers = { "/api/v1/me": () => Response.json({ user }), "/api/v1/consent": () => Response.json({ consent: { version: CONSENT_VERSION }, savedEvaluations: 0 }), ...routes };
  const fetchImpl = async (url, options = {}) => {
    const handler = handlers[`${options.method ?? "GET"} ${url}`] ?? handlers[url];
    return handler ? handler(options) : new Response(null, { status: 503 });
  };
  const original = new Map();
  for (const [key, value] of Object.entries({
    window, document: window.document, navigator: window.navigator, IS_REACT_ACT_ENVIRONMENT: true, fetch: fetchImpl,
  })) {
    original.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  const server = await createServer({ configFile: false, cacheDir: "node_modules/.vite-navigation-tests", optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: "custom" });
  let root;
  try {
    const { default: App } = await server.ssrLoadModule("/src/App.jsx");
    const { createRoot } = await import("react-dom/client");
    const host = window.document.createElement("div");
    window.document.body.append(host);
    root = createRoot(host);
    const settle = (ms = 15) => act(async () => { await wait(ms); });
    await act(async () => { root.render(React.createElement(App)); });
    for (let i = 0; i < 4; i += 1) await settle();

    const $ = (selector) => host.querySelector(selector);
    const click = async (target) => {
      const element = typeof target === "string"
        ? [...host.querySelectorAll("button")].find((b) => b.textContent.trim() === target)
        : target;
      assert.ok(element, `no se encuentra ${typeof target === "string" ? `el botón «${target}»` : "el elemento"}`);
      await act(async () => {
        if (typeof element.click === "function") element.click();
        else element.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
      });
    };
    const petal = (index) => click(host.querySelectorAll(".wheel__petal")[index]);
    const answer = async (count) => {
      for (let i = 0; i < count; i += 1) {
        await click($('.question input[type="radio"]'));
        await click($(".question__nav .btn:last-child"));
      }
    };
    const perceive = async (value) => {
      const range = $('.section-selfeval input[type="range"]');
      await act(async () => {
        Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(range, String(value));
        range.dispatchEvent(new window.Event("input", { bubbles: true }));
      });
      assert.match($(".section-selfeval__value").textContent, new RegExp(`^${value}/10`));
    };
    const startHealth = async ({ perception } = {}) => {
      await click($('[aria-label="Comenzar cuestionario de Salud"]'));
      await click("Comenzar");
      if (perception !== undefined) await perceive(perception);
      await click("Continuar a las preguntas");
    };
    const returnToTab = async () => {
      await act(async () => { window.document.dispatchEvent(new window.Event("visibilitychange")); });
      await settle();
    };
    await check({ window, host, $, click, petal, answer, startHealth, returnToTab, settle, handlers });
  } finally {
    if (root) await act(async () => root.unmount());
    await server.close();
    await window.happyDOM.abort();
    for (const [key, descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}

const count = ($) => $(".question__count")?.textContent;

test("un pétalo abre la introducción, la primera pregunta sin responder o el resultado de su área", async () => {
  await withApp(async ({ $, petal, answer, startHealth, click }) => {
    await startHealth();
    await answer(5);
    assert.equal(count($), "6/12");

    await petal(1);
    assert.match($(".section-intro__title")?.textContent ?? "", /emocional/i);
    assert.equal($(".question"), null);

    await petal(0);
    assert.equal(count($), "6/12");
    await click("Anterior");
    await petal(0);
    assert.equal(count($), "6/12", "vuelve a la primera sin responder");

    await answer(7);
    await petal(1);
    await petal(0);
    assert.match($(".section-summary__title")?.textContent ?? "", /Resultado de Salud/);
  });
});

test("nueva evaluación sin guardado pide confirmación y restablece respuestas y percepciones", async () => {
  await withApp(async ({ window, $, click, petal, answer, startHealth }) => {
    const prompts = [];
    let accept = false;
    window.confirm = (message) => { prompts.push(message); return accept; };

    await click("Nueva evaluación");
    assert.deepEqual(prompts, [], "sin progreso no se pregunta");

    await startHealth({ perception: 8 });
    await answer(2);
    await click("Nueva evaluación");
    assert.equal(prompts.length, 1);
    assert.match(prompts[0], /respuestas/);
    assert.match(prompts[0], /percepciones/);
    assert.match(prompts[0], /export/i);
    assert.equal(count($), "3/12", "al cancelar no cambia nada");

    accept = true;
    await click("Nueva evaluación");
    assert.equal($(".question"), null);
    await petal(0);
    assert.ok($(".section-intro"), "las respuestas se han borrado");
    await click("Comenzar");
    assert.match($(".section-selfeval__value").textContent, /^5\/10/, "la percepción vuelve a 5");
  });
});

test("nueva evaluación pide confirmación solo si el guardado en la cuenta falla", async () => {
  let failing = true;
  const routes = {
    "/api/v1/catalog": () => Response.json(catalog),
    "GET /api/v1/evaluations": () => Response.json({ evaluations: [] }),
    "POST /api/v1/evaluations": () => failing ? new Response(null, { status: 503 }) : Response.json({ id: "ev-1", status: "in_progress", catalogVersion: catalog.version.id }, { status: 201 }),
    "PATCH /api/v1/evaluations/ev-1": () => Response.json({ id: "ev-1", status: "in_progress", catalogVersion: catalog.version.id }),
  };
  await withApp(async ({ window, $, click, answer, startHealth, settle }) => {
    const prompts = [];
    window.confirm = (message) => { prompts.push(message); return false; };
    await startHealth();
    await answer(2);

    await click("Nueva evaluación");
    await settle();
    assert.equal(prompts.length, 1);
    assert.equal(count($), "3/12", "al cancelar se conservan las respuestas");

    failing = false;
    await click("Nueva evaluación");
    await settle();
    assert.equal(prompts.length, 1, "si se guarda, no se pregunta");
    assert.equal($(".question"), null);
  }, { routes });
});

test("abrir otra evaluación tras un guardado fallido pide confirmación y al cancelar sigue en el historial", async () => {
  const summary = { id: "ev-0", status: "completed", catalogVersion: catalog.version.id, createdAt: "2026-12-20T09:00:00.000Z", updatedAt: "2026-12-20T10:00:00.000Z", completedAt: "2026-12-20T10:00:00.000Z", answered: 0 };
  const routes = {
    "/api/v1/catalog": () => Response.json(catalog),
    "GET /api/v1/evaluations": () => Response.json({ evaluations: [summary] }),
    "GET /api/v1/evaluations/ev-0": () => Response.json({ ...summary, answers: {}, perceptions: {} }),
  };
  await withApp(async ({ window, host, $, click, answer, startHealth, settle }) => {
    const prompts = [];
    let accept = false;
    window.confirm = (message) => { prompts.push(message); return accept; };
    await startHealth();
    await answer(2);
    await click("Mis evaluaciones");
    await settle();
    await click("Ver resultados");
    await settle();
    assert.equal(prompts.length, 1);
    await click("Volver");
    assert.equal(count($), "3/12", "las respuestas siguen ahí");

    accept = true;
    await click("Mis evaluaciones");
    await settle();
    await click("Ver resultados");
    await settle();
    assert.match(host.textContent, /evaluación finalizada: los cambios no se guardan/i);
  }, { routes });
});

for (const [name, failure] of [["un 503", () => new Response(null, { status: 503 })], ["un fallo de red", () => { throw new TypeError("offline"); }]]) {
  test(`${name} al revalidar la sesión conserva la pantalla y ofrece reintentar`, async () => {
    await withApp(async ({ host, $, click, answer, startHealth, returnToTab, settle, handlers }) => {
      const ok = handlers["/api/v1/me"];
      await startHealth();
      await answer(5);

      handlers["/api/v1/me"] = failure;
      await returnToTab();
      assert.equal(count($), "6/12");
      assert.ok($(".account__toggle"), "se mantiene la cuenta");
      const notice = $(".app__session-notice");
      assert.match(notice?.textContent ?? "", /Reintentar/);
      assert.equal(notice.closest("#app-nav"), null, "el aviso no queda oculto en el menú móvil");

      let respond;
      handlers["/api/v1/me"] = () => new Promise((resolve) => { respond = resolve; });
      await click("Reintentar");
      assert.equal(count($), "6/12", "la pantalla sigue visible mientras se consulta");
      await act(async () => { respond(ok()); });
      await settle();
      assert.doesNotMatch(host.textContent, /Reintentar/);
      assert.equal(count($), "6/12");

      handlers["/api/v1/me"] = failure;
      await returnToTab();
      handlers["/api/v1/me"] = () => new Response(null, { status: 401 });
      await returnToTab();
      assert.ok($(".welcome__title"), "un 401 lleva a la bienvenida");
      assert.equal($(".app__session-notice"), null);
    });
  });
}

test("el formulario de contacto muestra un error genérico y conserva lo escrito", async () => {
  const values = { name: "Ana", email: "ana@example.com", subject: "Consulta", message: "Hola, necesito información." };
  const failures = [() => new Response("detalle interno", { status: 500 }), () => { throw new TypeError("Failed to fetch"); }];
  let attempt = 0;
  await withApp(async ({ window, host, $, click, settle }) => {
    for (const [name, value] of Object.entries(values)) {
      const field = $(`#${name}`);
      const proto = name === "message" ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      await act(async () => {
        Object.getOwnPropertyDescriptor(proto, "value").set.call(field, value);
        field.dispatchEvent(new window.Event("input", { bubbles: true }));
      });
    }
    await click($("#acceptPrivacy"));
    for (let i = 0; i < failures.length; i += 1) {
      await click("Enviar mensaje");
      await settle();
      assert.equal(attempt, i + 1);
      assert.match($('[role="alert"]')?.textContent ?? "", /No se ha podido enviar el mensaje/);
      assert.doesNotMatch(host.textContent, /500|detalle interno|Failed to fetch/);
      for (const [name, value] of Object.entries(values)) assert.equal($(`#${name}`).value, value);
    }
  }, { path: "/contacto", routes: { "POST /api/v1/contacto": () => failures[attempt++]() } });
});
