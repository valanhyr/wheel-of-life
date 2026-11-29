const LOCAL_URL = "http://127.0.0.1:8787";
const DEV_URL = "https://wol-api-dev.franciscojose-rayacarmona.workers.dev";

export function resolveApiTarget(mode, env) {
  const override = env.WOL_API_TARGET || null;

  if (mode === "dev") {
    return { target: override || env.WOL_API_DEV_URL || DEV_URL, changeOrigin: true, warning: null };
  }

  if (mode === "prod") {
    const target = override || env.WOL_API_PROD_URL;
    if (!target) {
      throw new Error("No hay API de producción configurada: define WOL_API_PROD_URL (por ejemplo en .env.prod).");
    }
    return { target, changeOrigin: true, warning: "Modo prod: la web usará datos reales de producción." };
  }

  return { target: override || env.WOL_API_LOCAL_URL || LOCAL_URL, changeOrigin: Boolean(override), warning: null };
}
