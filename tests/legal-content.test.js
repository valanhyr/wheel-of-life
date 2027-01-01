import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { pages } = JSON.parse(readFileSync(new URL("../src/data/legal-pages.json", import.meta.url), "utf8"));
const textOf = (slug) => [pages[slug].intro, ...pages[slug].sections.flatMap((s) => [s.heading, s.content])].join("\n");

test("Cookies no anuncia analítica opcional ni un banner que no existen", () => {
  const text = textOf("cookies");
  assert.doesNotMatch(text, /banner|cookies opcionales/i);
  assert.match(text, /No usamos cookies de análisis/);
  assert.match(text, /wol-frontdesk-columns/);
});

test("Privacidad declara la cuenta, las respuestas guardadas, el contacto y los derechos", () => {
  const text = textOf("privacidad");
  for (const fact of [/identificador de usuario/, /Google/, /Cloudflare/, /guardamos en tu cuenta/, /salud/, /bienestar emocional/, /situación económica/, /asunto y el mensaje/, /consentimiento explícito/, /no está cifrado/, /retirar tu consentimiento/, /Agencia Española de Protección de Datos/]) {
    assert.match(text, fact);
  }
});

test("Aviso legal identifica al titular y declara la afiliación de Amazon", () => {
  const text = textOf("aviso-legal");
  assert.match(text, /El titular de este sitio web es/);
  assert.match(text, /afiliados de Amazon/);
});

// `todo` muestra el fallo sin romper la suite. Quitarlo cuando la propietaria haya completado los datos.
test("no quedan huecos [PENDIENTE: …] antes de publicar", { todo: "faltan datos de la propietaria y de wol-api" }, () => {
  const gaps = JSON.stringify(pages).match(/\[PENDIENTE: [^\]]+\]/g) ?? [];
  assert.deepEqual(gaps, []);
});
