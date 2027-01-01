import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bundledCatalog, catalogFromApi } from "../src/data/catalog-bundle.js";
import { areas, questions, questionsForTier, optionsFor, scoreAnswer, detailedResult, areaScores, setCatalog } from "../src/data/scoring.js";

test("Esencial selects 96 scored questions, three per dimension, retaining the full bank", () => {
  assert.equal(questions.length, 216);
  assert.equal(questionsForTier("core").length, 96);
  for (const area of areas) {
    const selected = questionsForTier("core", area.id);
    assert.equal(selected.length, 12);
    assert.ok(selected.every((q) => q.scored !== false && q.tier === "core"));
    for (const dimension of area.dimensions) assert.equal(selected.filter((q) => q.dimension === dimension).length, 3);
  }
  assert.equal(questionsForTier("extended").length, 216);
});

test("Esencial requires twelve answers and ignores extended answers", () => {
  for (const area of areas) {
    const core = questionsForTier("core", area.id);
    const answers = Object.fromEntries(core.map((q) => [q.id, optionsFor(q).at(-1).value]));
    const partial = { ...answers };
    delete partial[core[0].id];
    assert.equal(detailedResult(area.id, partial, 5, "core").score, null);
    const result = detailedResult(area.id, answers, 5, "core");
    assert.equal(result.total, 12);
    assert.equal(result.score, areaScores(answers, "core")[areas.indexOf(area)]);
    assert.ok(result.dimensions.every((d) => d.total === 3 && d.complete));
    const other = questions.find((q) => q.areaId === area.id && q.tier === "extended" && q.scored !== false);
    const altered = { ...answers, [other.id]: optionsFor(other).find((o) => scoreAnswer(other, o.value) === 0).value };
    assert.equal(detailedResult(area.id, altered, 5, "core").score, result.score);
    assert.equal(detailedResult(area.id, answers, 5, "extended").score, null);
  }
});

const api = JSON.parse(readFileSync(new URL("./fixtures/catalog-api.json", import.meta.url), "utf8"));

function withApiCatalog(dto, run) {
  setCatalog(catalogFromApi(dto));
  try {
    run();
  } finally {
    setCatalog(bundledCatalog);
  }
}

test("Esencial selecciona y puntúa las mismas 96 preguntas con el catálogo de la API, que no envía el nivel", () => {
  const ids = () => questionsForTier("core").map((q) => q.id).sort();
  const answers = Object.fromEntries(questionsForTier("core").map((q) => [q.id, optionsFor(q).at(-1).value]));
  const bundledIds = ids();
  const bundledScores = areaScores(answers, "core");
  assert.ok(api.questions.every((q) => !("tier" in q)));
  withApiCatalog(api, () => {
    assert.deepEqual(ids(), bundledIds);
    assert.deepEqual(areaScores(answers, "core"), bundledScores);
    assert.ok(areaScores({}, "core").every((score) => score === null));
  });
});

test("el nivel que envíe la API manda y una pregunta nueva sin nivel es extended", () => {
  const edited = structuredClone(api);
  const core = edited.questions.find((q) => q.id === "SAL_HAB_02");
  core.tier = "extended";
  edited.questions.push({ ...core, id: "SAL_HAB_99", tier: undefined });
  withApiCatalog(edited, () => {
    assert.equal(questionsForTier("core", "salud").length, 11);
    assert.equal(questions.find((q) => q.id === "SAL_HAB_99").tier, "extended");
  });
});

test("una dimensión sin preguntas activas en Esencial deja el área sin nota en lugar de fallar", () => {
  const edited = structuredClone(api);
  const removed = new Set(["SAL_HAB_02", "SAL_HAB_03", "SAL_HAB_05"]);
  edited.questions = edited.questions.filter((q) => !removed.has(q.id));
  withApiCatalog(edited, () => {
    const answers = Object.fromEntries(questionsForTier("core", "salud").map((q) => [q.id, optionsFor(q).at(-1).value]));
    const result = detailedResult("salud", answers, 5, "core");
    assert.equal(result.total, 9);
    assert.equal(result.score, null);
  });
});
