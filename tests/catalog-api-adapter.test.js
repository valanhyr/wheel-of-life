import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as scoring from "../src/data/scoring.js";
import { bundledCatalog, catalogFromApi } from "../src/data/catalog-bundle.js";
import { resourcesForRoute, financeRoutes } from "../src/data/finance-recommendations.js";

const read = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const api = read("catalog-api.json");
const stems = {
  salud: "health", emocional: "emotional", relaciones: "relationships", familia: "family",
  trabajo: "work", finanzas: "finance", crecimiento: "growth", ocio: "leisure",
};
const demos = Object.fromEntries(Object.entries(stems).map(([id, stem]) => [id, read(`${stem}-demo.json`).answers]));
const clone = (value) => structuredClone(value);
const plain = (value) => JSON.parse(JSON.stringify(value, (_, v) => (v === null ? undefined : v)));

/** Todo lo que la interfaz lee del catálogo activo. */
function snapshot() {
  const everything = Object.assign({}, ...Object.values(demos));
  const partial = Object.fromEntries(Object.entries(everything).filter((_, i) => i % 2 === 0));
  return plain({
    results: Object.fromEntries(Object.entries(demos).map(([id, answers]) => [id, [3, 6, 9].map((p) => scoring.detailedResult(id, answers, p))])),
    partial: scoring.areas.map((a) => scoring.detailedResult(a.id, partial, 5)),
    scores: scoring.areaScores(everything),
    empty: scoring.areas.map((a) => scoring.detailedResult(a.id, {}, null)),
    levels: [0, 2, 3.9, 4, 5.9, 6, 7.4, 7.5, 9, 10].flatMap((s) => scoring.areas.map((a) => scoring.scoreLevel(s, a.id))),
    guidance: [0, 2.9, 3, 5.9, 6, 8.4, 8.5, 10].flatMap((s) => scoring.areas.map((a) => [scoring.interpretationFor(s), scoring.priorityFor(s, scoring.gapStatus(s, 5, a.id)), scoring.guidanceFor(a.id, s)])),
    texts: { gapPrompts: scoring.gapPrompts, animals: scoring.animals, shed: scoring.shed, thresholds: scoring.thresholds },
    areas: scoring.areas,
    // factors es un conjunto: la base de datos no guarda su orden dentro de cada pregunta.
    questions: scoring.questions.map(({ uid, factors, ...question }) => ({ ...question, factors: [...factors].sort() })),
    options: scoring.questions.map((q) => scoring.optionsFor(q)),
    finance: { routes: financeRoutes, byRoute: financeRoutes.map((r) => resourcesForRoute(r.id)) },
  });
}

test("el catálogo de la API produce exactamente los mismos resultados que los JSON empaquetados", () => {
  const fromJson = snapshot();
  scoring.setCatalog(catalogFromApi(api));
  try {
    const fromApi = snapshot();
    for (const key of Object.keys(fromJson)) assert.deepEqual(fromApi[key], fromJson[key], `difiere: ${key}`);
  } finally {
    scoring.setCatalog(bundledCatalog);
  }
  assert.deepEqual(snapshot(), fromJson, "restaurar el catálogo empaquetado devuelve el estado inicial");
});

test("catalogFromApi no comparte referencias con la respuesta y rechaza respuestas incompletas", () => {
  assert.throws(() => catalogFromApi(null), /catálogo/i);
  assert.throws(() => catalogFromApi({ ...api, areas: [] }), /catálogo/i);
  assert.throws(() => catalogFromApi({ ...api, questions: undefined }), /catálogo/i);
  assert.throws(() => catalogFromApi({ ...api, scoreBands: [] }), /catálogo/i);
});

test("renombrar un área en el catálogo no rompe sus resultados", () => {
  const edited = clone(api);
  const salud = edited.areas.find((a) => a.id === "salud");
  salud.name = "Salud física";
  scoring.setCatalog(catalogFromApi(edited));
  try {
    const result = scoring.detailedResult("salud", demos.salud, 6);
    assert.ok(result.complete);
    assert.ok(result.summary?.headline, "mantiene el resumen del área");
    assert.equal(scoring.areas.find((a) => a.id === "salud").name, "Salud física");
  } finally {
    scoring.setCatalog(bundledCatalog);
  }
});

test("una pregunta desactivada deja de contar para completar el área", () => {
  const edited = clone(api);
  const removed = edited.questions.find((q) => q.areaId === "ocio" && q.scored && q.dimension === edited.areas.find((a) => a.id === "ocio").dimensions[0].name);
  edited.questions = edited.questions.filter((q) => q.id !== removed.id);
  scoring.setCatalog(catalogFromApi(edited));
  try {
    const answers = { ...demos.ocio };
    delete answers[removed.id];
    const result = scoring.detailedResult("ocio", answers, 5);
    assert.equal(result.total, 21);
    assert.ok(result.complete, "con 21 respuestas el área está completa");
    assert.equal(scoring.questions.some((q) => q.id === removed.id), false);
  } finally {
    scoring.setCatalog(bundledCatalog);
  }
  assert.equal(scoring.detailedResult("ocio", demos.ocio, 5).total, 22);
});

test("las áreas de más o de menos se reflejan en los exports vivos", () => {
  const edited = clone(api);
  edited.areas = edited.areas.filter((a) => a.id !== "ocio");
  edited.questions = edited.questions.filter((q) => q.areaId !== "ocio");
  scoring.setCatalog(catalogFromApi(edited));
  try {
    assert.equal(scoring.areas.length, 7);
    assert.equal(scoring.areaIndexById.ocio, undefined);
    assert.equal(scoring.areaScores({}).length, 7);
    assert.equal(scoring.detailedResult("ocio", {}, 5), null);
  } finally {
    scoring.setCatalog(bundledCatalog);
  }
  assert.equal(scoring.areas.length, 8);
});
