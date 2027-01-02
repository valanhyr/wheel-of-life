import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { pages } = JSON.parse(readFileSync(new URL("../src/data/legal-pages.json", import.meta.url), "utf8"));
const textOf = (slug) => [pages[slug].intro, ...pages[slug].sections.flatMap((s) => [s.heading, s.content])].join("\n");

test("Cookies no anuncia analítica opcional ni un banner que no existen", () => {
  const text = textOf("cookies");
  assert.doesNotMatch(text, /banner|cookies opcionales/i);
  assert.match(text, /No usamos cookies de análisis/);
  for (const name of [/wol-finance-trial/, /wol-frontdesk-columns/, /__Host-wol_oauth/, /__Host-wol_session/]) assert.match(text, name);
});

test("Privacidad declara la cuenta, las respuestas guardadas, el contacto y los derechos", () => {
  const text = textOf("privacidad");
  for (const fact of [/identificador de tu cuenta de Google/, /Google/, /Cloudflare/, /guardamos en tu cuenta/, /salud/, /bienestar emocional/, /situación económica/, /asunto y el mensaje/, /consentimiento explícito/, /no está cifrado/, /sin registro/, /solo en el navegador de tu dispositivo/, /retirar tu consentimiento/, /menos de 18 años/, /2 años sin actividad/, /Retirar permiso y borrar respuestas/, /Agencia Española de Protección de Datos/]) {
    assert.match(text, fact);
  }
});

test("Aviso legal identifica al titular y declara la afiliación de Amazon", () => {
  const text = textOf("aviso-legal");
  assert.match(text, /El titular de este sitio web es/);
  assert.match(text, /afiliados de Amazon/);
  assert.match(text, /al menos 18 años/);
});

// `todo` muestra el fallo sin romper la suite. Quitarlo cuando la propietaria haya completado los datos.
test("no quedan huecos [PENDIENTE: …] antes de publicar", { todo: "faltan datos de la propietaria y de Cloudflare" }, () => {
  const gaps = JSON.stringify(pages).match(/\[PENDIENTE: [^\]]+\]/g) ?? [];
  assert.deepEqual(gaps, []);
});
