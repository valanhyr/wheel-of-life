import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

test("Niebla exposes reusable tokens, mobile-first layouts and accessible states", () => {
  const main = readFileSync(new URL("../src/main.jsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../src/styles/niebla.css", import.meta.url), "utf8");
  assert.match(main, /import "\.\/styles\/niebla\.css"/);
  for (const token of ["--niebla-bg: #e9e7e4", "--niebla-ink: #2a2a2e", "--niebla-accent: #5a5f73", "--area-salud:", "--area-ocio:"]) {
    assert.ok(css.includes(token), token);
  }
  for (const primitive of [".ui-panel", ".ui-inset", ".ui-button"]) assert.ok(css.includes(primitive), primitive);
  assert.match(css, /@media \(min-width: 48em\)/);
  assert.match(css, /@media \(min-width: 75em\)/);
  assert.match(css, /grid-template-areas:\s*"head"\s*"wheel"\s*"stack"/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});

test("the wheel and welcome hero use eight Niebla petals while retaining area actions", async () => {
  const server = await createServer({ configFile: false, cacheDir: "node_modules/.vite-niebla-tests", optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom" });
  try {
    const { Wheel } = await server.ssrLoadModule("/src/App.jsx");
    const { WheelHero } = await server.ssrLoadModule("/src/Welcome.jsx");
    const render = (component, props) => renderToStaticMarkup(React.createElement(component, props));
    const wheel = render(Wheel, { selfEval: Array(8).fill(5), scores: Array(8).fill(null), activeIndex: null, onSelect() {}, onStartSection() {} });
    assert.equal((wheel.match(/class="wheel__petal/g) ?? []).length, 8);
    assert.equal((wheel.match(/role="button"/g) ?? []).length, 8);
    assert.equal((wheel.match(/class="wheel__petal is-pending"/g) ?? []).length, 8);
    assert.equal((render(WheelHero).match(/class="welcome__sector"/g) ?? []).length, 8);
  } finally {
    await server.close();
  }
});
