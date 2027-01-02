import test from "node:test";
import assert from "node:assert/strict";
import { act } from "react";
import { api, evaluation, run, wait } from "./helpers/signed-in-app.js";

test("al iniciar sesión carga el catálogo, retoma la evaluación en curso y muestra el historial", async () => {
  await run(async ({ host, mount, click, setFetch }) => {
    const server = api({ evaluations: [evaluation(), evaluation({ id: "ev-0", status: "completed", completedAt: "2026-12-20T10:00:00.000Z", createdAt: "2026-12-20T09:00:00.000Z", answers: {} })] });
    setFetch(server.handler);
    await mount();
    assert.doesNotMatch(host.textContent, /Cargando cuestionario/);
    assert.match(host.textContent, /Los cambios se guardan automáticamente/);
    assert.deepEqual(server.writes(), [], "retomar no escribe nada");

    await click("Mis evaluaciones");
    assert.match(host.textContent, /1 respuesta guardada/);
    assert.match(host.textContent, /Abierta ahora/);
    assert.match(host.textContent, /Finalizada/);

    await click("Volver");
    assert.doesNotMatch(host.textContent, /Mis evaluaciones\s*Cargando/);
    await click("Nueva evaluación");
    assert.deepEqual(server.writes(), [], "una evaluación nueva no se crea hasta que hay cambios");
    await click("Mis evaluaciones");
    assert.doesNotMatch(host.textContent, /Abierta ahora/, "la evaluación anterior ya no es la actual");
  });
});

test("si el catálogo de la API falla se usa la copia local y el progreso no se guarda en la cuenta", async () => {
  await run(async ({ host, mount, setFetch }) => {
    const server = api({ evaluations: [evaluation()], catalogStatus: 503 });
    setFetch(server.handler);
    await mount();
    assert.match(host.textContent, /se usa la copia local/);
    assert.match(host.textContent, /no se guarda en tu cuenta/);
    assert.equal(server.calls.some((c) => c.url.startsWith("/api/v1/evaluations")), false);
  });
});

test("una evaluación finalizada se abre en solo lectura", async () => {
  await run(async ({ host, mount, click, setFetch }) => {
    const done = evaluation({ id: "ev-9", status: "completed", completedAt: "2026-12-21T10:00:00.000Z" });
    const server = api({ evaluations: [done] });
    setFetch(server.handler);
    await mount();
    assert.doesNotMatch(host.textContent, /solo lectura|finalizada: los cambios/i, "no se retoma una finalizada");
    await click("Mis evaluaciones");
    await click("Ver resultados");
    assert.match(host.textContent, /evaluación finalizada: los cambios no se guardan/i);
    assert.deepEqual(server.writes(), []);
  });
});

test("el recorrido Esencial cuenta solo respuestas core y conserva las extended guardadas", async () => {
  await run(async ({ host, mount, click, settle, setFetch, scoring }) => {
    const core = scoring.questionsForTier("core", "salud");
    const answers = Object.fromEntries(core.slice(0, 11).map((q) => [q.id, scoring.optionsFor(q).at(-1).value]));
    const server = api({ evaluations: [evaluation({ answers: { ...answers, SAL_HAB_01: "a_menudo" } })] });
    setFetch(async (url, options = {}) => {
      if (options.method === "PATCH") { await server.handler(url, options); return Response.json({}); }
      return server.handler(url, options);
    });
    await mount();
    const label = host.querySelector('[aria-label="Comenzar cuestionario de Salud"]');
    await act(async () => { label.dispatchEvent(new window.MouseEvent("click", { bubbles: true })); });
    await settle();
    assert.match(host.textContent, /11 de 96 respondidas/);
    assert.match(host.textContent, /12\/12/, "abre la única pregunta core pendiente");

    const inputs = host.querySelectorAll(".scale__input");
    await act(async () => { inputs[inputs.length - 1].click(); });
    await act(async () => { await wait(900); });
    await settle();
    assert.match(host.textContent, /12 de 96 respondidas/);
    const [write] = server.writes();
    assert.deepEqual(Object.keys(write.body.answers), [core[11].id], "solo se guarda la respuesta nueva");

    await click("Ver resumen");
    assert.match(host.textContent, /Una acción para empezar/);
    assert.match(host.textContent, /Progreso guardado/);
  });
});
