import { bundledCatalog } from "./catalog-bundle.js";
import { setFinanceCatalog } from "./finance-recommendations.js";

// Catálogo activo. Los exports son enlaces vivos: setCatalog los sustituye y los módulos que los
// importan ven el nuevo valor la próxima vez que los leen (no se calculan constantes al importar).
export let areas;
export let questions;
export let scales;
export let thresholds;
export let interpretation;
export let priorityRules;
export let gapPrompts;
export let animals;
export let shed;
export let areaIndexById;
/** Versión del catálogo de la API que está activa (null con la copia empaquetada). */
export let catalogVersionId = null;

let responseScales;
let guidance;
let rules;
let results;
let patterns;

/** Sustituye el catálogo activo (empaquetado o procedente de la API; ver catalog-bundle.js). */
export function setCatalog(catalog) {
  ({ areas, questions, scales, thresholds } = catalog.document);
  interpretation = catalog.guidance.interpretation;
  priorityRules = catalog.guidance.priority;
  gapPrompts = catalog.guidance.gapPrompts;
  animals = catalog.guidance.animals;
  shed = catalog.guidance.shed;
  guidance = catalog.guidance;
  responseScales = catalog.responseScales;
  rules = catalog.rules;
  results = catalog.results;
  patterns = catalog.patterns;
  areaIndexById = Object.fromEntries(areas.map((a, i) => [a.id, i]));
  catalogVersionId = catalog.versionId ?? null;
  setFinanceCatalog(catalog.finance);
}

setCatalog(bundledCatalog);

/** Preguntas de un nivel: "core" (Esencial, solo puntuables) o "extended" (banco completo del catálogo activo). */
export function questionsForTier(tier = "core", areaId) {
  if (!["core", "extended"].includes(tier)) throw new Error("Nivel de cuestionario desconocido.");
  return questions.filter((q) => (!areaId || q.areaId === areaId) && (tier === "extended" || q.tier === "core" && q.scored !== false));
}

const areaNameOf = (areaId) => areas[areaIndexById[areaId]]?.name;

/**
 * Convierte una respuesta bruta a escala 0-10 aplicando polaridad.
 * - frecuencia: mapa de la escala (positiva o negativa)
 * - valoracion_1_10: (v - 1) * 10 / 9, invertida si la polaridad es negativa
 */
export function scoreAnswer(question, raw) {
  if (raw == null || question.scored === false) return null;
  if (question.responseScale) {
    const scale = responseScales[question.responseScale];
    if (scale.options) return scale.options.find((option) => option.value === raw)?.score ?? null;
    if (typeof raw !== "number" || !optionsFor(question).some((option) => option.value === raw)) return null;
    const value = ((raw - scale.min) * 10) / (scale.max - scale.min);
    return scale.invert ? 10 - value : value;
  }
  if (!optionsFor(question).some((option) => option.value === raw)) return null;

  if (question.type === "frecuencia") {
    const map = question.polarity === "negativa" ? scales.frecuencia.negative : scales.frecuencia.positive;
    const value = map[raw];
    return value == null ? null : value;
  }

  const normalized = ((Number(raw) - 1) * 10) / 9;
  return question.polarity === "negativa" ? 10 - normalized : normalized;
}

export function optionsFor(question) {
  if (question.options) return question.options;
  if (question.responseScale) {
    const scale = responseScales[question.responseScale];
    if (scale.options) return scale.options;
    return Array.from({ length: Math.round((scale.max - scale.min) / scale.step) + 1 }, (_, i) => {
      const value = scale.min + i * scale.step;
      return { value, label: String(value) };
    });
  }
  if (question.type === "frecuencia") {
    return scales.frecuencia.options.map((label) => ({ value: label, label }));
  }
  return Array.from({ length: 10 }, (_, i) => ({ value: i + 1, label: String(i + 1) }));
}

const round1 = (n) => Math.round(n * 10) / 10;

/** Nota 0-10 por área; se publica al completar las preguntas puntuables del nivel (22 en extended, 12 en core). */
export function areaScores(answers, tier = "extended") {
  return areas.map((area) => detailedResult(area.id, answers, undefined, tier).score);
}

