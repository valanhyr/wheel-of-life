import test from "node:test";
import assert from "node:assert/strict";
import { CONTACT_ERROR_MESSAGE, sendContactMessage, isContactDataValid, getContactValidationErrors } from "../src/services/contactService.js";

const validData = { name: "Ana", email: "ana@test.com", subject: "Consulta", message: "Hola, necesito información.", acceptPrivacy: true };

test("sendContactMessage envía POST JSON y devuelve { ok, message }", async () => {
  const captured = {};
  const fakeFetch = async (url, opts) => {
    captured.url = url;
    captured.opts = opts;
    return new Response(JSON.stringify({ ok: true, message: "Mensaje enviado" }), { status: 200, headers: { "content-type": "application/json" } });
  };

  const result = await sendContactMessage(validData, { fetchImpl: fakeFetch });
  assert.equal(result.ok, true);
  assert.equal(result.message, "Mensaje enviado");
  assert.equal(captured.opts.method, "POST");
  assert.equal(captured.opts.headers["Content-Type"], "application/json");
  assert.match(captured.opts.body, /ana@test.com/);
});

test("sendContactMessage da un error genérico con el código de estado y sin el cuerpo", async () => {
  const fakeFetch = async () => new Response("detalle interno", { status: 500 });

  await assert.rejects(() => sendContactMessage(validData, { fetchImpl: fakeFetch }), (error) => {
    assert.equal(error.message, CONTACT_ERROR_MESSAGE);
    assert.equal(error.status, 500);
    assert.doesNotMatch(JSON.stringify({ ...error, cause: String(error.cause) }), /detalle interno/);
    return true;
  });
});

test("sendContactMessage oculta los fallos de red y las respuestas sin JSON válido", async () => {
  const offline = async () => { throw new TypeError("Failed to fetch"); };
  const notJson = async () => new Response("no es json", { status: 200 });

  await assert.rejects(() => sendContactMessage(validData, { fetchImpl: offline }), { message: CONTACT_ERROR_MESSAGE });
  await assert.rejects(() => sendContactMessage(validData, { fetchImpl: notJson }), { message: CONTACT_ERROR_MESSAGE });
});

test("sendContactMessage rechaza datos incompletos sin llamar a fetch", async () => {
  let fetchCalled = false;
  const fakeFetch = async () => { fetchCalled = true; return new Response(); };

  await assert.rejects(() => sendContactMessage({ name: "Ana" }, { fetchImpl: fakeFetch }));
  assert.equal(fetchCalled, false);
});

test("isContactDataValid y getContactValidationErrors funcionan", () => {
  assert.equal(isContactDataValid(validData), true);
  assert.equal(isContactDataValid({ name: "Ana" }), false);
  assert.ok(getContactValidationErrors({ name: "Ana" }).length > 0);
});
