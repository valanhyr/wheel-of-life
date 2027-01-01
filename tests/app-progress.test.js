import test from "node:test";
import assert from "node:assert/strict";
import { api, evaluation, run } from "./helpers/signed-in-app.js";

test("al iniciar sesión carga el catálogo, retoma la evaluación en curso y muestra el historial", async () => {
  await run(async ({ host, mount, click, setFetch }) => {
    const server = api({ evaluations: [evaluation(), evaluation({ id: "ev-0", status: "completed", completedAt: "2026-12-20T10:00:00.000Z", createdAt: "2026-12-20T09:00:00.000Z", answers: {} })] });
    setFetch(server.handler);
    await mount();
    assert.doesNotMatch(host.textContent, /Cargando cuestionario/);
    assert.match(host.textContent, /Los cambios se guardan automáticamente/);
    assert.deepEqual(server.writes(), [], "retomar no escribe nada");

    await click("Mis evaluaciones");
    assert.match(host.textContent, /1 de 216 respuestas/);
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
