import test from "node:test";
import assert from "node:assert/strict";
import { areas, questions, questionsForTier, optionsFor, scoreAnswer, detailedResult, areaScores } from "../src/data/scoring.js";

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
