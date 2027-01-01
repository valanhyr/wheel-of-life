import test from "node:test";
import assert from "node:assert/strict";
import { bulkUpdate, listVersionRows, listVersions } from "../src/data/frontdesk-client.js";
import {
  bulkAssign, buildBulkFromPending, filterRows, groupResources, keyId, pendingCount, referenceOptions, resourceLabel, setCell,
} from "../src/data/frontdesk-catalog.js";

const base = "/api/v1/admin/catalog";
const col = (name, kind, extra = {}) => ({ name, kind, ...extra });
const questions = {
  path: "questions", keys: [col("id", "string")],
  columns: [col("text", "string"), col("dimension", "string", { nullable: true }), col("position", "int"), col("scored", "bool"), col("active", "bool", { optional: true })],
};
const dimensions = { path: "dimensions", keys: [col("area_id", "string"), col("name", "string")], columns: [col("weight", "number")] };
const rows = [
  { id: "Q1", text: "Rutinas de sueño", dimension: "Hábitos", position: 0, scored: true, active: true, area_id: "salud" },
  { id: "Q2", text: "Gestión financiera", dimension: "Control", position: 1, scored: true, active: false, area_id: "finanzas" },
  { id: "Q3", text: "Energía", dimension: null, position: 2, scored: false, active: true, area_id: "salud" },
];

test("el cliente consulta versiones, sus filas y aplica cambios en bloque", async () => {
  const versions = [{ id: 2, status: "draft" }, { id: 1, status: "published" }];
  assert.deepEqual(await listVersions(async (url, o) => { assert.equal(url, `${base}/versions`); assert.equal(o.credentials, "same-origin"); return Response.json(versions); }), versions);
  await assert.rejects(listVersions(async () => new Response(null, { status: 403 })));

  assert.deepEqual(await listVersionRows(1, "response-scales", async (url) => { assert.equal(url, `${base}/versions/1/response-scales`); return Response.json(rows); }), rows);
  await assert.rejects(listVersionRows(9, "areas", async () => new Response(null, { status: 404 })));

  let seen;
  const changes = [{ key: ["Q1"], values: { active: false } }];
  await bulkUpdate("questions", changes, async (url, o) => { seen = { url, ...o }; return Response.json([]); });
  assert.equal(seen.url, `${base}/draft/questions`);
  assert.equal(seen.method, "PATCH");
  assert.deepEqual(JSON.parse(seen.body), { changes });
  await assert.rejects(bulkUpdate("questions", changes, async () => Response.json({ error: "Valor o referencia no válidos" }, { status: 422 })), /referencia/);
});

test("groupResources ordena los recursos por categorías y deja el resto en Otros", () => {
  const groups = groupResources([{ path: "questions" }, { path: "areas" }, { path: "texts" }, { path: "nuevo-recurso" }]);
  assert.deepEqual(groups.map((g) => [g.label, g.resources.map((r) => r.path)]), [
    ["Estructura", ["areas"]], ["Preguntas", ["questions"]], ["Guía y acciones", ["texts"]], ["Otros", ["nuevo-recurso"]],
  ]);
  assert.equal(resourceLabel("questions"), "Preguntas");
  assert.equal(resourceLabel("nuevo-recurso"), "nuevo-recurso");
});

test("referenceOptions ofrece desplegables para claves de otros recursos", () => {
  const lookups = {
    areas: [{ id: "salud", name: "Salud" }, { id: "finanzas", name: "Finanzas" }],
    "response-scales": [{ id: "freq" }],
    "score-bands": [{ id: "critical", label: "Atención alta" }],
    questions: rows,
    dimensions: [{ area_id: "salud", name: "Hábitos" }, { area_id: "finanzas", name: "Control" }],
  };
  assert.deepEqual(referenceOptions("area_id", {}, lookups), [{ value: "salud", label: "Salud (salud)" }, { value: "finanzas", label: "Finanzas (finanzas)" }]);
  assert.deepEqual(referenceOptions("response_scale", {}, lookups), [{ value: "freq", label: "freq" }]);
  assert.deepEqual(referenceOptions("scale_id", {}, lookups), [{ value: "freq", label: "freq" }]);
  assert.deepEqual(referenceOptions("band_id", {}, lookups), [{ value: "critical", label: "Atención alta (critical)" }]);
  assert.equal(referenceOptions("question_id", {}, lookups)[0].value, "Q1");
  assert.match(referenceOptions("question_id", {}, lookups)[0].label, /^Q1 · Rutinas/);
  assert.deepEqual(referenceOptions("tier", {}, lookups).map((o) => o.value), ["critica", "mejora", "mantener"]);
  assert.equal(referenceOptions("text", {}, lookups), null);
  assert.equal(referenceOptions("area_id", {}, undefined).length, 0);
});

