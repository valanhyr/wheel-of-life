const BASE = "/api/v1/admin/catalog/draft";

async function failure(response, fallback) {
  const data = await response.json().catch(() => null);
  return new Error(typeof data?.error === "string" ? data.error : fallback);
}

function validVersion(version) {
  return typeof version?.id === "number" && typeof version?.status === "string";
}

/** Estado del borrador del catálogo; 401 y 403 indican falta de sesión o de rol de administrador. */
export async function loadDraft(fetchImpl = fetch, signal) {
  const response = await fetchImpl(BASE, { credentials: "same-origin", signal });
  if (response.status === 401) return { status: "unauthenticated" };
  if (response.status === 403) return { status: "forbidden" };
  if (response.status === 404) return { status: "no-draft" };
  if (!response.ok) throw new Error("No se pudo consultar el borrador del catálogo.");
  const data = await response.json();
  if (!validVersion(data?.version) || !Array.isArray(data?.resources)) {
    throw new Error("La respuesta del borrador no es válida.");
  }
  return { status: "draft", version: data.version, resources: data.resources };
}

async function post(url, body, fallback, fetchImpl) {
  const options = { method: "POST", credentials: "same-origin" };
  if (body !== undefined) Object.assign(options, { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const response = await fetchImpl(url, options);
  if (!response.ok) throw await failure(response, fallback);
  return response.json();
}

export function createDraft(fetchImpl = fetch, note) {
  return post(BASE, note ? { note } : undefined, "No se pudo crear el borrador.", fetchImpl);
}

export function publishDraft(fetchImpl = fetch) {
  return post(`${BASE}/publish`, undefined, "No se pudo publicar el borrador.", fetchImpl);
}

export async function listRows(resource, fetchImpl = fetch, signal) {
  const response = await fetchImpl(`${BASE}/${encodeURIComponent(resource)}`, { credentials: "same-origin", signal });
  if (!response.ok) throw await failure(response, "No se pudieron cargar las filas.");
  return response.json();
}

async function write(url, method, body, fetchImpl) {
  const response = await fetchImpl(url, {
    method,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw await failure(response, "No se pudo guardar el cambio.");
  return response.json();
}

export function createRow(resource, values, fetchImpl = fetch) {
  return write(`${BASE}/${encodeURIComponent(resource)}`, "POST", values, fetchImpl);
}

export function updateRow(resource, key, values, fetchImpl = fetch) {
  const path = key.map((part) => encodeURIComponent(String(part))).join("/");
  return write(`${BASE}/${encodeURIComponent(resource)}/${path}`, "PATCH", values, fetchImpl);
}

const ADMIN = "/api/v1/admin/catalog";

export async function listVersions(fetchImpl = fetch, signal) {
  const response = await fetchImpl(`${ADMIN}/versions`, { credentials: "same-origin", signal });
  if (!response.ok) throw await failure(response, "No se pudieron cargar las versiones.");
  return response.json();
}

/** Filas de cualquier versión (borrador, publicada o archivada) en solo lectura. */
export async function listVersionRows(versionId, resource, fetchImpl = fetch, signal) {
  const response = await fetchImpl(`${ADMIN}/versions/${versionId}/${encodeURIComponent(resource)}`, { credentials: "same-origin", signal });
  if (!response.ok) throw await failure(response, "No se pudieron cargar las filas.");
  return response.json();
}

/** Aplica varios cambios al borrador de una vez; si uno falla no se aplica ninguno. */
export function bulkUpdate(resource, changes, fetchImpl = fetch) {
  return write(`${BASE}/${encodeURIComponent(resource)}`, "PATCH", { changes }, fetchImpl);
}
