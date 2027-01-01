import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { keyId, setCell } from "../src/data/frontdesk-catalog.js";

const col = (name, kind, extra = {}) => ({ name, kind, ...extra });
const questions = {
  path: "questions", keys: [col("id", "string")],
  columns: [
    col("area_id", "string"), col("text", "string"), col("type", "enum", { values: ["single_select", "valoracion_1_10"] }),
    col("scored", "bool"), col("position", "int"), col("active", "bool", { optional: true }),
  ],
};
const areas = { path: "areas", keys: [col("id", "string")], columns: [col("name", "string"), col("active", "bool", { optional: true })] };
const rows = [
  { id: "Q1", area_id: "salud", text: "Rutinas de sueño", type: "single_select", scored: true, position: 0, active: true },
  { id: "Q2", area_id: "finanzas", text: "Gestión financiera", type: "single_select", scored: true, position: 1, active: false },
  { id: "Q3", area_id: "salud", text: "Energía diaria", type: "valoracion_1_10", scored: false, position: 2, active: true },
];
const lookups = { areas: [{ id: "salud", name: "Salud" }, { id: "finanzas", name: "Finanzas" }] };
const versions = [{ id: 3, status: "draft", note: null }, { id: 2, status: "published", note: null }, { id: 1, status: "archived", note: null }];
const state = { status: "draft", version: versions[0], resources: [questions, areas] };

