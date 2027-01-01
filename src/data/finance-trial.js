import { optionsFor, questionsForTier } from "./scoring.js";
import { DEFAULT_PERCEPTION } from "./progress-sync.js";

/** Prueba de Finanzas sin cuenta: solo vive en el almacenamiento local de este navegador. */
export const TRIAL_AREA = "finanzas";
export const TRIAL_KEY = "wol-finance-trial";

function deviceStorage() {
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
}

/** Progreso guardado, o null si no hay. Descarta lo que no sea una respuesta válida de las preguntas core de Finanzas. */
export function loadTrial(storage = deviceStorage()) {
  let data;
  try { data = JSON.parse(storage?.getItem(TRIAL_KEY) ?? "null"); } catch { return null; }
  if (!data?.answers || typeof data.answers !== "object") return null;
  const answers = {};
  for (const question of questionsForTier("core", TRIAL_AREA)) {
    const value = data.answers[question.id];
    if (optionsFor(question).some((option) => option.value === value)) answers[question.id] = value;
  }
  const valid = Number.isInteger(data.perception) && data.perception >= 0 && data.perception <= 10;
  return { answers, perception: valid ? data.perception : DEFAULT_PERCEPTION };
}

/** Devuelve false si el navegador no permite guardar. */
export function saveTrial({ answers, perception }, storage = deviceStorage()) {
  if (!storage) return false;
  try { storage.setItem(TRIAL_KEY, JSON.stringify({ answers, perception })); return true; } catch { return false; }
}

export function clearTrial(storage = deviceStorage()) {
  try { storage?.removeItem(TRIAL_KEY); } catch { /* Sin acceso al almacenamiento no hay nada que borrar. */ }
}
