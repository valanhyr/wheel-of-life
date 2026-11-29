export async function loadSession(fetchImpl = fetch, signal) {
  const response = await fetchImpl("/api/v1/me", { credentials: "same-origin", signal });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("No se pudo consultar la sesión.");
  const data = await response.json();
  if (typeof data?.user?.id !== "string" || !data.user.id ||
      !(data.user.email === null || typeof data.user.email === "string")) {
    throw new Error("La respuesta de sesión no es válida.");
  }
  return data.user;
}

export async function endSession(fetchImpl = fetch) {
  const response = await fetchImpl("/api/v1/auth/logout", { method: "POST", credentials: "same-origin" });
  if (response.status !== 204) throw new Error("No se pudo cerrar la sesión.");
}

export function hasUnsavedProgress(answers, selfEval) {
  return Object.keys(answers).length > 0 || selfEval.some((value) => value !== 5);
}