test("las dimensiones se limitan al área de la fila e incluyen valores como Contexto", () => {
  const lookups = { dimensions: [{ area_id: "salud", name: "Hábitos" }, { area_id: "finanzas", name: "Control" }], questions: [...rows, { id: "Q4", area_id: "salud", dimension: "Contexto" }] };
  assert.deepEqual(referenceOptions("dimension", { area_id: "salud" }, lookups).map((o) => o.value), ["Hábitos", "Contexto"]);
  assert.deepEqual(referenceOptions("dimension", {}, lookups).map((o) => o.value), ["Hábitos", "Control", "Contexto"]);
});

test("filterRows combina texto (sin acentos ni mayúsculas), área y estado", () => {
  const ids = (list) => list.map((r) => r.id);
  assert.deepEqual(ids(filterRows("questions", rows, {})), ["Q1", "Q2", "Q3"]);
  assert.deepEqual(ids(filterRows("questions", rows, { query: "SUEÑO" })), ["Q1"]);
  assert.deepEqual(ids(filterRows("questions", rows, { query: "energia" })), ["Q3"]);
  assert.deepEqual(ids(filterRows("questions", rows, { areaId: "salud" })), ["Q1", "Q3"]);
  assert.deepEqual(ids(filterRows("questions", rows, { active: "inactive" })), ["Q2"]);
  assert.deepEqual(ids(filterRows("questions", rows, { active: "active", areaId: "salud", query: "ener" })), ["Q3"]);
  assert.deepEqual(ids(filterRows("areas", [{ id: "salud" }, { id: "ocio" }], { areaId: "ocio" })), ["ocio"]);
});

test("setCell acumula cambios pendientes y los retira si vuelven al valor original", () => {
  let pending = {};
  pending = setCell(pending, questions, rows[0], questions.columns[0], "Otro texto");
  pending = setCell(pending, questions, rows[0], questions.columns[2], "5");
  assert.equal(pendingCount(pending), 1);
  assert.deepEqual(pending[keyId(questions, rows[0])].fields, { text: "Otro texto", position: "5" });
  pending = setCell(pending, questions, rows[0], questions.columns[0], "Rutinas de sueño");
  assert.deepEqual(pending[keyId(questions, rows[0])].fields, { position: "5" });
  pending = setCell(pending, questions, rows[0], questions.columns[2], "0");
  assert.equal(pendingCount(pending), 0);
  pending = setCell(pending, questions, rows[1], questions.columns[4], true);
  assert.equal(pendingCount(pending), 1);
});

test("buildBulkFromPending convierte los pendientes en cambios y señala la fila con error", () => {
  let pending = setCell({}, questions, rows[0], questions.columns[0], "Nuevo");
  pending = setCell(pending, questions, rows[2], questions.columns[1], "Hábitos");
  pending = setCell(pending, questions, rows[1], questions.columns[3], false);
  assert.deepEqual(buildBulkFromPending(questions, rows, pending), { ok: true, changes: [
    { key: ["Q1"], values: { text: "Nuevo" } }, { key: ["Q3"], values: { dimension: "Hábitos" } }, { key: ["Q2"], values: { scored: false } },
  ] });
  const bad = setCell({}, questions, rows[0], questions.columns[2], "abc");
  const result = buildBulkFromPending(questions, rows, bad);
  assert.equal(result.ok, false);
  assert.match(result.error, /Q1/);
  assert.match(result.error, /position/);
});

