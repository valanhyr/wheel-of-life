import test from "node:test";
import assert from "node:assert/strict";
import React, { act } from "react";
import { createServer } from "vite";
import { Window } from "happy-dom";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** API de evaluaciones en memoria que registra las llamadas. */
function fakeApi({ catalogVersion = 7 } = {}) {
  const evaluations = new Map();
  const calls = [];
  const flags = { failPatch: false, failList: false };
  let counter = 0;
  const view = (e) => ({ ...e, answered: Object.keys(e.answers).length });
  const handler = async (url, options = {}) => {
    const method = options.method ?? "GET";
    const body = options.body ? JSON.parse(options.body) : undefined;
    calls.push({ method, url, body });
    if (url === "/api/v1/evaluations" && method === "GET") {
      if (flags.failList) return new Response(null, { status: 503 });
      return Response.json({ evaluations: [...evaluations.values()].reverse().map(view) });
    }
    if (url === "/api/v1/evaluations" && method === "POST") {
      counter += 1;
      const evaluation = { id: `ev-${counter}`, catalogVersion, status: "in_progress", createdAt: "2026-12-28T10:00:00.000Z", updatedAt: "2026-12-28T10:00:00.000Z", completedAt: null, perceptions: {}, answers: {} };
      evaluations.set(evaluation.id, evaluation);
      return Response.json(view(evaluation), { status: 201 });
    }
    const match = /^\/api\/v1\/evaluations\/([\w-]+)$/.exec(url);
    const evaluation = match && evaluations.get(match[1]);
    if (!evaluation) return new Response(null, { status: 404 });
    if (method === "GET") return Response.json(view(evaluation));
    if (method === "PATCH") {
      if (flags.failPatch) return new Response(null, { status: 500 });
      if (evaluation.status === "completed") return Response.json({ error: "La evaluación ya está completada" }, { status: 409 });
      Object.assign(evaluation.perceptions, body.perceptions ?? {});
      for (const [id, value] of Object.entries(body.answers ?? {})) { if (value === null) delete evaluation.answers[id]; else evaluation.answers[id] = value; }
      if (body.status === "completed") { evaluation.status = "completed"; evaluation.completedAt = "2026-12-28T11:00:00.000Z"; }
      return Response.json(view(evaluation));
    }
    return new Response(null, { status: 405 });
  };
  const seed = (partial) => {
    counter += 1;
    const evaluation = { id: `ev-${counter}`, catalogVersion, status: "in_progress", createdAt: "2026-12-28T09:00:00.000Z", updatedAt: "2026-12-28T09:00:00.000Z", completedAt: null, perceptions: {}, answers: {}, ...partial };
    evaluations.set(evaluation.id, evaluation);
    return evaluation;
  };
  return { handler, evaluations, calls, flags, seed, writes: () => calls.filter((c) => c.method !== "GET") };
}

