/** Cliente de /api/v1/evaluations: historial por usuario con autoevaluación (percepciones) y encuesta (respuestas). */
const BASE = "/api/v1/evaluations";

class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function failure(response, fallback) {
  const data = await response.json().catch(() => null);
  return new ApiError(typeof data?.error === "string" ? data.error : fallback, response.status);
}

async function request(url, options, fallback, fetchImpl) {
  const response = await fetchImpl(url, { credentials: "same-origin", ...options });
  if (!response.ok) throw await failure(response, fallback);
  return response.json();
}

const json = (method, body) => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export async function listEvaluations(fetchImpl = fetch, signal) {
  const data = await request(BASE, { signal }, "No se pudo cargar tu historial.", fetchImpl);
  if (!Array.isArray(data?.evaluations)) throw new ApiError("La respuesta del historial no es válida.", 200);
  return data.evaluations;
}

export const createEvaluation = (fetchImpl = fetch) => request(BASE, { method: "POST" }, "No se pudo crear la evaluación.", fetchImpl);

export const getEvaluation = (id, fetchImpl = fetch, signal) => request(`${BASE}/${encodeURIComponent(id)}`, { signal }, "No se pudo cargar la evaluación.", fetchImpl);

/** Guarda solo lo que cambió: `{ perceptions?: {areaId: n}, answers?: {preguntaId: valor | null} }`. */
export const saveEvaluation = (id, patch, fetchImpl = fetch) => request(`${BASE}/${encodeURIComponent(id)}`, json("PATCH", patch), "No se pudo guardar tu progreso.", fetchImpl);

export const completeEvaluation = (id, fetchImpl = fetch) => saveEvaluation(id, { status: "completed" }, fetchImpl);
