import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("the slogan is measure, prioritise and act everywhere it appears", () => {
  assert.match(read("src/AppHeader.jsx"), /Medir · Priorizar · Actuar/);
  assert.equal(JSON.parse(read("public/assets/footer.json")).brand.subtitle, "Medir, priorizar y actuar");
  assert.match(read("index.html"), /diagnóstico personal: medir, priorizar y actuar\./);
  assert.match(read("src/Welcome.jsx"), /Mide, prioriza y actúa en las áreas que más importan\./);
});
