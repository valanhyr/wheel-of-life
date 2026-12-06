import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

async function withServer(check) {
  const server = await createServer({ configFile: false, cacheDir: "node_modules/.vite-contact-tests", optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom" });
  try {
    await check(server);
  } finally {
    await server.close();
  }
}

test("ContactForm renderiza campos, botón y estados", async () => {
  await withServer(async (server) => {
    const { ContactForm } = await server.ssrLoadModule("/src/components/ContactForm.jsx");
    const html = renderToStaticMarkup(React.createElement(ContactForm));
    assert.ok(html.includes("<form"), "debe renderizar un formulario");
    assert.ok(html.includes('type="email"'), "debe tener campo de email");
    assert.ok(html.includes('type="text"'), "debe tener campos de texto");
    assert.ok(html.includes("textarea"), "debe tener área de mensaje");
    assert.ok(html.includes('type="checkbox"'), "debe tener checkbox de privacidad");
    assert.ok(html.includes("Enviar") || html.includes("enviar"), "debe tener botón de enviar");
  });
});
