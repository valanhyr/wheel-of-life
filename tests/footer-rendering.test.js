import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const content = {
  brand: { title: "Rueda de la Vida", subtitle: "Medir y actuar" },
  social: [{ id: "instagram", label: "Instagram", url: "https://instagram.com/x" }],
  links: [{ label: "Contacto", url: "/contacto" }],
  resources: { disclosure: "Enlaces de afiliado", items: [{ label: "Libro", url: "https://www.amazon.es/dp/1" }] },
  legal: [{ label: "Privacidad", url: "/privacidad" }],
  copyright: "© 2026",
};

async function withFooter(run) {
  const server = await createServer({ configFile: false, cacheDir: "node_modules/.vite-render-tests", optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom" });
  try {
    const { FooterView } = await server.ssrLoadModule("/src/Footer.jsx");
    await run((props) => renderToStaticMarkup(React.createElement(FooterView, props)));
  } finally {
    await server.close();
  }
}

test("ready footer renders brand, icon-only social links, links, resources, legal and copyright", () => withFooter((render) => {
  const html = render({ status: "ready", content });
  for (const text of ["Rueda de la Vida", "Medir y actuar", "Contacto", "Libro", "Enlaces de afiliado", "Privacidad", "© 2026"]) assert.ok(html.includes(text), text);
  assert.match(html, /<a [^>]*aria-label="Instagram"[^>]*><svg/);
  assert.ok(!html.includes(">Instagram<"));
  assert.match(html, /rel="sponsored noopener noreferrer"/);
  assert.match(html, /target="_blank"/);
}));

test("loading footer is marked busy", () => withFooter((render) => {
  assert.ok(render({ status: "loading" }).includes('aria-busy="true"'));
}));

test("error footer renders a minimal footer without columns", () => withFooter((render) => {
  const html = render({ status: "error" });
  assert.ok(html.includes("<footer"));
  assert.ok(!html.includes("footer__grid"));
}));

test("empty arrays omit their column", () => withFooter((render) => {
  const html = render({ status: "ready", content: { ...content, links: [], resources: { disclosure: "", items: [] } } });
  assert.ok(!html.includes("Contacto"));
  assert.ok(!html.includes("Recursos"));
}));

test("App mounts Footer and the stylesheet defines the 3/2/1 column breakpoints", async () => {
  const { readFileSync } = await import("node:fs");
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  assert.match(app, /import \{ Footer \} from "\.\/Footer"/);
  assert.match(app, /<Footer \/>/);
  assert.match(css, /\.footer__grid\s*\{[^}]*grid-template-columns/);
  assert.match(css, /@media \(min-width: 640px\)[^{]*\{\s*\.footer__grid/);
  assert.match(css, /@media \(min-width: 1024px\)[^{]*\{\s*\.footer__grid/);
  assert.match(css, /\.footer a:focus-visible/);
});

test("footer is full-bleed with a darker background than the header", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  const rule = css.match(/\n\.footer \{([^}]*)\}/)[1];
  assert.match(rule, /background:\s*rgba\(2, 6, 18, 0\.98\)/);
});

test("layout tokens and the .bleed utility keep full-width bands with a max-width content area", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  assert.match(css, /--container-max:\s*94rem/);
  assert.match(css, /--gutter:\s*max\(var\(--pad\), calc\(\(100vw - var\(--container-max\)\) \/ 2\)\)/);
  assert.match(css, /\n\.bleed \{[^}]*margin-inline:\s*calc\(-1 \* var\(--gutter\)\)[^}]*padding-inline:\s*var\(--gutter\)/);
  assert.match(css, /\n\.footer \{[^}]*padding-block/);
  assert.ok(!/\n\.footer \{[^}]*margin-inline/.test(css), "footer gets its bleed from the utility");
  const footer = readFileSync(new URL("../src/Footer.jsx", import.meta.url), "utf8");
  assert.match(footer, /className="footer bleed"/);
});

test("vertical list spacing does not offset the social icons", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  assert.ok(!/\n\.footer__col li \+ li\s*\{/.test(css), "li spacing must not apply to the horizontal social list");
  assert.match(css, /\.footer__col ul:not\(\.footer__social\) li \+ li/);
});

test("footer content is centered on mobile only", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  const block = css.match(/@media \(max-width: 639px\)\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
  assert.match(block, /\.footer__grid[^}]*text-align:\s*center/);
  assert.match(block, /\.footer__social[^}]*justify-content:\s*center/);
  assert.match(block, /\.footer__subtitle[^}]*margin-inline:\s*auto/);
  assert.match(block, /\.footer__legal[^}]*justify-content:\s*center/);
});
