import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fetchFooterContent, validateFooterContent } from "../src/services/footerService.js";

const valid = () => ({
  brand: { title: "Rueda de la Vida", subtitle: "Medir, comparar" },
  social: [{ id: "instagram", label: "Instagram", url: "https://instagram.com/x" }],
  links: [{ label: "Contacto", url: "/contacto" }],
  resources: { disclosure: "Enlaces de afiliado", items: [{ label: "Libro", url: "https://www.amazon.es/dp/1" }] },
  legal: [{ label: "Privacidad", url: "/privacidad" }],
  copyright: "© 2026",
});
const respond = (body, ok = true) => async () => ({ ok, status: ok ? 200 : 500, json: async () => body });

test("fetchFooterContent returns validated content from the assets url", async () => {
  let requested;
  const content = await fetchFooterContent({ fetchImpl: async (url) => { requested = url; return respond(valid())(); } });
  assert.equal(requested, "/assets/footer.json");
  assert.equal(content.brand.title, "Rueda de la Vida");
});

test("fetchFooterContent rejects a non-ok response", async () => {
  await assert.rejects(fetchFooterContent({ fetchImpl: respond({}, false) }));
});

test("validateFooterContent rejects missing brand title", () => {
  const data = valid();
  delete data.brand.title;
  assert.throws(() => validateFooterContent(data));
});

test("validateFooterContent rejects javascript: urls", () => {
  const data = valid();
  data.links[0].url = "javascript:alert(1)";
  assert.throws(() => validateFooterContent(data));
});

test("validateFooterContent drops unknown social ids and accepts empty arrays", () => {
  const data = valid();
  data.social.push({ id: "myspace", label: "Myspace", url: "https://myspace.com" });
  data.links = [];
  data.legal = [];
  data.resources.items = [];
  const content = validateFooterContent(data);
  assert.deepEqual(content.social.map((s) => s.id), ["instagram"]);
  assert.deepEqual(content.links, []);
});

test("the shipped public/assets/footer.json is valid", () => {
  const data = JSON.parse(readFileSync(new URL("../public/assets/footer.json", import.meta.url), "utf8"));
  assert.doesNotThrow(() => validateFooterContent(data));
});
