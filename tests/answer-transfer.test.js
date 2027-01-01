import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { areas, questions, optionsFor, areaScores, setCatalog } from "../src/data/scoring.js";
import { exportProgress, importProgress } from "../src/data/answer-transfer.js";
import { bundledCatalog, catalogFromApi, legacyQuestionIds } from "../src/data/catalog-bundle.js";

const apiCatalog = JSON.parse(readFileSync(new URL("./fixtures/catalog-api.json", import.meta.url), "utf8"));
const perceptions = areas.map((_, i) => i + 1);
const sample = Object.fromEntries(questions.slice(0, 3).map((q) => [q.id, optionsFor(q)[0].value]));

test("partial and complete progress round-trip by question id without copying question texts or resources", () => {
  for (const answers of [sample, Object.fromEntries(questions.map((q) => [q.id, optionsFor(q)[0].value]))]) {
    const text = exportProgress(answers, perceptions);
    const payload = JSON.parse(text);
    assert.equal(payload.version, 2);
    assert.equal(payload.format, "wheel-of-life-progress");
    assert.equal(payload.answers.length, Object.keys(answers).length);
    assert.ok(payload.answers.every(([id]) => questions.some((q) => q.id === id)));
    assert.ok(!text.includes(questions[0].text));
    assert.ok(!text.includes("finance-resources"));
    assert.deepEqual(importProgress(text), { answers, selfEval: perceptions });
    assert.deepEqual(areaScores(importProgress(text).answers), areaScores(answers));
  }
});

test("rejects damaged, incompatible and oversized files instead of restoring partially", () => {
  const good = JSON.parse(exportProgress(sample, perceptions));
  const invalid = [
    "{", "x".repeat(1024 * 1024 + 1),
    JSON.stringify({ ...good, version: 3 }),
    JSON.stringify({ ...good, format: "other" }),
    JSON.stringify({ ...good, answers: [...good.answers, good.answers[0]] }),
    JSON.stringify({ ...good, answers: [["unknown", 1]] }),
    JSON.stringify({ ...good, answers: [[good.answers[0][0], "not-an-option"]] }),
    JSON.stringify({ ...good, answers: [[good.answers[0][0], { surprise: true }]] }),
    JSON.stringify({ ...good, perceptions: { ...good.perceptions, [areas[0].id]: 11 } }),
    JSON.stringify({ ...good, perceptions: { [areas[0].id]: 5 } }),
  ];
  for (const file of invalid) assert.throws(() => importProgress(file), Error);
});

test("refuses to export unknown answers or invalid self-evaluations", () => {
  assert.throws(() => exportProgress({ ...sample, UNKNOWN: 7 }, perceptions));
  assert.throws(() => exportProgress(sample, [Number.NaN, ...perceptions.slice(1)]));
});

test("the downloadable Finance demo imports as a complete synthetic result", () => {
  const text = readFileSync(new URL("./fixtures/finance-progress-import-demo.json", import.meta.url), "utf8");
  const { answers, selfEval } = importProgress(text);
  assert.equal(Object.keys(answers).length, 27);
  assert.ok(areaScores(answers)[areas.findIndex((area) => area.id === "finanzas")] != null);
  assert.equal(selfEval[areas.findIndex((area) => area.id === "finanzas")], 7);
});

test("version 1 files (question uid) still import and map to the current question ids", () => {
  const uidOf = new Map([...legacyQuestionIds].map(([uid, id]) => [id, uid]));
  const v2 = JSON.parse(exportProgress(sample, perceptions));
  const v1 = { ...v2, version: 1, answers: v2.answers.map(([id, value]) => [uidOf.get(id), value]) };
  assert.ok(v1.answers.every(([uid]) => typeof uid === "string" && uid.length > 8));
  assert.deepEqual(importProgress(JSON.stringify(v1)), { answers: sample, selfEval: perceptions });
  assert.throws(() => importProgress(JSON.stringify({ ...v1, answers: [["not-a-uid", 1]] })), Error);
  assert.throws(() => importProgress(JSON.stringify({ ...v2, answers: [[v1.answers[0][0], v2.answers[0][1]]] })), Error, "una versión 2 no acepta uid");
});

test("progress follows the active catalog: unknown or deactivated questions are rejected", () => {
  const good = exportProgress(sample, perceptions);
  const [removed] = Object.keys(sample);
  const edited = structuredClone(apiCatalog);
  edited.questions = edited.questions.filter((q) => q.id !== removed);
  setCatalog(catalogFromApi(edited));
  try {
    assert.throws(() => importProgress(good), Error, "la pregunta desactivada ya no es compatible");
    assert.throws(() => exportProgress(sample, perceptions), Error);
  } finally {
    setCatalog(bundledCatalog);
  }
  assert.deepEqual(importProgress(good).answers, sample);
});
