import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { createDraft, listRows, loadDraft, publishDraft } from "../src/data/frontdesk-client.js";

const base = "/api/v1/admin/catalog/draft";
const version = { id: 2, status: "draft", note: null, createdAt: 1, publishedAt: null };
const resources = [{ path: "areas", keys: [{ name: "id", kind: "string" }], columns: [{ name: "name", kind: "string" }] }];

test("loadDraft distingue borrador, sin borrador, sin sesión y sin permisos", async () => {
  const load = async (url, options) => {
    assert.equal(url, base);
    assert.equal(options.credentials, "same-origin");
    return Response.json({ version, resources });
  };
  assert.deepEqual(await loadDraft(load), { status: "draft", version, resources });
  assert.deepEqual(await loadDraft(async () => Response.json({ error: "x" }, { status: 404 })), { status: "no-draft" });
  assert.deepEqual(await loadDraft(async () => new Response(null, { status: 401 })), { status: "unauthenticated" });
  assert.deepEqual(await loadDraft(async () => new Response(null, { status: 403 })), { status: "forbidden" });
});

test("loadDraft rechaza caídas, respuestas mal formadas y errores de red", async () => {
  await assert.rejects(loadDraft(async () => new Response(null, { status: 503 })));
  await assert.rejects(loadDraft(async () => Response.json({ version: {} })));
  await assert.rejects(loadDraft(async () => { throw new Error("offline"); }));
});

test("createDraft y publishDraft usan POST con la sesión y devuelven la versión", async () => {
  const seen = [];
  const fetchImpl = async (url, options) => { seen.push([url, options.method, options.credentials]); return Response.json(version, { status: 201 }); };
  assert.deepEqual(await createDraft(fetchImpl), version);
  assert.deepEqual(await publishDraft(fetchImpl), version);
  assert.deepEqual(seen, [[base, "POST", "same-origin"], [`${base}/publish`, "POST", "same-origin"]]);
});

test("createDraft envía la nota solo si existe y expone el mensaje de error de la API", async () => {
  let body;
  await createDraft(async (url, options) => { body = options.body; return Response.json(version, { status: 201 }); }, "Cambios de enero");
  assert.deepEqual(JSON.parse(body), { note: "Cambios de enero" });
  await assert.rejects(
    createDraft(async () => Response.json({ error: "Ya existe un borrador" }, { status: 409 })),
    /Ya existe un borrador/,
  );
  await assert.rejects(publishDraft(async () => new Response(null, { status: 500 })), /publicar/i);
});

test("listRows consulta el recurso codificado y devuelve las filas", async () => {
  const rows = [{ id: "salud", name: "Salud" }];
  assert.deepEqual(await listRows("response-scales", async (url) => { assert.equal(url, `${base}/response-scales`); return Response.json(rows); }), rows);
  await assert.rejects(listRows("areas", async () => new Response(null, { status: 404 })));
});

async function withServer(check) {
  const server = await createServer({ configFile: false, cacheDir: "node_modules/.vite-frontdesk-tests", optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom" });
  try { await check(server); } finally { await server.close(); }
}

test("FrontdeskView muestra cada estado de acceso y las acciones disponibles", async () => {
  await withServer(async (server) => {
    const { FrontdeskView } = await server.ssrLoadModule("/src/components/Frontdesk.jsx");
    const render = (props) => renderToStaticMarkup(React.createElement(FrontdeskView, props));

    assert.match(render({ state: { status: "checking" } }), /Comprobando acceso/);
    assert.match(render({ state: { status: "unauthenticated" } }), /href="\/api\/v1\/auth\/google"/);
    assert.match(render({ state: { status: "forbidden" } }), /administrador/i);
    assert.match(render({ state: { status: "error", message: "Sin conexión" } }), /Sin conexión/);

    const none = render({ state: { status: "no-draft" } });
    assert.match(none, /Crear borrador/);
    assert.doesNotMatch(none, /Publicar/);

    const draft = render({ state: { status: "draft", version, resources }, selected: "areas", rows: [{ id: "salud", name: "Salud", active: true }] });
    assert.match(draft, /Publicar borrador/);
    assert.match(draft, />Áreas</);
    assert.match(draft, /Salud/);
    assert.doesNotMatch(draft, /Crear borrador/);

    assert.match(render({ state: { status: "draft", version, resources }, busy: true }), /disabled/);
  });
});

test("App enruta /frontdesk al componente Frontdesk antes de exigir el flujo de la rueda", async () => {
  const { readFileSync } = await import("node:fs");
  const source = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.match(source, /import Frontdesk from "\.\/components\/Frontdesk(\.jsx)?"/);
  assert.match(source, /pathname === "\/frontdesk"/);
  assert.match(source, /isFrontdeskRoute \? <Frontdesk \/>/);
});
