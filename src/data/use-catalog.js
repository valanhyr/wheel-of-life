import { useEffect, useState } from "react";
import { loadCatalog } from "./catalog-client.js";
import { setCatalog } from "./scoring.js";

/**
 * Carga el catálogo publicado cuando hay sesión. Estados: idle (sin sesión), loading, ready (catálogo de la API) y
 * fallback (la API no responde: se mantiene la copia empaquetada). `version` aumenta cada vez que se activa un
 * catálogo nuevo, para que la interfaz recalcule lo que depende de él.
 */
export function useCatalog(enabled) {
  const [state, setState] = useState({ status: "idle", version: 0, catalogId: null });

  useEffect(() => {
    if (!enabled) {
      setState((current) => (current.status === "idle" ? current : { ...current, status: "idle" }));
      return undefined;
    }
    const controller = new AbortController();
    setState((current) => ({ ...current, status: "loading" }));
    loadCatalog(fetch, controller.signal)
      .then((catalog) => {
        if (controller.signal.aborted) return;
        if (catalog) {
          setCatalog(catalog);
          setState((current) => ({ status: "ready", version: current.version + 1, catalogId: catalog.versionId }));
        } else {
          setState((current) => ({ ...current, status: "fallback" }));
        }
      })
      .catch((error) => {
        if (error.name !== "AbortError") setState((current) => ({ ...current, status: "fallback" }));
      });
    return () => controller.abort();
  }, [enabled]);

  return state;
}
