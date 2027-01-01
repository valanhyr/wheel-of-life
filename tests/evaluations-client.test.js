import test from "node:test";
import assert from "node:assert/strict";
import { completeEvaluation, createEvaluation, getEvaluation, listEvaluations, saveEvaluation } from "../src/data/evaluations-client.js";
import { diffProgress, emptySnapshot, latestInProgress, restoreProgress, snapshotOf } from "../src/data/progress-sync.js";
import { areas, optionsFor, questions } from "../src/data/scoring.js";

const base = "/api/v1/evaluations";
const detail = { id: "e1", catalogVersion: 1, status: "in_progress", answered: 0, createdAt: "2026-12-28T10:00:00.000Z", updatedAt: "2026-12-28T10:00:00.000Z", completedAt: null, perceptions: {}, answers: {} };

test("el cliente de evaluaciones usa la sesión y devuelve los datos", async () => {
  const seen = [];
  const fetchImpl = (body, status = 200) => async (url, options = {}) => { seen.push({ url, method: options.method ?? "GET", credentials: options.credentials, body: options.body }); return Response.json(body, { status }); };

  assert.deepEqual(await listEvaluations(fetchImpl({ evaluations: [detail] })), [detail]);
  assert.deepEqual(await createEvaluation(fetchImpl(detail, 201)), detail);
  assert.deepEqual(await getEvaluation("e1", fetchImpl(detail)), detail);
  assert.deepEqual(await saveEvaluation("e1", { answers: { Q: "x" } }, fetchImpl(detail)), detail);
  assert.deepEqual(await completeEvaluation("e1", fetchImpl({ ...detail, status: "completed" })), { ...detail, status: "completed" });

  assert.deepEqual(seen.map((s) => [s.method, s.url, s.credentials]), [
    ["GET", base, "same-origin"], ["POST", base, "same-origin"], ["GET", `${base}/e1`, "same-origin"],
    ["PATCH", `${base}/e1`, "same-origin"], ["PATCH", `${base}/e1`, "same-origin"],
  ]);
  assert.deepEqual(JSON.parse(seen[3].body), { answers: { Q: "x" } });
  assert.deepEqual(JSON.parse(seen[4].body), { status: "completed" });
});

test("los errores de la API conservan el estado HTTP y el mensaje", async () => {
  const failing = (status, body) => async () => (body ? Response.json(body, { status }) : new Response(null, { status }));
  await assert.rejects(saveEvaluation("e1", {}, failing(409, { error: "La evaluación ya está completada" })), (error) => error.status === 409 && /completada/.test(error.message));
  await assert.rejects(listEvaluations(failing(401)), (error) => error.status === 401);
  await assert.rejects(createEvaluation(failing(503, { error: "Catalog not available" })), (error) => error.status === 503);
  await assert.rejects(getEvaluation("x", failing(404)), (error) => error.status === 404);
  await assert.rejects(listEvaluations(async () => { throw new Error("offline"); }), /offline/);
  await assert.rejects(listEvaluations(async () => Response.json({ nope: true })));
});

const defaults = areas.map(() => 5);
const firstQuestions = questions.slice(0, 3);
const valueOf = (q) => optionsFor(q)[0].value;

test("snapshotOf y emptySnapshot describen el progreso por id de área y de pregunta", () => {
  const empty = emptySnapshot();
  assert.deepEqual(empty.answers, {});
  assert.deepEqual(Object.keys(empty.perceptions), areas.map((a) => a.id));
  assert.ok(Object.values(empty.perceptions).every((v) => v === 5));
  const snap = snapshotOf({ [firstQuestions[0].id]: valueOf(firstQuestions[0]) }, defaults.map((v, i) => (i === 1 ? 8 : v)));
  assert.equal(snap.perceptions[areas[1].id], 8);
  assert.equal(snap.perceptions[areas[0].id], 5);
});

test("diffProgress devuelve solo lo que cambió y null si no hay cambios", () => {
  const saved = snapshotOf({ A: 1, B: "x" }, defaults);
  assert.equal(diffProgress(saved, snapshotOf({ A: 1, B: "x" }, defaults)), null);
  assert.deepEqual(diffProgress(saved, snapshotOf({ A: 1, B: "y", C: 3 }, defaults)), { answers: { B: "y", C: 3 } });
  assert.deepEqual(diffProgress(saved, snapshotOf({ A: 1 }, defaults)), { answers: { B: null } });
  const moved = defaults.map((v, i) => (i === 2 ? 9 : v));
  assert.deepEqual(diffProgress(saved, snapshotOf({ A: 1, B: "x" }, moved)), { perceptions: { [areas[2].id]: 9 } });
  assert.deepEqual(diffProgress(emptySnapshot(), snapshotOf({ Q: 2 }, moved)), { perceptions: { [areas[2].id]: 9 }, answers: { Q: 2 } });
  assert.equal(diffProgress(emptySnapshot(), snapshotOf({}, defaults)), null, "los valores iniciales no crean una evaluación");
});

test("restoreProgress rellena la autoevaluación y descarta respuestas que ya no son válidas", () => {
  const good = { [firstQuestions[0].id]: valueOf(firstQuestions[0]) };
  const evaluation = { ...detail, perceptions: { [areas[0].id]: 7 }, answers: { ...good, QUESTION_REMOVED: "x", [firstQuestions[1].id]: "valor-inexistente" } };
  const restored = restoreProgress(evaluation);
  assert.deepEqual(restored.answers, good);
  assert.equal(restored.selfEval.length, areas.length);
  assert.equal(restored.selfEval[0], 7);
  assert.ok(restored.selfEval.slice(1).every((v) => v === 5));
  assert.deepEqual(restored.dropped.sort(), ["QUESTION_REMOVED", firstQuestions[1].id].sort());
});

test("latestInProgress elige la evaluación en curso más reciente", () => {
  const list = [
    { id: "c", status: "completed" }, { id: "b", status: "in_progress" }, { id: "a", status: "in_progress" },
  ];
  assert.equal(latestInProgress(list).id, "b");
  assert.equal(latestInProgress([{ id: "c", status: "completed" }]), null);
  assert.equal(latestInProgress([]), null);
});
