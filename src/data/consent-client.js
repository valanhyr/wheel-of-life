/** Cliente de /api/v1/consent: permiso explícito para guardar respuestas en la cuenta. */
const URL = "/api/v1/consent";

/** Fecha del texto de ConsentScreen. Hay que cambiarla si cambia lo que se acepta: se vuelve a preguntar a todo el mundo. */
export const CONSENT_VERSION = "2027-01-02";

async function read(response) {
  const data = response.ok ? await response.json().catch(() => null) : null;
  if (!data || !("consent" in data) || !Number.isInteger(data.savedEvaluations)) {
    throw new Error("No se pudo comprobar tu permiso.");
  }
  return { granted: data.consent?.version === CONSENT_VERSION, saved: data.savedEvaluations };
}

export const loadConsent = async (fetchImpl = fetch) => read(await fetchImpl(URL, { credentials: "same-origin" }));

export const grantConsent = async (fetchImpl = fetch) => read(await fetchImpl(URL, {
  method: "PUT",
  credentials: "same-origin",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ version: CONSENT_VERSION }),
}));

/** Retira el permiso y borra todas las evaluaciones guardadas. */
export async function withdrawConsent(fetchImpl = fetch) {
  const response = await fetchImpl(URL, { method: "DELETE", credentials: "same-origin" });
  if (!response.ok) throw new Error("No se pudieron borrar tus respuestas.");
}
