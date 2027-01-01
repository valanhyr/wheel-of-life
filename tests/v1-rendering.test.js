import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { areas, areaScores, detailedResult, guidanceFor, optionsFor, questions, questionsForTier, scoreAnswer } from "../src/data/scoring.js";

const resources = JSON.parse(readFileSync(new URL("../src/data/area-resources.json", import.meta.url), "utf8"));
const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));
const count = (html, pattern) => (html.match(pattern) ?? []).length;
// Todo el banco respondido: así se comprueba que lo extended no aparece aunque esté guardado.
const answers = Object.fromEntries(questions.map((q) => [q.id, optionsFor(q).at(-1).value]));

async function withApp(check) {
  const server = await createServer({ configFile: false, cacheDir: "node_modules/.vite-v1-rendering-tests", optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom" });
  try { await check(await server.ssrLoadModule("/src/App.jsx")); } finally { await server.close(); }
}

test("cada área recorre solo sus 12 preguntas core", async () => {
  await withApp(({ Quiz }) => {
    for (const [areaIndex, area] of areas.entries()) {
      for (const [qIndex, question] of questionsForTier("core", area.id).entries()) {
        const html = render(Quiz, { areaIndex, qIndex, answers, setQIndex() {}, onAnswer() {}, onDone() {} });
        assert.ok(html.includes(`name="${question.id}"`), question.id);
        assert.ok(html.includes(`${qIndex + 1}/12`));
        assert.ok(html.includes(qIndex === 11 ? "Ver resumen" : "Siguiente"));
      }
    }
  });
});

test("el resultado Esencial muestra foco, una acción y libros, sin lecturas del cuestionario extendido", async () => {
  await withApp(({ SectionSummary }) => {
    const scores = areaScores(answers, "core");
    for (const [index, area] of areas.entries()) {
      const html = render(SectionSummary, { area, score: scores[index], perception: 5, answers, onBack() {} });
      for (const text of [...area.dimensions, "Primer foco:", "Una acción para empezar", "Percepción vs resultado", "Brecha"]) assert.ok(html.includes(text), `${area.id}: ${text}`);
      for (const text of ["Señales provisionales", "Tu contexto y prioridades", "Prioridad de esta área", "Tu preocupación principal"]) assert.ok(!html.includes(text), `${area.id}: ${text}`);
      assert.equal(count(html, /data-action/g), 1);
      assert.equal(count(html, /data-book/g), resources[area.id]?.length ?? 0);
      assert.equal(html.includes("Rutas para avanzar"), area.id === "finanzas", "solo Finanzas tiene rutas con recursos");
      assert.ok(!html.includes("NaN"));
    }
  });
});

test("un área incompleta no muestra foco, acción ni libros", async () => {
  await withApp(({ SectionSummary }) => {
    const html = render(SectionSummary, { area: areas[0], score: null, perception: 5, answers: { SAL_HAB_02: answers.SAL_HAB_02 }, onBack() {} });
    assert.ok(html.includes("Completa las 12 preguntas puntuables de Salud"));
    for (const text of ["Primer foco:", "data-action", "data-book"]) assert.ok(!html.includes(text), text);
  });
});

test("una nota entre dos bandas de la guía recibe la acción de la banda a la que redondea", async () => {
  // Los niveles de la guía tienen un decimal: 5,96 no está en ninguno y antes caía en «mantener».
  const area = areas.find(({ id }) => id === "trabajo");
  const core = questionsForTier("core", area.id);
  const extremes = (q) => { const sorted = [...optionsFor(q)].sort((a, b) => scoreAnswer(q, a.value) - scoreAnswer(q, b.value)); return sorted; };
  let between;
  search: for (let seed = 0; seed < 20000; seed += 1) {
    const candidate = Object.fromEntries(core.map((q, i) => { const o = extremes(q); return [q.id, o[(seed * (i * 7 + 3) + (seed >> i)) % o.length].value]; }));
    const { score } = detailedResult(area.id, candidate, 5, "core");
    if (score > 2.9 && score < 2.95) { between = { candidate, score }; break search; }
  }
  assert.ok(between, "hace falta un caso entre 2,9 y 3");
  await withApp(({ SectionSummary }) => {
    const html = render(SectionSummary, { area, score: between.score, perception: 5, answers: between.candidate, onBack() {} });
    assert.ok(html.includes(guidanceFor(area.id, 2.9).actions[0]));
  });
});

test("las pantallas de entrada anuncian 12 preguntas y ninguna de contexto", async () => {
  await withApp(({ SectionIntro, WheelInstructions }) => {
    const intro = render(SectionIntro, { area: areas[0], onStart() {} });
    const instructions = render(WheelInstructions, {});
    for (const html of [intro, instructions]) {
      assert.ok(html.includes("12 preguntas"));
      assert.doesNotMatch(html, /contexto|\b2[278]\b/);
    }
  });
});

test("el ranking muestra como máximo tres prioridades", async () => {
  await withApp(({ PriorityRanking }) => {
    const ranking = (scores) => render(PriorityRanking, { selfEval: areas.map(() => 5), scores });
    const html = ranking([9, 2, 8, 3, 7, 1, 6, 5]);
    assert.equal(count(html, /class="ranking__item"/g), 3);
    assert.deepEqual([5, 1, 3].map((i) => html.includes(areas[i].name)), [true, true, true]);
    assert.equal(count(ranking(areas.map((_, i) => (i === 0 ? 4 : null))), /class="ranking__item"/g), 1);
  });
});

test("cada área salvo Finanzas, que tiene sus rutas, ofrece dos o tres libros con enlace https y fecha de revisión", () => {
  assert.deepEqual([...Object.keys(resources), "finanzas"].sort(), areas.map(({ id }) => id).sort());
  const books = Object.values(resources).flat();
  for (const list of Object.values(resources)) assert.ok(list.length >= 2 && list.length <= 3);
  assert.equal(new Set(books.map(({ url }) => url)).size, books.length);
  for (const book of books) {
    assert.ok(book.title && book.author && book.description && book.provider);
    assert.match(book.url, /^https:\/\//);
    assert.match(book.reviewedAt, /^\d{4}-\d{2}-\d{2}$/);
  }
});
