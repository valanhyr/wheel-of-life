import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { Window } from "happy-dom";

const session = { status: "authenticated", user: { id: "1", email: "ana@example.com" } };

async function withHeader(run) {
  const server = await createServer({ configFile: false, cacheDir: "node_modules/.vite-header-tests", optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: "custom" });
  try {
    const { AppHeader } = await server.ssrLoadModule("/src/AppHeader.jsx");
    await run(AppHeader);
  } finally {
    await server.close();
  }
}

test("header renders a closed hamburger toggle that controls the navigation", () => withHeader((AppHeader) => {
  const html = renderToStaticMarkup(React.createElement(AppHeader, { session }));
  assert.match(html, /<button[^>]*class="app__menu-toggle"[^>]*aria-controls="app-nav"[^>]*aria-expanded="false"|<button[^>]*aria-expanded="false"[^>]*class="app__menu-toggle"/);
  assert.match(html, /aria-label="Abrir menú"/);
  assert.match(html, /<nav[^>]*id="app-nav"/);
  assert.ok(!html.includes("is-open"));
  assert.ok(!html.includes("app__backdrop"));
}));

test("hamburger opens the drawer; Escape, backdrop and choosing an action close it", () => withHeader(async (AppHeader) => {
  const window = new Window({ url: "http://127.0.0.1:5173/" });
  const original = new Map();
  for (const [key, value] of Object.entries({ window, document: window.document, navigator: window.navigator, IS_REACT_ACT_ENVIRONMENT: true })) {
    original.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  const { createRoot } = await import("react-dom/client");
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  let resets = 0;
  try {
    await React.act(async () => { root.render(React.createElement(AppHeader, { session, onNew() { resets += 1; } })); });
    const toggle = () => document.querySelector(".app__menu-toggle");
    const nav = () => document.querySelector("#app-nav");
    const click = (element) => React.act(async () => { element.click(); });
    const key = (target, name) => React.act(async () => { target.dispatchEvent(new window.KeyboardEvent("keydown", { key: name, bubbles: true })); });

    await click(toggle());
    assert.equal(toggle().getAttribute("aria-expanded"), "true");
    assert.ok(nav().classList.contains("is-open"));
    assert.ok(document.querySelector(".app__backdrop"));

    await key(document, "Escape");
    assert.equal(toggle().getAttribute("aria-expanded"), "false");
    assert.ok(!nav().classList.contains("is-open"));
    assert.equal(document.activeElement, toggle());

    await click(toggle());
    await click(document.querySelector(".app__backdrop"));
    assert.ok(!nav().classList.contains("is-open"));

    await click(toggle());
    const reset = [...nav().querySelectorAll("button")].find((b) => b.textContent.trim() === "Nueva evaluación");
    await click(reset);
    assert.equal(resets, 1);
    assert.ok(!nav().classList.contains("is-open"));
  } finally {
    await React.act(async () => root.unmount());
    await window.happyDOM.abort();
    for (const [key, descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}));

test("stylesheet shows the hamburger and a side drawer only on mobile", () => {
  const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  assert.match(css, /\n\.app__menu-toggle \{[^}]*display:\s*none/);
  const block = css.match(/@media \(max-width: 39\.99em\) \{([\s\S]*?)\n\}/)?.[1] ?? "";
  assert.match(block, /\.app__menu-toggle[^}]*display:\s*(inline-flex|inline-grid|grid|flex)/);
  assert.match(block, /\.app__header-actions[^}]*position:\s*fixed/);
  assert.match(block, /\.app__header-actions\.is-open[^}]*transform:\s*none/);
  assert.match(block, /\.app__backdrop/);
});

test("header brand shows the logo mark to the left of the title", () => withHeader((AppHeader) => {
  const html = renderToStaticMarkup(React.createElement(AppHeader, { session }));
  assert.match(html, /<img[^>]*class="app__logo"[^>]*src="\/assets\/logo-mark\.svg"[^>]*alt=""[^>]*\/>.*<h1/s);
  const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  assert.match(css, /\n\.app__brand \{[^}]*display:\s*flex/);
  assert.match(css, /\n\.app__logo \{[^}]*width:/);
}));
