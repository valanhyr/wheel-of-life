import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

async function withServer(check) {
  const server = await createServer({ configFile: false, cacheDir: "node_modules/.vite-legal-tests", optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom" });
  try {
    await check(server);
  } finally {
    await server.close();
  }
}

test("LegalPage renderiza título, intro, secciones y fecha de entrada en vigor para cada slug", async () => {
  await withServer(async (server) => {
    const { LegalPage } = await server.ssrLoadModule("/src/components/LegalPage.jsx");
    const render = (props) => renderToStaticMarkup(React.createElement(LegalPage, props));

    for (const slug of ["cookies", "privacidad", "aviso-legal"]) {
      const html = render({ slug });
      assert.ok(html.includes("<h1"), `LegalPage ${slug} debe renderizar un título`);
      assert.ok(html.includes("<h2"), `LegalPage ${slug} debe renderizar secciones`);
      assert.ok(html.includes("Entrada") || html.includes("entrada"), `LegalPage ${slug} debe mencionar fecha de entrada en vigor`);
      assert.ok(!html.includes("404"), `LegalPage ${slug} no debe mostrar 404`);
    }

    // Slug inexistente: mensaje suave de no encontrado
    const notFound = render({ slug: "no-existe" });
    assert.ok(notFound.includes("no") || notFound.includes("No") || notFound.includes("404"), "slug inexistente debe mostrar aviso suave");
  });
});