/**
 * Nivel del resultado en sí, independiente de la percepción.
 * Por debajo de 7,5 el área tiene margen de mejora aunque
 * coincida con lo que la persona percibía.
 */
export function scoreLevel(result, areaId) {
  if (result == null) return { key: "none", label: "Sin responder", tone: "none" };
  const band = areaBand(areaId, result);
  if (band) {
    return { key: band.id, label: band.label, tone: band.id === "critical" ? "danger" : band.id === "stable" ? "ok" : "warn" };
  }
  if (result < thresholds.critical_score) return { key: "alta", label: "Prioridad alta", tone: "danger" };
  if (result < thresholds.priority_score) return { key: "atencion", label: "Necesita atención", tone: "warn" };
  return { key: "estable", label: "Estable", tone: "ok" };
}

/**
 * Brecha entre resultado y percepción.
 * - A favor (resultado > percepción): verde. Nunca es una alerta.
 * - En contra (resultado < percepción): naranja.
 * - Neutra: sin color.
 * La intensidad depende del tramo: suave por debajo de 2, marcada a partir de 2.
 */
export function gapStatus(result, perception, areaId) {
  if (result == null) return { key: "none", gap: null, dir: "none", strength: "soft", label: "Sin responder" };

  const rawGap = result - perception;
  const gap = round1(rawGap);
  const abs = Math.abs(rawGap);

  if (abs < thresholds.gap_neutral) {
    return { key: "even", gap, dir: "even", strength: "soft", label: "Coincide con tu percepción" };
  }

  const dir = gap > 0 ? "up" : "down";
  const strength = abs >= thresholds.gap_strong ? "strong" : "soft";
  const label =
    dir === "up"
      ? strength === "strong"
        ? "Bastante mejor de lo que percibías"
        : "Mejor de lo que percibías"
      : strength === "strong"
        ? "Bastante peor de lo que percibías"
        : "Algo peor de lo que percibías";

  return { key: `${dir}-${strength}`, gap, dir, strength, label };
}

/** Áreas ordenadas por prioridad: peor resultado primero, desempate por brecha en contra. */
export function priorityOrder(scores, selfEval) {
  return areas
    .map((area, i) => ({
      area,
      index: i,
      score: scores[i],
      level: scoreLevel(scores[i], area.id),
      gap: gapStatus(scores[i], selfEval[i], area.id),
    }))
    .filter((row) => row.score != null)
    .sort((a, b) => a.score - b.score || (a.gap.gap ?? 0) - (b.gap.gap ?? 0));
}

/** Banda de lectura del resultado según 07_INTERPRETACION. */
export function interpretationFor(result) {
  if (result == null) return null;
  return interpretation.find((band) => result >= band.min && result <= band.max) ?? interpretation[interpretation.length - 1];
}

/**
 * Reglas de prioridad de 06_PRIORIDAD.
 * P1/P2/P3 son excluyentes entre sí; P4 se acumula cuando la brecha llega al umbral.
 */
export function priorityFor(result, gap) {
  if (result == null) return [];
  const byId = Object.fromEntries(priorityRules.map((r) => [r.id, r]));
  const base = result <= 3 ? byId.P1 : result <= 6 ? byId.P2 : byId.P3;
  const out = [base];
  if (gap?.gap != null && Math.abs(gap.gap) >= thresholds.gap_strong) out.push(byId.P4);
  return out;
}

/** Acciones y recursos del área para el tramo del resultado. */
export function guidanceFor(areaId, result) {
  const band = interpretationFor(result);
  if (!band) return null;
  const tier = guidance.areas[areaId]?.[band.tier];
  if (!tier) return null;
  return { band, tier: band.tier, actions: tier.actions, resources: tier.resources };
}

export function financeBand(score) {
  return areaBand("finanzas", score);
}

export function workBand(score) {
  return areaBand("trabajo", score);
}

export function areaBand(areaId, score) {
  const catalog = results[areaId];
  return catalog ? catalogBand(catalog, score) : null;
}

function catalogBand(catalog, score) {
  if (score == null) return null;
  return catalog.score_bands.find((b) => score >= b.min && score < (b.max_exclusive ?? Infinity));
}

const weightedMean = (rows) => rows.length ? rows.reduce((sum, row) => sum + row.score * row.weight, 0) / rows.reduce((sum, row) => sum + row.weight, 0) : null;

