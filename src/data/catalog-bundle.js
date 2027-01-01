import data from "./questions.json" with { type: "json" };
import guidance from "./actions.json" with { type: "json" };
import responseScales from "./response-scales.json" with { type: "json" };
import financeCatalog from "./finance-results.json" with { type: "json" };
import financeRules from "./finance-rules.json" with { type: "json" };
import workCatalog from "./work-results.json" with { type: "json" };
import workRules from "./work-rules.json" with { type: "json" };
import financeResources from "./finance-resources.json" with { type: "json" };
import { additionalAreas } from "./additional-areas.js";

/*
 * Un "catálogo" es todo el contenido que lee el cálculo y la interfaz:
 * {
 *   document: { areas, questions, scales, thresholds },
 *   responseScales, guidance,
 *   rules:    { [areaId]: reglas de dimensiones, pesos, contexto y patrones },
 *   results:  { [areaId]: bandas y textos de resultado },
 *   patterns: { [areaId]: lecturas de patrones },
 *   finance:  { routes, resources }
 * }
 * `bundledCatalog` sale de los JSON empaquetados (copia de respaldo y base de los tests);
 * `catalogFromApi` lo construye con la respuesta de GET /api/v1/catalog.
 */

const extras = Object.entries(additionalAreas);

export const bundledCatalog = {
  versionId: null,
  document: data,
  responseScales,
  guidance,
  rules: { ...Object.fromEntries(extras.map(([id, c]) => [id, c.rules])), finanzas: financeRules, trabajo: workRules },
  results: { ...Object.fromEntries(extras.map(([id, c]) => [id, c.catalog])), finanzas: financeCatalog, trabajo: workCatalog },
  patterns: {
    ...Object.fromEntries(extras.map(([id, c]) => [id, c.patterns])),
    finanzas: financeCatalog.financial_patterns,
    trabajo: workCatalog.work_patterns,
  },
  finance: financeResources,
};

/** Equivalencias uid → id de los archivos de progreso antiguos (versión 1). */
export const legacyQuestionIds = new Map(data.questions.map((question) => [question.uid, question.id]));

/**
 * Nivel (core / extended) de cada pregunta empaquetada. La API todavía no lo envía, así que se completa por id; sin esto
 * el cuestionario Esencial se quedaría sin preguntas al activar el catálogo de la API.
 */
const bundledTiers = new Map(data.questions.map((question) => [question.id, question.tier]));

const invalid = () => new Error("La respuesta del catálogo no es válida.");
const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

function validate(dto) {
  if (!isObject(dto) || !isObject(dto.version) || !Array.isArray(dto.areas) || dto.areas.length === 0
    || !Array.isArray(dto.questions) || !Array.isArray(dto.scoreBands) || dto.scoreBands.length === 0
    || !isObject(dto.scales) || !isObject(dto.thresholds) || !isObject(dto.guidance) || !isObject(dto.finance)) {
    throw invalid();
  }
}

const scoreBand = (band) => ({
  id: band.id,
  min: band.min,
  ...(band.maxInclusive ? { max_inclusive: band.max } : { max_exclusive: band.max }),
  label: band.label,
});

function question(q) {
  const result = {
    id: q.id, areaId: q.areaId, dimension: q.dimension, text: q.text, type: q.type, polarity: q.polarity,
    scored: q.scored, required: q.required, dimensionWeight: q.dimensionWeight,
    factors: Object.keys(q.factorWeights ?? {}), factorWeights: q.factorWeights ?? {},
    tier: q.tier ?? bundledTiers.get(q.id) ?? "extended",
  };
  if (q.responseScale) result.responseScale = q.responseScale;
  if (q.options) result.options = q.options;
  return result;
}

function areaRules(area, questions) {
  const dimensions = {};
  for (const { name, formula } of area.dimensions) {
    dimensions[name] = {
      question_ids: questions.filter((q) => q.areaId === area.id && q.scored && q.dimension === name).map((q) => q.id),
      formula,
    };
  }
  return {
    dimensions,
    dimensionWeights: Object.fromEntries(area.dimensions.map((d) => [d.name, d.weight])),
    focusOrder: area.dimensions.filter((d) => d.focusPosition !== null).sort((a, b) => a.focusPosition - b.focusPosition).map((d) => d.name),
    contextNotes: area.contextNotes,
    contextRules: area.contextRules,
    patternRules: area.patterns.filter((p) => p.rule).map((p) => ({ id: p.id, all: p.rule.all })),
  };
}

function areaResults(area, scoreBands) {
  return {
    score_bands: scoreBands,
    dimension_results: area.results.dimensions,
    area_results: {
      [area.name]: Object.fromEntries(Object.entries(area.results.area).map(([band, r]) => [band, { headline: r.headline, body: r.body, action_logic: r.actionLogic }])),
    },
    perception_results: area.perceptionResults.map((p) => ({ condition: p.condition, id: p.id, text: p.text })),
    transversal_factor_results: area.results.factors,
    transversal_note: area.transversalNote ?? undefined,
  };
}

/** Convierte la respuesta de GET /api/v1/catalog en un catálogo utilizable por el cálculo. */
export function catalogFromApi(dto) {
  validate(dto);
  const questions = dto.questions.map(question);
  const bands = dto.scoreBands.map(scoreBand);
  const areas = dto.areas.map((area) => ({
    id: area.id, name: area.name, fullName: area.fullName, color: area.color, question: area.question, desc: area.description,
    dimensions: area.dimensions.map((d) => d.name),
    ...(area.questionnaireHint ? { questionnaireHint: area.questionnaireHint } : {}),
  }));
  const texts = dto.guidance.texts ?? {};
  const textsFor = (prefix) => Object.fromEntries(Object.entries(texts).filter(([key]) => key.startsWith(`${prefix}.`)).map(([key, text]) => [key.slice(prefix.length + 1), text]));

  return {
    versionId: dto.version.id,
    document: { areas, questions, scales: {}, thresholds: dto.thresholds },
    responseScales: dto.scales,
    guidance: {
      interpretation: dto.guidance.interpretation,
      priority: dto.guidance.priority,
      animals: dto.guidance.animals,
      gapPrompts: textsFor("gapPrompts"),
      shed: textsFor("shed"),
      areas: Object.fromEntries(dto.areas.map((area) => [area.id, area.guidance])),
    },
    rules: Object.fromEntries(dto.areas.map((area) => [area.id, areaRules(area, dto.questions)])),
    results: Object.fromEntries(dto.areas.map((area) => [area.id, areaResults(area, bands)])),
    patterns: Object.fromEntries(dto.areas.map((area) => [area.id, area.patterns.map(({ id, condition, headline, text }) => ({ id, condition, headline, text }))])),
    finance: dto.finance,
  };
}
