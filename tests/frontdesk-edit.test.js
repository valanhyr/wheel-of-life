import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { createRow, updateRow } from "../src/data/frontdesk-client.js";
import { buildCreate, buildPatch, fromForm, rowKey, toForm } from "../src/data/frontdesk-form.js";

const base = "/api/v1/admin/catalog/draft";
const col = (name, kind, extra = {}) => ({ name, kind, ...extra });
const questions = {
  path: "questions",
  keys: [col("id", "string")],
  columns: [
    col("text", "string"), col("dimension", "string", { nullable: true }), col("type", "enum", { values: ["single_select", "valoracion_1_10"] }),
    col("scored", "bool"), col("dimension_weight", "number", { optional: true }), col("position", "int"), col("active", "bool", { optional: true }),
  ],
};
const patterns = { path: "patterns", keys: [col("area_id", "string"), col("id", "string")], columns: [col("rule", "object", { nullable: true }), col("tags", "stringArray")] };
const row = { id: "Q1", text: "Hola", dimension: "Hábitos", type: "single_select", scored: true, dimension_weight: 1, position: 3, active: true };

test("updateRow hace PATCH con la clave codificada por segmentos y devuelve la fila", async () => {
  let seen;
  const fetchImpl = async (url, options) => { seen = { url, ...options }; return Response.json({ ...row, text: "Nuevo" }); };
  const result = await updateRow("dimensions", ["salud", "Hábitos y más"], { weight: 0.5 }, fetchImpl);
  assert.equal(result.text, "Nuevo");
  assert.equal(seen.url, `${base}/dimensions/salud/${encodeURIComponent("Hábitos y más")}`);
  assert.equal(seen.method, "PATCH");
  assert.equal(seen.credentials, "same-origin");
  assert.deepEqual(JSON.parse(seen.body), { weight: 0.5 });
  await assert.rejects(updateRow("questions", ["Q1"], { type: "x" }, async () => Response.json({ error: "type no es válido" }, { status: 422 })), /type no es válido/);
});

test("createRow hace POST al recurso y expone los errores de la API", async () => {
  let seen;
  await createRow("areas", { id: "nueva" }, async (url, options) => { seen = { url, ...options }; return Response.json({ id: "nueva" }, { status: 201 }); });
  assert.equal(seen.url, `${base}/areas`);
  assert.equal(seen.method, "POST");
  assert.deepEqual(JSON.parse(seen.body), { id: "nueva" });
  await assert.rejects(createRow("areas", {}, async () => Response.json({ error: "Ya existe" }, { status: 409 })), /Ya existe/);
  await assert.rejects(createRow("areas", {}, async () => new Response(null, { status: 500 })), /guardar/i);
});

test("toForm y fromForm convierten cada tipo de columna", () => {
  assert.equal(toForm(col("a", "string"), null), "");
  assert.equal(toForm(col("a", "number"), 0.5), "0.5");
  assert.equal(toForm(col("a", "bool"), true), true);
  assert.equal(toForm(col("a", "stringArray"), ["x", "y"]), "x\ny");
  assert.equal(toForm(col("a", "object"), { all: [] }), JSON.stringify({ all: [] }, null, 2));
  assert.equal(toForm(col("a", "object"), null), "");

  assert.deepEqual(fromForm(col("a", "string"), "hola"), { ok: true, value: "hola" });
  assert.deepEqual(fromForm(col("a", "string", { nullable: true }), "  "), { ok: true, value: null });
  assert.equal(fromForm(col("a", "string"), "").ok, false);
  assert.deepEqual(fromForm(col("a", "number"), "2.5"), { ok: true, value: 2.5 });
  assert.equal(fromForm(col("a", "number"), "abc").ok, false);
  assert.deepEqual(fromForm(col("a", "int"), "4"), { ok: true, value: 4 });
  assert.equal(fromForm(col("a", "int"), "-1").ok, false);
  assert.equal(fromForm(col("a", "int"), "1.5").ok, false);
  assert.deepEqual(fromForm(col("a", "bool"), false), { ok: true, value: false });
  assert.deepEqual(fromForm(col("a", "enum", { values: ["x", "y"] }), "y"), { ok: true, value: "y" });
  assert.equal(fromForm(col("a", "enum", { values: ["x", "y"] }), "z").ok, false);
  assert.deepEqual(fromForm(col("a", "stringArray"), " uno \n\n dos "), { ok: true, value: ["uno", "dos"] });
  assert.deepEqual(fromForm(col("a", "object", { nullable: true }), '{"all":[]}'), { ok: true, value: { all: [] } });
  assert.deepEqual(fromForm(col("a", "object", { nullable: true }), ""), { ok: true, value: null });
  assert.equal(fromForm(col("a", "object"), "{no json").ok, false);
  assert.equal(fromForm(col("a", "object"), "[1]").ok, false);
});