// Explicit predicates: catalog expressions are documentation, never executable code.
const financePatternChecks = {
  all_low: (d) => Object.values(d).every((s) => s < 6),
  all_stable: (d) => Object.values(d).every((s) => s >= 7.5),
  present_control_future_weak: (d) => d.Control >= 6 && d.Proyección < 6,
  control_good_security_weak: (d) => d.Control >= 6 && d.Seguridad < 6,
  knowledge_without_consistency: (d) => d.Control >= 6 && d["Hábitos financieros"] < 6,
  habits_good_projection_weak: (d) => d["Hábitos financieros"] >= 6 && d.Proyección < 6,
  security_weak_projection_weak: (d) => d.Seguridad < 6 && d.Proyección < 6,
};

export function financeResult(answers, perception, tier = "extended") {
  if (!results.finanzas) return null;
  const financeRules = rules.finanzas;
  const notes = [];
  if (["no_siempre", "no"].includes(answers.FIN_CTX_01)) notes.push(financeRules.contextNotes[0]);
  if (answers.FIN_CTX_02 === "si_condicionan") notes.push(financeRules.contextNotes[1]);
  if (["empeorado_algo", "empeorado_bastante"].includes(answers.FIN_CTX_03)) notes.push(financeRules.contextNotes[2]);
  addConcern(notes, "FIN_CTX_04", answers);
  return structuredResult(answers, perception, {
    areaId: "finanzas", areaName: areaNameOf("finanzas"), rules: financeRules, catalog: results.finanzas,
    patternChecks: financePatternChecks, patterns: patterns.finanzas,
    importanceId: "FIN_IMP_01", notes, tier,
  });
}

const workPatternChecks = {
  all_low: (d) => Object.values(d).every((s) => s < 6),
  all_stable: (d) => Object.values(d).every((s) => s >= 7.5),
  satisfied_conditions_weak: (d) => d.Satisfacción >= 6 && d.Condiciones < 6,
  conditions_weak_projection_weak: (d) => d.Condiciones < 6 && d.Proyección < 6,
  development_good_projection_weak: (d) => d.Desarrollo >= 6 && d.Proyección < 6,
  projection_good_development_weak: (d) => d.Proyección >= 6 && d.Desarrollo < 6,
  conditions_good_satisfaction_weak: (d) => d.Condiciones >= 6 && d.Satisfacción < 6,
};

export function workResult(answers, perception, tier = "extended") {
  if (!results.trabajo) return null;
  const workRules = rules.trabajo;
  const notes = [];
  if (["busqueda", "formacion", "pausa"].includes(answers.TRA_CTX_01)) notes.push(workRules.contextNotes[0]);
  if (["algo", "mucho"].includes(answers.TRA_CTX_02)) notes.push(workRules.contextNotes[1]);
  if (["empeorado_algo", "empeorado_bastante"].includes(answers.TRA_CTX_03)) notes.push(workRules.contextNotes[2]);
  addConcern(notes, "TRA_CTX_04", answers);
  return structuredResult(answers, perception, {
    areaId: "trabajo", areaName: areaNameOf("trabajo"), rules: workRules, catalog: results.trabajo,
    patternChecks: workPatternChecks, patterns: patterns.trabajo,
    importanceId: "TRA_IMP_01", notes, tier,
  });
}

export function detailedResult(areaId, answers, perception, tier = "extended") {
  if (areaId === "finanzas") return financeResult(answers, perception, tier);
  if (areaId === "trabajo") return workResult(answers, perception, tier);
  const areaRules = rules[areaId];
  const catalog = results[areaId];
  if (!areaRules || !catalog) return null;
  const notes = (areaRules.contextRules ?? [])
    .filter((rule) => rule.values.includes(answers[rule.questionId]))
    .map((rule) => areaRules.contextNotes[rule.noteIndex]);
  addConcern(notes, areaQuestionBySuffix(areaId, "_CTX_04")?.id, answers);
  // Only the explicit comparisons below are supported; catalog strings never run as code.
  const patternChecks = {
    all_low: (d) => Object.values(d).every((score) => score < 6),
    all_stable: (d) => Object.values(d).every((score) => score >= 7.5),
    ...Object.fromEntries((areaRules.patternRules ?? []).map((rule) => [rule.id, (d) => rule.all.every((condition) => {
      const score = d[condition.dimension];
      if (score == null) return false;
      if (condition.operator === "gte") return score >= condition.value;
      if (condition.operator === "lt") return score < condition.value;
      return false;
    })])),
  };
  return structuredResult(answers, perception, {
    areaId, areaName: areaNameOf(areaId), rules: areaRules, catalog, patterns: patterns[areaId] ?? [], patternChecks, notes,
    importanceId: areaQuestionBySuffix(areaId, "_IMP_01")?.id, tier,
  });
}

