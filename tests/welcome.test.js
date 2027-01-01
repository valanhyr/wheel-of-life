import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

async function withServer(check) {
  const server = await createServer({ configFile: false, cacheDir: "node_modules/.vite-welcome-tests", optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: "custom" });
  try {
    await check(server);
  } finally {
    await server.close();
  }
}

test("welcome shows title, subtitle, description and a decorative wheel hero", async () => {
  await withServer(async (server) => {
    const { Welcome } = await server.ssrLoadModule("/src/Welcome.jsx");
    const html = renderToStaticMarkup(React.createElement(Welcome, {}));
    assert.match(html, /<h2[^>]*class="welcome__title"[^>]*>[^<]+<\/h2>/);
    assert.match(html, /class="welcome__subtitle"/);
    assert.match(html, /class="welcome__description"/);
    assert.match(html, /<svg[^>]*class="welcome__hero"/);
    assert.equal((html.match(/class="welcome__sector"/g) ?? []).length > 0, true);
    assert.doesNotMatch(html, /role="button"/);
    assert.doesNotMatch(html, /<button/);
    assert.doesNotMatch(html, /role="alert"/);
  });
});

test("welcome explains that access was denied only when requested", async () => {
  await withServer(async (server) => {
    const { Welcome } = await server.ssrLoadModule("/src/Welcome.jsx");
    const html = renderToStaticMarkup(React.createElement(Welcome, { denied: true }));
    assert.match(html, /role="alert"[^>]*>[^<]*no tiene acceso/i);
  });
});

const user = { id: "user-1", email: "ana@example.com" };

async function renderApp(server, initialSession) {
  const { default: App } = await server.ssrLoadModule("/src/App.jsx");
  return renderToStaticMarkup(React.createElement(App, { initialSession }));
}

test("anonymous visitors see the welcome page and none of the wheel", async () => {
  await withServer(async (server) => {
    const html = await renderApp(server, { status: "anonymous" });
    assert.match(html, /class="welcome__title"/);
    assert.match(html, /href="\/api\/v1\/auth\/google"/);
    assert.doesNotMatch(html, /Ranking sugerido/);
    assert.doesNotMatch(html, /class="layout/);
    assert.doesNotMatch(html, /Exportar progreso|Importar progreso|Reiniciar|Nueva evaluación|Mis evaluaciones|Editar preguntas/);
    assert.doesNotMatch(html, /no est\u00e1 cifrado/);
  });
});

test("neither the welcome nor the wheel appear while the session is unknown", async () => {
  await withServer(async (server) => {
    for (const session of [{ status: "checking" }, { status: "error" }]) {
      const html = await renderApp(server, session);
      assert.doesNotMatch(html, /class="welcome__title"/);
      assert.doesNotMatch(html, /Ranking sugerido/);
      assert.doesNotMatch(html, /Exportar progreso/);
    }
  });
});

test("authenticated users see the wheel and the data actions", async () => {
  await withServer(async (server) => {
    const html = await renderApp(server, { status: "authenticated", user });
    assert.match(html, /Ranking sugerido/);
    assert.match(html, /Exportar progreso/);
    assert.match(html, /Importar progreso/);
    assert.match(html, /no est\u00e1 cifrado/);
    assert.doesNotMatch(html, /class="welcome__title"/);
  });
});

test("a denied login shows the notice and removes the parameter from the URL", async () => {
  const { Window } = await import("happy-dom");
  const window = new Window({ url: "http://127.0.0.1:5173/?login=denied" });
  const globals = { window, document: window.document, navigator: window.navigator, IS_REACT_ACT_ENVIRONMENT: true,
    fetch: async () => new Response(null, { status: 401 }) };
  const original = new Map();
  for (const [key, value] of Object.entries(globals)) {
    original.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  let root;
  try {
    await withServer(async (server) => {
      const { default: App } = await server.ssrLoadModule("/src/App.jsx");
      const { createRoot } = await import("react-dom/client");
      const container = document.createElement("div");
      document.body.append(container);
      root = createRoot(container);
      await React.act(async () => { root.render(React.createElement(App)); });
      assert.match(document.querySelector('[role="alert"]')?.textContent ?? "", /no tiene acceso/i);
      assert.equal(window.location.search, "");
    });
  } finally {
    if (root) await React.act(async () => root.unmount());
    await window.happyDOM.abort();
    for (const [key, descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});