test("bulkAssign asigna un valor a las filas seleccionadas y omite las que ya lo tienen", () => {
  const selected = [keyId(questions, rows[0]), keyId(questions, rows[1]), keyId(questions, rows[2])];
  assert.deepEqual(bulkAssign(questions, rows, selected, "active", false), { ok: true, changes: [
    { key: ["Q1"], values: { active: false } }, { key: ["Q3"], values: { active: false } },
  ] });
  assert.deepEqual(bulkAssign(questions, rows, selected.slice(0, 1), "dimension", ""), { ok: true, changes: [{ key: ["Q1"], values: { dimension: null } }] });
  assert.equal(bulkAssign(questions, rows, selected, "position", "x").ok, false);
  assert.equal(bulkAssign(questions, rows, selected, "inventada", "x").ok, false);
  assert.equal(bulkAssign(questions, rows, [], "active", true).ok, false);
  assert.equal(bulkAssign(dimensions, [], ["x"], "weight", "1").ok, true);
});

import { hiddenFor, readColumnPrefs, sortRows, toggleSort, visibleColumns, writeColumnPrefs } from "../src/data/frontdesk-catalog.js";

test("sortRows ordena texto con acentos, números y booleanos, y deja los vacíos al final", () => {
  const data = [
    { id: "b", n: 10, s: "Árbol", ok: true, x: null },
    { id: "a", n: 2, s: "zeta", ok: false, x: "1" },
    { id: "c", n: 1, s: "Barco", ok: true, x: "2" },
  ];
  const ids = (list) => list.map((r) => r.id).join("");
  assert.equal(ids(sortRows(data, { column: "n", dir: "asc" })), "cab");
  assert.equal(ids(sortRows(data, { column: "n", dir: "desc" })), "bac");
  assert.equal(ids(sortRows(data, { column: "s", dir: "asc" })), "bca");
  assert.equal(ids(sortRows(data, { column: "ok", dir: "asc" })), "abc");
  assert.equal(ids(sortRows(data, { column: "x", dir: "asc" })), "acb");
  assert.equal(ids(sortRows(data, { column: "x", dir: "desc" })), "cab");
  assert.equal(ids(sortRows(data, null)), "bac");
  assert.equal(ids(sortRows(data, { column: "ok", dir: "asc" }).concat([])), "abc");
  assert.equal(data[0].id, "b", "no modifica el original");
  assert.equal(sortRows([{ id: "t1", v: 1 }, { id: "t2", v: 1 }, { id: "t3", v: 0 }], { column: "v", dir: "asc" }).map((r) => r.id).join(","), "t3,t1,t2");
});

test("toggleSort recorre ascendente, descendente y sin orden", () => {
  assert.deepEqual(toggleSort(null, "a"), { column: "a", dir: "asc" });
  assert.deepEqual(toggleSort({ column: "a", dir: "asc" }, "a"), { column: "a", dir: "desc" });
  assert.equal(toggleSort({ column: "a", dir: "desc" }, "a"), null);
  assert.deepEqual(toggleSort({ column: "a", dir: "desc" }, "b"), { column: "b", dir: "asc" });
});

test("visibleColumns oculta columnas elegidas pero conserva siempre las claves", () => {
  const names = (list) => list.map((c) => c.name);
  assert.deepEqual(names(visibleColumns(questions, [])), ["id", "text", "dimension", "position", "scored", "active"]);
  assert.deepEqual(names(visibleColumns(questions, ["text", "scored", "id"])), ["id", "dimension", "position", "active"]);
  assert.deepEqual(names(visibleColumns(questions, ["inventada"])), ["id", "text", "dimension", "position", "scored", "active"]);
});

test("las preferencias de columnas se guardan por recurso y toleran datos corruptos", () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  assert.deepEqual(readColumnPrefs(storage), {});
  writeColumnPrefs(storage, { questions: ["text"], areas: [] });
  assert.deepEqual(readColumnPrefs(storage), { questions: ["text"] });
  assert.deepEqual(hiddenFor(readColumnPrefs(storage), "questions"), ["text"]);
  assert.deepEqual(hiddenFor(readColumnPrefs(storage), "otro"), []);
  store.set([...store.keys()][0], "{no json");
  assert.deepEqual(readColumnPrefs(storage), {});
  store.set([...store.keys()][0], JSON.stringify({ questions: "text", areas: [1, "a"] }));
  assert.deepEqual(readColumnPrefs(storage), { areas: ["a"] });
  assert.deepEqual(readColumnPrefs(null), {});
  assert.doesNotThrow(() => writeColumnPrefs({ setItem() { throw new Error("cuota"); } }, { a: ["b"] }));
});
