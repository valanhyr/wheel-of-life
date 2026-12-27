import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
const block = css.slice(css.indexOf("/* Frontdesk"));

test("el frontdesk usa el tema claro: nunca texto oscuro sobre fondo oscuro", () => {
  assert.ok(block.length > 500, "debe existir el bloque de estilos del frontdesk");
  assert.doesNotMatch(block, /color-scheme:\s*dark/);
  assert.doesNotMatch(block, /#(0[0-9a-f]|1[0-9a-f])[0-9a-f]{4}\b/i, "sin fondos oscuros fijos");
  assert.match(block, /--ff-ink:\s*var\(--niebla-ink/);
  assert.match(block, /--ff-field:\s*var\(--niebla-hi/);
  assert.match(block, /color-scheme:\s*light/);
});

test("los controles fijan a la vez fondo claro y texto oscuro", () => {
  const controls = block.slice(block.indexOf('article.frontdesk input[type="text"]'));
  const rule = controls.slice(0, controls.indexOf("}"));
  assert.match(rule, /background:\s*var\(--ff-field\)/);
  assert.match(rule, /color:\s*var\(--ff-ink\)/);
  assert.match(block, /\.frontdesk__table th \{[^}]*background:\s*var\(--ff-head\)[^}]*color:\s*var\(--ff-ink\)/);
  assert.match(block, /\.frontdesk__columns-list \{[^}]*background:\s*var\(--ff-field\)[^}]*color:\s*var\(--ff-ink\)/);
});

test("el frontdesk ocupa todo el ancho y el menú lateral queda a la izquierda con el ancho mínimo", () => {
  assert.match(block, /article\.frontdesk \{[^}]*width:\s*100%/);
  assert.match(block, /\.frontdesk__layout \{[^}]*grid-template-columns:\s*max-content minmax\(0, 1fr\)/);
});