test("buildPatch envía solo los campos modificados", () => {
  const form = Object.fromEntries(questions.columns.map((c) => [c.name, toForm(c, row[c.name])]));
  assert.deepEqual(buildPatch(questions, row, form), { ok: true, values: {} });
  assert.deepEqual(buildPatch(questions, row, { ...form, text: "Otro", scored: false, dimension: "", position: "5" }),
    { ok: true, values: { text: "Otro", scored: false, dimension: null, position: 5 } });
  assert.equal(buildPatch(questions, row, { ...form, position: "x" }).ok, false);
  assert.match(buildPatch(questions, row, { ...form, text: "" }).error, /text/);
  const withRule = { area_id: "salud", id: "p1", rule: { all: [] }, tags: ["a"] };
  assert.deepEqual(buildPatch(patterns, withRule, { rule: JSON.stringify({ all: [] }), tags: "a" }), { ok: true, values: {} });
});

test("buildCreate exige claves y obligatorias y omite las opcionales vacías", () => {
  const form = { id: "Q9", text: "Nueva", dimension: "", type: "single_select", scored: true, dimension_weight: "", position: "2", active: true };
  assert.deepEqual(buildCreate(questions, form), {
    ok: true, values: { id: "Q9", text: "Nueva", type: "single_select", scored: true, position: 2, active: true },
  });
  assert.equal(buildCreate(questions, { ...form, id: "" }).ok, false);
  assert.equal(buildCreate(questions, { ...form, text: "" }).ok, false);
  assert.equal(buildCreate({ ...questions, columns: questions.columns.map((c) => c.name === "type" ? { ...c, values: ["a"] } : c) }, form).ok, false);
});

test("rowKey devuelve los valores de clave en orden", () => {
  assert.deepEqual(rowKey(patterns, withKeys()), ["salud", "p1"]);
  function withKeys() { return { area_id: "salud", id: "p1", rule: null, tags: [] }; }
});

async function withServer(check) {
  const server = await createServer({ configFile: false, cacheDir: "node_modules/.vite-frontdesk-edit-tests", optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom" });
  try { await check(server); } finally { await server.close(); }
}

test("FrontdeskView ofrece editar, ocultar y crear filas con un formulario por tipo de columna", async () => {
  await withServer(async (server) => {
    const { FrontdeskView } = await server.ssrLoadModule("/src/components/Frontdesk.jsx");
    const render = (props) => renderToStaticMarkup(React.createElement(FrontdeskView, props));
    const state = { status: "draft", version: { id: 2, status: "draft", note: null }, resources: [questions] };
    const rows = [row, { ...row, id: "Q2", active: false }];

    const list = render({ mode: "edit", state, selected: "questions", rows });
    assert.match(list, /Nueva fila/);
    assert.equal((list.match(/>Editar fila</g) ?? []).length, 2);
    assert.match(list, />Ocultar</);
    assert.match(list, />Mostrar</);

    const editing = render({ mode: "edit", state, selected: "questions", rows, editing: { mode: "edit", row }, form: Object.fromEntries(questions.columns.map((c) => [c.name, toForm(c, row[c.name])])) });
    assert.match(editing, /<textarea[^>]*id="ff-text"/);
    assert.match(editing, /<select[^>]*id="ff-type"/);
    assert.match(editing, /<input[^>]*type="checkbox"[^>]*id="ff-scored"/);
    assert.match(editing, /<input[^>]*type="number"[^>]*id="ff-position"/);
    assert.match(editing, /<input[^>]*id="ff-id"[^>]*disabled|<input[^>]*disabled[^>]*id="ff-id"/);
    assert.match(editing, /Guardar cambios/);
    assert.match(editing, /Cancelar/);

    const creating = render({ mode: "edit", state, selected: "questions", rows, editing: { mode: "new" }, form: { id: "", text: "", active: true }, formError: "id es obligatorio" });
    assert.match(creating, /Crear fila/);
    assert.match(creating, /id es obligatorio/);
    assert.doesNotMatch(creating, /id="ff-id"[^>]*disabled/);
  });
});