const areaQuestionBySuffix = (areaId, suffix) => questions.find((q) => q.areaId === areaId && q.id.endsWith(suffix));

function addConcern(notes, questionId, answers) {
  const concern = questions.find((q) => q.id === questionId)?.options?.find((o) => o.value === answers[questionId]);
  if (concern && concern.value !== "ninguna") notes.push(`Tu preocupación principal: ${concern.label.toLowerCase()}.`);
}

function structuredResult(answers, perception, { areaId, areaName, rules, catalog, patternChecks, patterns, importanceId, notes, tier }) {
  const own = questionsForTier(tier, areaId).filter((q) => q.scored !== false);
  const scored = own.map((q) => ({ q, score: scoreAnswer(q, answers[q.id]) })).filter((r) => r.score != null);
  const dimensions = Object.entries(rules.dimensions).map(([name, rule]) => {
    const rows = scored.filter((r) => rule.question_ids.includes(r.q.id));
    const score = weightedMean(rows.map((r) => ({ score: r.score, weight: r.q.dimensionWeight ?? 1 })));
    const total = own.filter((q) => rule.question_ids.includes(q.id)).length;
    const complete = total > 0 && rows.length === total;
    const band = catalogBand(catalog, score);
    return { name, score, complete, answered: rows.length, total, band,
      text: complete ? catalog.dimension_results[name][band.id] : null };
  });
  const complete = scored.length === own.length && dimensions.every((d) => d.complete);
  // Publish an area score only when all its dimensions have complete evidence.
  const score = complete ? weightedMean(dimensions.map((d) => ({ score: d.score, weight: rules.dimensionWeights[d.name] }))) : null;
  const band = catalogBand(catalog, score);
  const d = Object.fromEntries(dimensions.map((r) => [r.name, r.score]));
  const patternId = complete ? Object.keys(patternChecks).find((id) => patternChecks[id](d)) ?? "mixed" : null;
  const minimum = complete ? Math.min(...dimensions.map((r) => r.score)) : null;
  const focus = complete ? rules.focusOrder.map((name) => dimensions.find((r) => r.name === name)).find((r) => r && r.score - minimum <= 0.25) : null;
  const gap = score == null || perception == null ? null : perception - score;
  const perceptionId = gap == null ? null : Math.abs(gap) < 1 ? "aligned" : `perception_${gap > 0 ? "higher" : "lower"}_${Math.abs(gap) >= 2 ? "high" : "moderate"}`;
  const factors = Object.keys(catalog.transversal_factor_results).map((name) => {
    const rows = scored.filter((r) => r.q.factors.includes(name));
    const value = weightedMean(rows.map((r) => ({ score: r.score, weight: r.q.factorWeights?.[name] ?? 1 })));
    return { name, score: value, count: rows.length, text: rows.length >= 2 ? catalog.transversal_factor_results[name][catalogBand(catalog, value).id] : null };
  }).filter((r) => r.count >= 2);
  return { score, complete, answered: scored.length, total: own.length, dimensions, band, focus, factors, notes,
    summary: band ? catalog.area_results[areaName][band.id] : null,
    pattern: patterns.find((p) => p.id === patternId),
    perceptionText: catalog.perception_results.find((p) => p.id === perceptionId)?.text,
    factorNote: catalog.transversal_note,
    importance: answers[importanceId],
    contextComplete: tier === "core" || questions.filter((q) => q.areaId === areaId && q.scored === false).every((q) => optionsFor(q).some((option) => option.value === answers[q.id])),
  };
}