async function harness(check) {
  const window = new Window({ url: "http://127.0.0.1:5173/" });
  const previous = new Map();
  const define = (key, value) => {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  };
  for (const [key, value] of Object.entries({ window, document: window.document, navigator: window.navigator, HTMLElement: window.HTMLElement, Event: window.Event, IS_REACT_ACT_ENVIRONMENT: true })) define(key, value);
  const server = await createServer({ configFile: false, cacheDir: "node_modules/.vite-progress-sync-tests", optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom" });
  const { createRoot } = await import("react-dom/client");
  const host = window.document.createElement("div");
  window.document.body.appendChild(host);
  const root = createRoot(host);
  const realFetch = globalThis.fetch;
  try {
    const { useProgressSync } = await server.ssrLoadModule("/src/data/use-progress-sync.js");
    const scoring = await server.ssrLoadModule("/src/data/scoring.js");
    const api = fakeApi();
    globalThis.fetch = api.handler;
    const ctl = { applied: [] };
    function Probe({ enabled = true, catalogId = 7 }) {
      const [answers, setAnswers] = React.useState({});
      const [selfEval, setSelfEval] = React.useState(() => scoring.areas.map(() => 5));
      const apply = React.useCallback((restored) => { ctl.applied.push(restored); setAnswers(restored.answers); setSelfEval(restored.selfEval); }, []);
      const sync = useProgressSync({ enabled, catalogId, answers, selfEval, apply, debounceMs: 5 });
      Object.assign(ctl, { sync, answers, selfEval, setAnswers, setSelfEval });
      return React.createElement("p", { id: "status" }, sync.status);
    }
    const settle = async (ms = 40) => { for (let i = 0; i < 3; i += 1) await act(async () => { await wait(ms); }); };
    const mount = async (props) => { await act(async () => { root.render(React.createElement(Probe, props)); }); await settle(); };
    await check({ api, ctl, mount, settle, scoring, act });
  } finally {
    await act(async () => { root.unmount(); });
    await server.close();
    globalThis.fetch = realFetch;
    for (const [key, descriptor] of previous) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; }
    await window.happyDOM.close();
  }
}

test("sin evaluación en curso no crea nada hasta que hay cambios y luego guarda solo las diferencias", async () => {
  await harness(async ({ api, ctl, mount, settle, scoring, act: run }) => {
    await mount();
    assert.equal(ctl.sync.status, "idle");
    assert.deepEqual(api.writes(), [], "abrir la web no crea evaluaciones vacías");

    const [q1, q2] = scoring.questions;
    await run(async () => { ctl.setAnswers({ [q1.id]: scoring.optionsFor(q1)[0].value }); });
    await settle();
    assert.equal(api.writes().length, 2);
    assert.deepEqual(api.writes().map((c) => c.method), ["POST", "PATCH"]);
    assert.deepEqual(api.writes()[1].body, { answers: { [q1.id]: scoring.optionsFor(q1)[0].value } });
    assert.equal(ctl.sync.status, "saved");
    assert.ok(ctl.sync.evaluationId);

    await run(async () => { ctl.setAnswers({ ...ctl.answers, [q2.id]: scoring.optionsFor(q2)[0].value }); });
    await settle();
    assert.deepEqual(api.writes().at(-1).body, { answers: { [q2.id]: scoring.optionsFor(q2)[0].value } }, "solo la pregunta nueva");
    await run(async () => { ctl.setSelfEval(ctl.selfEval.map((v, i) => (i === 3 ? 9 : v))); });
    await settle();
    assert.deepEqual(api.writes().at(-1).body, { perceptions: { [scoring.areas[3].id]: 9 } });
    assert.equal(api.writes().filter((c) => c.method === "POST").length, 1, "una sola evaluación");

    await run(async () => { ctl.setAnswers({ [q2.id]: scoring.optionsFor(q2)[0].value }); });
    await settle();
    assert.deepEqual(api.writes().at(-1).body, { answers: { [q1.id]: null } }, "borrar una respuesta la elimina");
  });
});

test("agrupa varios cambios seguidos en un único guardado", async () => {
  await harness(async ({ api, ctl, mount, settle, scoring, act: run }) => {
    await mount();
    const [q1, q2, q3] = scoring.questions;
    await run(async () => {
      ctl.setAnswers({ [q1.id]: scoring.optionsFor(q1)[0].value });
      ctl.setAnswers({ [q1.id]: scoring.optionsFor(q1)[0].value, [q2.id]: scoring.optionsFor(q2)[0].value, [q3.id]: scoring.optionsFor(q3)[0].value });
    });
    await settle();
    assert.equal(api.writes().filter((c) => c.method === "PATCH").length, 1);
    assert.equal(Object.keys(api.writes().at(-1).body.answers).length, 3);
  });
});

test("retoma la evaluación en curso: restaura sus datos y sigue guardando en ella", async () => {
  await harness(async ({ api, ctl, mount, settle, scoring, act: run }) => {
    const [q1, q2] = scoring.questions;
    const existing = api.seed({ perceptions: { [scoring.areas[0].id]: 8 }, answers: { [q1.id]: scoring.optionsFor(q1)[0].value } });
    await mount();
    assert.equal(ctl.sync.evaluationId, existing.id);
    assert.deepEqual(ctl.answers, { [q1.id]: scoring.optionsFor(q1)[0].value });
    assert.equal(ctl.selfEval[0], 8);
    assert.deepEqual(api.writes(), [], "restaurar no escribe nada");

    await run(async () => { ctl.setAnswers({ ...ctl.answers, [q2.id]: scoring.optionsFor(q2)[0].value }); });
    await settle();
    assert.deepEqual(api.writes().map((c) => [c.method, c.url]), [["PATCH", `/api/v1/evaluations/${existing.id}`]]);
  });
});

test("una evaluación de otra versión del catálogo se restaura en local y se guarda como una nueva", async () => {
  await harness(async ({ api, ctl, mount, settle, scoring }) => {
    const [q1] = scoring.questions;
    const old = api.seed({ catalogVersion: 3, answers: { [q1.id]: scoring.optionsFor(q1)[0].value, REMOVED: "x" } });
    await mount({ catalogId: 7 });
    assert.deepEqual(ctl.answers, { [q1.id]: scoring.optionsFor(q1)[0].value });
    assert.notEqual(ctl.sync.evaluationId, old.id);
    await settle();
    assert.deepEqual(api.writes().map((c) => c.method), ["POST", "PATCH"], "se guarda como evaluación nueva con lo compatible");
    assert.equal(api.evaluations.get(old.id).answers.REMOVED, "x", "la antigua no se modifica");
  });
});

test("un fallo de guardado se muestra y se puede reintentar", async () => {
  await harness(async ({ api, ctl, mount, settle, scoring, act: run }) => {
    await mount();
    const [q1] = scoring.questions;
    api.flags.failPatch = true;
    await run(async () => { ctl.setAnswers({ [q1.id]: scoring.optionsFor(q1)[0].value }); });
    await settle();
    assert.equal(ctl.sync.status, "error");
    api.flags.failPatch = false;
    await run(async () => { await ctl.sync.retry(); });
    await settle();
    assert.equal(ctl.sync.status, "saved");
    assert.deepEqual([...api.evaluations.values()].map((e) => Object.keys(e.answers)), [[q1.id]]);
  });
});

test("un fallo al cargar deja el estado en error y reintentar vuelve a intentarlo", async () => {
  await harness(async ({ api, ctl, mount, settle, act: run }) => {
    api.flags.failList = true;
    await mount();
    assert.equal(ctl.sync.status, "error");
    api.flags.failList = false;
    await run(async () => { await ctl.sync.retry(); });
    await settle();
    assert.equal(ctl.sync.status, "idle");
  });
});

test("nueva evaluación vacía la pantalla y deja la anterior en el historial", async () => {
  await harness(async ({ api, ctl, mount, settle, scoring, act: run }) => {
    const [q1, q2] = scoring.questions;
    const existing = api.seed({ answers: { [q1.id]: scoring.optionsFor(q1)[0].value } });
    await mount();
    await run(async () => { await ctl.sync.newEvaluation(); });
    await settle();
    assert.deepEqual(ctl.answers, {});
    assert.equal(ctl.sync.evaluationId, null);
    assert.deepEqual(api.writes(), [], "no se crea hasta que haya cambios");
    await run(async () => { ctl.setAnswers({ [q2.id]: scoring.optionsFor(q2)[0].value }); });
    await settle();
    assert.deepEqual(api.writes().map((c) => c.method), ["POST", "PATCH"]);
    assert.deepEqual(Object.keys(api.evaluations.get(existing.id).answers), [q1.id], "la anterior queda intacta");
    assert.equal(api.evaluations.size, 2);
  });
});

test("nueva evaluación guarda antes los cambios pendientes de la actual", async () => {
  await harness(async ({ api, ctl, mount, scoring, act: run }) => {
    await mount();
    const [q1] = scoring.questions;
    await run(async () => { ctl.setAnswers({ [q1.id]: scoring.optionsFor(q1)[0].value }); });
    await run(async () => { await ctl.sync.newEvaluation(); });
    assert.equal([...api.evaluations.values()].length, 1);
    assert.deepEqual(Object.keys([...api.evaluations.values()][0].answers), [q1.id]);
  });
});

test("abrir una evaluación finalizada la deja en solo lectura y no se guardan cambios", async () => {
  await harness(async ({ api, ctl, mount, settle, scoring, act: run }) => {
    const [q1, q2] = scoring.questions;
    const done = api.seed({ status: "completed", completedAt: "2026-12-27T10:00:00.000Z", answers: { [q1.id]: scoring.optionsFor(q1)[0].value } });
    await mount();
    assert.equal(ctl.sync.evaluationId, null, "no se retoma una finalizada");
    await run(async () => { await ctl.sync.openEvaluation(done.id); });
    await settle();
    assert.equal(ctl.sync.readOnly, true);
    assert.deepEqual(ctl.answers, { [q1.id]: scoring.optionsFor(q1)[0].value });
    await run(async () => { ctl.setAnswers({ ...ctl.answers, [q2.id]: scoring.optionsFor(q2)[0].value }); });
    await settle();
    assert.deepEqual(api.writes(), []);
    await run(async () => { await ctl.sync.newEvaluation(); });
    assert.equal(ctl.sync.readOnly, false);
  });
});

test("finalizar guarda lo pendiente, marca la evaluación y la deja en solo lectura", async () => {
  await harness(async ({ api, ctl, mount, settle, scoring, act: run }) => {
    await mount();
    const [q1] = scoring.questions;
    await run(async () => { ctl.setAnswers({ [q1.id]: scoring.optionsFor(q1)[0].value }); });
    await run(async () => { await ctl.sync.complete(); });
    await settle();
    const [saved] = [...api.evaluations.values()];
    assert.equal(saved.status, "completed");
    assert.deepEqual(Object.keys(saved.answers), [q1.id]);
    assert.equal(ctl.sync.readOnly, true);
    assert.equal(ctl.sync.status, "saved");
  });
});

test("sin sesión (enabled=false) no se hace ninguna llamada", async () => {
  await harness(async ({ api, ctl, mount, settle, scoring, act: run }) => {
    await mount({ enabled: false });
    assert.equal(ctl.sync.status, "off");
    await run(async () => { ctl.setAnswers({ [scoring.questions[0].id]: scoring.optionsFor(scoring.questions[0])[0].value }); });
    await settle();
    assert.deepEqual(api.calls, []);
  });
});

const answerTo = (scoring, index) => ({ [scoring.questions[index].id]: scoring.optionsFor(scoring.questions[index])[0].value });

test("abrir otra evaluación tras un guardado fallido pide confirmación y, al cancelar, no cambia nada", async () => {
  await harness(async ({ api, ctl, mount, settle, scoring, act: run }) => {
    const other = api.seed({ status: "completed", answers: answerTo(scoring, 1) });
    const current = api.seed({});
    await mount();
    api.flags.failPatch = true;
    await run(async () => { ctl.setAnswers(answerTo(scoring, 0)); });
    await settle();
    assert.equal(ctl.sync.status, "error");

    let asked = 0;
    let opened;
    const open = (accept) => run(async () => { opened = await ctl.sync.openEvaluation(other.id, { confirmLoss: () => { asked += 1; return accept; } }); });
    await open(false);
    assert.equal(asked, 1);
    assert.equal(opened, false);
    assert.deepEqual(ctl.answers, answerTo(scoring, 0));
    assert.equal(ctl.sync.evaluationId, current.id);

    api.flags.failPatch = false;
    await open(false);
    assert.equal(asked, 1, "si se guarda al salir, no se pregunta");
    assert.equal(opened, true);
    assert.deepEqual(ctl.answers, answerTo(scoring, 1));
    assert.deepEqual(api.evaluations.get(current.id).answers, answerTo(scoring, 0));
  });
});

test("nueva evaluación o abrir una guardan los cambios aunque el historial no hubiera cargado", async () => {
  for (const start of ["new", "open"]) {
    await harness(async ({ api, ctl, mount, settle, scoring, act: run }) => {
      const existing = api.seed({ answers: answerTo(scoring, 1) });
      api.flags.failList = true;
      await mount();
      assert.equal(ctl.sync.status, "error");

      await run(async () => { await (start === "new" ? ctl.sync.newEvaluation() : ctl.sync.openEvaluation(existing.id)); });
      assert.equal(ctl.sync.status, "idle");
      await run(async () => { ctl.setAnswers({ ...ctl.answers, ...answerTo(scoring, 0) }); });
      await settle();
      assert.equal(ctl.sync.status, "saved", start);
      const expected = start === "new" ? answerTo(scoring, 0) : { ...answerTo(scoring, 1), ...answerTo(scoring, 0) };
      assert.deepEqual(api.evaluations.get(ctl.sync.evaluationId).answers, expected);
      assert.equal(api.evaluations.size, start === "new" ? 2 : 1);
    });
  }
});

test("reintentar tras no cargar el historial conserva lo respondido mientras tanto", async () => {
  await harness(async ({ api, ctl, mount, settle, scoring, act: run }) => {
    const existing = api.seed({ answers: answerTo(scoring, 1) });
    api.flags.failList = true;
    await mount();
    await run(async () => { ctl.setAnswers(answerTo(scoring, 0)); });
    await settle();
    api.flags.failList = false;
    await run(async () => { await ctl.sync.retry(); });
    await settle();
    assert.deepEqual(ctl.answers, answerTo(scoring, 0));
    assert.equal(ctl.sync.status, "saved");
    assert.deepEqual(api.evaluations.get(ctl.sync.evaluationId).answers, answerTo(scoring, 0));
    assert.deepEqual(existing.answers, answerTo(scoring, 1), "la que estaba en curso sigue intacta en el historial");
  });
});

test("abrir una evaluación con el guardado desactivado no empieza a guardar", async () => {
  await harness(async ({ api, ctl, mount, settle, scoring, act: run }) => {
    const existing = api.seed({ answers: answerTo(scoring, 1) });
    await mount({ enabled: false });
    await run(async () => { await ctl.sync.openEvaluation(existing.id); });
    assert.equal(ctl.sync.status, "off");
    await run(async () => { ctl.setAnswers(answerTo(scoring, 0)); });
    await settle();
    assert.deepEqual(api.writes(), []);
  });
});
