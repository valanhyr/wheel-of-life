import test from "node:test";
import assert from "node:assert/strict";
import { act } from "react";
import { CONSENT_VERSION, grantConsent, loadConsent, withdrawConsent } from "../src/data/consent-client.js";
import { api, evaluation, run } from "./helpers/signed-in-app.js";

const ACCEPT = "Acepto que se guarden mis respuestas";
const DECLINE = "Continuar sin guardar";
const WITHDRAW = "Retirar permiso y borrar respuestas";
const evaluationCalls = (server) => server.calls.filter((c) => c.url.startsWith("/api/v1/evaluations"));

const confirmAge = async (host) => { await act(async () => { host.querySelector('.consent input[type="checkbox"]').click(); }); };
const accept = async ({ host, click }) => { await confirmAge(host); await click(ACCEPT); };

/** Responde la primera pregunta de un área desde la rueda. */
async function answerFirst({ host, click, settle }) {
  const press = async (element) => { await act(async () => { element.dispatchEvent(new window.MouseEvent("click", { bubbles: true })); }); await settle(); };
  await press(host.querySelector('[aria-label="Comenzar cuestionario de Salud"]'));
  await click("Comenzar");
  await click("Continuar a las preguntas");
  await press(host.querySelector(".scale__input"));
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 900)); });
  await settle();
}

test("el cliente solo da por bueno un permiso de la versión actual y falla ante respuestas raras", async () => {
  const reply = (body, status = 200) => async () => Response.json(body, { status });
  const granted = { consent: { version: CONSENT_VERSION, grantedAt: "2027-01-01T10:00:00.000Z" }, savedEvaluations: 2 };
  assert.deepEqual(await loadConsent(reply(granted)), { granted: true, saved: 2 });
  assert.deepEqual(await loadConsent(reply({ consent: { version: "2020-01-01" }, savedEvaluations: 0 })), { granted: false, saved: 0 });
  assert.deepEqual(await loadConsent(reply({ consent: null, savedEvaluations: 1 })), { granted: false, saved: 1 });
  await assert.rejects(loadConsent(reply({ error: "Not found" }, 404)));
  await assert.rejects(loadConsent(async () => new Response("<html>")));
  await assert.rejects(withdrawConsent(reply({}, 500)));
  let sent;
  await grantConsent(async (url, options) => { sent = { url, ...options }; return Response.json(granted); });
  assert.equal(sent.method, "PUT");
  assert.deepEqual(JSON.parse(sent.body), { version: CONSENT_VERSION });
});

test("sin permiso pregunta antes de leer o guardar nada y al aceptar retoma lo guardado", async () => {
  await run(async ({ host, mount, click, setFetch }) => {
    const server = api({ evaluations: [evaluation()], consent: null });
    setFetch(server.handler);
    await mount();
    assert.match(host.textContent, /¿Guardamos tus respuestas en tu cuenta\?/);
    assert.match(host.textContent, /salud/);
    assert.match(host.textContent, /2 años sin actividad/);
    assert.match(host.textContent, /Ya tienes respuestas guardadas/);
    assert.ok(host.querySelector('.consent a[href="/privacidad"]'));
    assert.deepEqual(evaluationCalls(server), []);

    await accept({ host, click });
    assert.deepEqual(server.writes().map((c) => [c.method, c.url, c.body]), [["PUT", "/api/v1/consent", { version: CONSENT_VERSION }]]);
    assert.match(host.textContent, /Los cambios se guardan automáticamente/);
    await click("Mis evaluaciones");
    assert.match(host.textContent, /Abierta ahora/);
  });
});

test("no se puede aceptar sin confirmar que se tienen 18 años o más", async () => {
  await run(async ({ host, mount, click, setFetch }) => {
    const server = api({ consent: null });
    setFetch(server.handler);
    await mount();
    const checkbox = host.querySelector('.consent input[type="checkbox"]');
    assert.equal(checkbox.checked, false, "no viene marcada");
    assert.match(checkbox.closest("label").textContent, /Tengo 18 años o más/);
    await click(ACCEPT);
    assert.match(host.querySelector('.consent [role="alert"]').textContent, /18 años o más/);
    assert.deepEqual(server.writes(), []);

    await confirmAge(host);
    assert.equal(host.querySelector('.consent [role="alert"]'), null);
    await click(ACCEPT);
    assert.deepEqual(server.writes().map((c) => [c.method, c.url]), [["PUT", "/api/v1/consent"]]);
  });
});

