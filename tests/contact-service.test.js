import test from "node:test";
import assert from "node:assert/strict";
import { sendContactMessage, isContactDataValid, getContactValidationErrors } from "../src/services/contactService.js";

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

test("sendContactMessage rechaza respuesta no OK", async () => {
  const fakeFetch = async () => new Response(JSON.stringify({ ok: false, message: "Error del servidor" }), { status: 500 });

  await assert.rejects(() => sendContactMessage(validData, { fetchImpl: fakeFetch }), /500/);
});

test("sendContactMessage rechaza respuesta sin JSON válido", async () => {
  const fakeFetch = async () => new Response("no es json", { status: 200 });

  await assert.rejects(() => sendContactMessage(validData, { fetchImpl: fakeFetch }));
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