async function withServer(check) {
  const server = await createServer({ configFile: false, cacheDir: "node_modules/.vite-frontdesk-cms-tests", optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom" });
  try { await check(server); } finally { await server.close(); }
}

const load = async (server) => {
  const { FrontdeskView } = await server.ssrLoadModule("/src/components/Frontdesk.jsx");
  return (props) => renderToStaticMarkup(React.createElement(FrontdeskView, { state, selected: "questions", rows, lookups, versions, ...props }));
};

test("la barra lateral agrupa los recursos por categoría con nombres legibles", async () => {
  await withServer(async (server) => {
    const render = await load(server);
    const html = render({});
    assert.match(html, /<summary[^>]*>Estructura<\/summary>/);
    assert.match(html, /<summary[^>]*>Preguntas<\/summary>/);
    assert.match(html, /aria-pressed="true"[^>]*>Preguntas<\/button>/);
    assert.match(html, /aria-pressed="false"[^>]*>Áreas<\/button>/);
  });
});

test("el selector de versión distingue borrador editable y versiones publicadas de solo lectura", async () => {
  await withServer(async (server) => {
    const render = await load(server);
    const draft = render({ mode: "edit" });
    assert.match(draft, /<select[^>]*aria-label="Versión"/);
    assert.match(draft, />Borrador #3 \(editable\)</);
    assert.match(draft, />Publicada #2</);
    assert.match(draft, />Archivada #1</);
    assert.match(draft, /Publicar borrador/);
    assert.match(draft, /Nueva fila/);
    assert.doesNotMatch(draft, /Solo lectura/);

    const published = render({ viewing: 2 });
    assert.match(published, /Solo lectura/);
    assert.doesNotMatch(published, /Publicar borrador/);
    assert.doesNotMatch(published, /Nueva fila/);
    assert.doesNotMatch(published, />Editar</);
    assert.doesNotMatch(published, />Ocultar</);
    assert.doesNotMatch(published, /<tbody>.*<(input|select)/);
    assert.match(published, /Rutinas de sueño/);
  });
});

test("los filtros de texto, área y estado se aplican a las filas mostradas", async () => {
  await withServer(async (server) => {
    const render = await load(server);
    const plain = render({});
    assert.match(plain, /<input[^>]*type="search"[^>]*aria-label="Buscar"/);
    assert.match(plain, /<select[^>]*aria-label="Área"/);
    assert.match(plain, /<select[^>]*aria-label="Estado"/);
    assert.match(plain, /3 de 3 filas/);

    const bySearch = render({ filters: { query: "financ" } });
    assert.match(bySearch, /1 de 3 filas/);
    assert.match(bySearch, /Gestión financiera/);
    assert.doesNotMatch(bySearch, /Rutinas de sueño/);

    const byArea = render({ filters: { areaId: "salud", active: "active" } });
    assert.match(byArea, /2 de 3 filas/);
    assert.doesNotMatch(byArea, /Gestión financiera/);

  });
});

test("las celdas del borrador se editan en línea con desplegables y casillas", async () => {
  await withServer(async (server) => {
    const render = await load(server);
    const html = render({ mode: "edit" });
    assert.match(html, /<select[^>]*aria-label="area_id Q1"/);
    assert.match(html, /<option[^>]*value="salud"[^>]*selected[^>]*>Salud \(salud\)<\/option>/);
    assert.match(html, /<select[^>]*aria-label="type Q3"/);
    assert.match(html, /<input[^>]*type="checkbox"[^>]*aria-label="scored Q1"/);
    assert.match(html, /<input[^>]*type="number"[^>]*aria-label="position Q2"/);
    assert.match(html, /<input[^>]*type="text"[^>]*aria-label="text Q1"/);
  });
});

test("los cambios pendientes se resaltan y se pueden guardar o descartar en bloque", async () => {
  await withServer(async (server) => {
    const render = await load(server);
    assert.doesNotMatch(render({ mode: "edit" }), /Guardar \d+ cambio/);
    let pending = setCell({}, questions, rows[0], questions.columns[1], "Texto nuevo");
    pending = setCell(pending, questions, rows[1], questions.columns[3], false);
    const html = render({ mode: "edit", pending });
    assert.match(html, /Guardar 2 cambios/);
    assert.match(html, /Descartar/);
    assert.match(html, /class="[^"]*is-pending[^"]*"[^>]*><input[^>]*aria-label="text Q1"[^>]*value="Texto nuevo"/);
    assert.match(render({ mode: "edit", pending: setCell({}, questions, rows[0], questions.columns[1], "x") }), /Guardar 1 cambio\b(?!s)/);
  });
});

test("la selección de filas habilita las acciones en bloque", async () => {
  await withServer(async (server) => {
    const render = await load(server);
    const none = render({ mode: "edit" });
    assert.match(none, /<input[^>]*type="checkbox"[^>]*aria-label="Seleccionar todas"/);
    assert.doesNotMatch(none, /seleccionadas/);

    const selection = [keyId(questions, rows[0]), keyId(questions, rows[2])];
    const html = render({ mode: "edit", selection, bulk: { column: "scored", value: false } });
    assert.match(html, /2 seleccionadas/);
    assert.match(html, /<input[^>]*type="checkbox"[^>]*aria-label="Seleccionar Q1"[^>]*checked/);
    assert.doesNotMatch(html, /aria-label="Seleccionar Q2"[^>]*checked/);
    assert.match(html, />Ocultar selección</);
    assert.match(html, />Mostrar selección</);
    assert.match(html, /<select[^>]*aria-label="Columna"/);
    assert.match(html, />Aplicar a la selección</);
  });
});

test("en modo visualizar el borrador es una tabla de solo texto, sin controles de edición", async () => {
  await withServer(async (server) => {
    const render = await load(server);
    const html = render({ selection: [], pending: {} });
    const tbody = html.slice(html.indexOf("<tbody>"), html.indexOf("</tbody>"));
    assert.doesNotMatch(tbody, /<(input|select|textarea|button)/);
    assert.match(tbody, /Rutinas de sueño/);
    assert.doesNotMatch(html, /Seleccionar todas/);
    assert.doesNotMatch(html, /Nueva fila/);
    assert.doesNotMatch(html, />Acciones</);
    assert.match(html, /aria-pressed="true"[^>]*>Visualizar<\/button>/);
    assert.match(html, /aria-pressed="false"[^>]*>Editar<\/button>/);
    assert.match(html, /Publicar borrador/);

    const edit = render({ mode: "edit" });
    assert.match(edit, /aria-pressed="false"[^>]*>Visualizar<\/button>/);
    assert.match(edit, /aria-pressed="true"[^>]*>Editar<\/button>/);
    assert.match(edit, /<tbody>.*<select/);

    const published = render({ viewing: 2, mode: "edit" });
    assert.doesNotMatch(published, />Editar<\/button>/);
    assert.doesNotMatch(published, /<tbody>.*<(input|select)/);
  });
});

test("las cabeceras ordenan la tabla y marcan la dirección", async () => {
  await withServer(async (server) => {
    const render = await load(server);
    const asc = render({ sort: { column: "position", dir: "asc" } });
    assert.match(asc, /<th[^>]*aria-sort="ascending"[^>]*><button[^>]*>position/);
    assert.match(asc, /<th[^>]*aria-sort="none"[^>]*><button[^>]*>text/);
    assert.ok(asc.indexOf("Rutinas de sueño") < asc.indexOf("Energía diaria"));

    const desc = render({ sort: { column: "position", dir: "desc" } });
    assert.match(desc, /aria-sort="descending"/);
    assert.ok(desc.indexOf("Energía diaria") < desc.indexOf("Rutinas de sueño"));

    const byText = render({ sort: { column: "text", dir: "asc" } });
    assert.ok(byText.indexOf("Energía diaria") < byText.indexOf("Gestión financiera"));
    assert.ok(byText.indexOf("Gestión financiera") < byText.indexOf("Rutinas de sueño"));
  });
});

test("el menú Columnas permite elegir qué columnas se ven y las claves no se pueden ocultar", async () => {
  await withServer(async (server) => {
    const render = await load(server);
    const all = render({});
    assert.match(all, /<summary[^>]*>Columnas<\/summary>/);
    assert.match(all, /<input[^>]*type="checkbox"[^>]*aria-label="Mostrar columna text"[^>]*checked/);
    assert.match(all, /<input[^>]*type="checkbox"[^>]*aria-label="Mostrar columna id"[^>]*disabled/);
    assert.match(all, /<th[^>]*>.*text.*<\/th>/);

    const hidden = render({ hiddenColumns: ["text", "position"] });
    const head = hidden.slice(hidden.indexOf("<thead>"), hidden.indexOf("</thead>"));
    assert.doesNotMatch(head, />text</);
    assert.doesNotMatch(head, />position</);
    assert.match(head, />type</);
    assert.doesNotMatch(hidden, /Rutinas de sueño/);
    assert.doesNotMatch(hidden, /aria-label="Mostrar columna text"[^>]*checked/);
    assert.match(hidden, /Restablecer columnas/);
  });
});