test("un permiso de otra versión del texto no vale", async () => {
  await run(async ({ host, mount, setFetch }) => {
    const server = api({ consent: "2020-01-01" });
    setFetch(server.handler);
    await mount();
    assert.match(host.textContent, /¿Guardamos tus respuestas/);
    assert.doesNotMatch(host.textContent, /Ya tienes respuestas guardadas/);
  });
});

test("continuar sin guardar permite responder; al aceptar después se guarda como evaluación nueva", async () => {
  await run(async ({ host, mount, click, settle, setFetch }) => {
    const server = api({ evaluations: [evaluation({ answers: { SAL_HAB_02: "a_menudo" } })], consent: null });
    setFetch(server.handler);
    await mount();
    await click(DECLINE);
    await answerFirst({ host, click, settle });
    assert.ok(host.querySelector(".scale__input:checked") ?? [...host.querySelectorAll(".scale__input")].some((i) => i.checked));
    assert.match(host.textContent, /no se guarda en tu cuenta/);
    assert.deepEqual(server.writes(), []);
    assert.deepEqual(evaluationCalls(server), []);

    await click("Guardar en mi cuenta");
    await accept({ host, click });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 900)); });
    await settle();
    assert.equal(server.evaluations.length, 2, "la anterior sigue en el historial");
    assert.equal(Object.keys(server.evaluations[0].answers).length, 1);
    assert.deepEqual(server.evaluations[1].answers, { SAL_HAB_02: "a_menudo" }, "la anterior no cambia");
    assert.match(host.textContent, /Progreso guardado/);
  });
});

test("retirar el permiso pide confirmación, borra lo guardado y deja de guardar", async () => {
  await run(async ({ host, mount, click, settle, setFetch }) => {
    const server = api({ evaluations: [evaluation()] });
    setFetch(server.handler);
    await mount();
    const openMenu = async () => { await act(async () => { host.querySelector(".account__toggle").dispatchEvent(new window.MouseEvent("click", { bubbles: true })); }); };
    await openMenu();
    window.confirm = () => false;
    await click(WITHDRAW);
    assert.deepEqual(server.writes(), []);

    window.confirm = () => true;
    await openMenu();
    await click(WITHDRAW);
    assert.deepEqual(server.writes().map((c) => [c.method, c.url]), [["DELETE", "/api/v1/consent"]]);
    assert.match(host.textContent, /Hemos borrado tus respuestas guardadas/);
    await click(DECLINE);
    await answerFirst({ host, click, settle });
    assert.equal(server.writes().length, 1);
    assert.match(host.textContent, /1 de \d+ respondidas/, "las respuestas anteriores ya no están en la pantalla");
  });
});

test("desde la pantalla se pueden borrar las respuestas anteriores sin aceptar", async () => {
  await run(async ({ host, mount, click, setFetch }) => {
    const server = api({ evaluations: [evaluation()], consent: null });
    setFetch(server.handler);
    await mount();
    await click("Borrar las respuestas guardadas");
    assert.equal(server.evaluations.length, 0);
    assert.doesNotMatch(host.textContent, /Ya tienes respuestas guardadas/);
    assert.match(host.textContent, /¿Guardamos tus respuestas/);
  });
});

test("si no se puede comprobar o registrar el permiso no se guarda nada", async () => {
  await run(async ({ host, mount, click, setFetch }) => {
    const server = api({ evaluations: [evaluation()], consent: null });
    setFetch(server.handler);
    server.state.consentStatus = 404;
    await mount();
    assert.match(host.textContent, /No se pudo comprobar tu permiso/);
    assert.deepEqual(evaluationCalls(server), []);

    server.state.consentStatus = 200;
    await click("Reintentar");
    server.state.consentStatus = 500;
    await accept({ host, click });
    assert.match(host.textContent, /No se pudo registrar tu permiso/);
    assert.deepEqual(evaluationCalls(server), []);
    await click(DECLINE);
    assert.match(host.textContent, /Cómo usar la rueda/);
  });
});

test("si entra otra cuenta en la misma pestaña no hereda el permiso ni las respuestas", async () => {
  await run(async ({ host, mount, click, settle, setFetch }) => {
    const server = api({ consent: null });
    setFetch(server.handler);
    await mount();
    await click(DECLINE);
    await answerFirst({ host, click, settle });
    server.state.user = { id: "u2", email: "bea@example.com" };
    await act(async () => { document.dispatchEvent(new window.Event("visibilitychange")); });
    await settle();
    assert.match(host.textContent, /¿Guardamos tus respuestas/);
    await accept({ host, click });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 900)); });
    await settle();
    assert.deepEqual(evaluationCalls(server).map((c) => c.method), ["GET"], "no se guarda lo de la cuenta anterior");
  });
});
