import { catalogFromApi } from "./catalog-bundle.js";

/**
 * Catálogo publicado en la API, ya adaptado para el cálculo.
 * Devuelve null si no hay sesión (401) y lanza un error si la API no responde o la respuesta no es válida.
 */
export async function loadCatalog(fetchImpl = fetch, signal) {
  const response = await fetchImpl("/api/v1/catalog", { credentials: "same-origin", signal });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("No se pudo cargar el catálogo.");
  return catalogFromApi(await response.json());
}
