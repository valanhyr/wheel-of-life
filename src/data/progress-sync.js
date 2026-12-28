import { areas, optionsFor, questions } from "./scoring.js";

export const DEFAULT_PERCEPTION = 5;

const defaultPerceptions = () => Object.fromEntries(areas.map((area) => [area.id, DEFAULT_PERCEPTION]));

/** Estado de una evaluación recién creada: sin respuestas y con la autoevaluación en su valor inicial. */
export const emptySnapshot = () => ({ answers: {}, perceptions: defaultPerceptions() });

export const defaultSelfEval = () => areas.map(() => DEFAULT_PERCEPTION);

/** Progreso de la pantalla (respuestas por id de pregunta y autoevaluación por id de área). */
export function snapshotOf(answers, selfEval) {
  return {
    answers: { ...answers },
    perceptions: Object.fromEntries(areas.map((area, index) => [area.id, selfEval[index] ?? DEFAULT_PERCEPTION])),
  };
}

export function snapshotFromEvaluation(evaluation) {
  return { answers: { ...evaluation.answers }, perceptions: { ...defaultPerceptions(), ...evaluation.perceptions } };
}

/** Cambios necesarios para pasar de `saved` a `current`, o null si no hay ninguno. */
export function diffProgress(saved, current) {
  const perceptions = {};
  for (const [id, value] of Object.entries(current.perceptions)) {
    if ((saved.perceptions[id] ?? DEFAULT_PERCEPTION) !== value) perceptions[id] = value;
  }
  const answers = {};
  for (const [id, value] of Object.entries(current.answers)) {
    if (!Object.hasOwn(saved.answers, id) || saved.answers[id] !== value) answers[id] = value;
  }
  for (const id of Object.keys(saved.answers)) {
    if (!Object.hasOwn(current.answers, id)) answers[id] = null;
  }
  const patch = {};
  if (Object.keys(perceptions).length) patch.perceptions = perceptions;
  if (Object.keys(answers).length) patch.answers = answers;
  return Object.keys(patch).length ? patch : null;
}

/** Estado guardado en el servidor después de aplicar `diff`. */
export function applyDiff(saved, diff) {
  const answers = { ...saved.answers };
  for (const [id, value] of Object.entries(diff.answers ?? {})) {
    if (value === null) delete answers[id]; else answers[id] = value;
  }
  return { answers, perceptions: { ...saved.perceptions, ...(diff.perceptions ?? {}) } };
}

/** Datos de una evaluación para la pantalla; descarta respuestas que el catálogo actual ya no admite. */
export function restoreProgress(evaluation) {
  const answers = {};
  const dropped = [];
  for (const [id, value] of Object.entries(evaluation.answers ?? {})) {
    const question = questions.find((q) => q.id === id);
    if (question && optionsFor(question).some((option) => option.value === value)) answers[id] = value;
    else dropped.push(id);
  }
  return { answers, selfEval: areas.map((area) => evaluation.perceptions?.[area.id] ?? DEFAULT_PERCEPTION), dropped };
}

/** La lista llega ordenada de más reciente a más antigua. */
export const latestInProgress = (list) => list.find((evaluation) => evaluation.status === "in_progress") ?? null;
