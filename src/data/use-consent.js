import { useCallback, useEffect, useRef, useState } from "react";
import { grantConsent, loadConsent, withdrawConsent } from "./consent-client.js";

const GRANT_ERROR = "No se pudo registrar tu permiso, así que no hemos guardado nada. Inténtalo de nuevo.";
const WITHDRAW_ERROR = "No se pudieron borrar tus respuestas ni retirar tu permiso. Inténtalo de nuevo.";

/**
 * Permiso de `userId` para guardar sus respuestas; con `userId` null no se consulta.
 * Estados: off, loading, needed, granted y error (no se pudo comprobar). Solo `granted` permite guardar.
 */
export function useConsent(userId) {
  const [state, setState] = useState({ userId: null, status: "off", saved: 0, error: null, busy: false });
  const [attempt, setAttempt] = useState(0);
  const currentUser = useRef(userId);
  currentUser.current = userId;

  useEffect(() => {
    if (userId === null) return undefined;
    let active = true;
    setState({ userId, status: "loading", saved: 0, error: null, busy: false });
    loadConsent()
      .then(({ granted, saved }) => { if (active) setState({ userId, status: granted ? "granted" : "needed", saved, error: null, busy: false }); })
      .catch(() => { if (active) setState({ userId, status: "error", saved: 0, error: null, busy: false }); });
    return () => { active = false; };
  }, [userId, attempt]);

  /** Ejecuta la acción y devuelve true si terminó bien y la persona sigue siendo la misma. */
  const perform = useCallback(async (action, message) => {
    setState((current) => ({ ...current, busy: true, error: null }));
    let patch;
    try { patch = await action(); } catch { patch = { error: message }; }
    if (currentUser.current !== userId) return false;
    setState((current) => ({ ...current, ...patch, busy: false }));
    return !patch.error;
  }, [userId]);

  const grant = useCallback(() => perform(async () => {
    const { granted, saved } = await grantConsent();
    if (!granted) throw new Error(GRANT_ERROR);
    return { status: "granted", saved };
  }, GRANT_ERROR), [perform]);

  const withdraw = useCallback(() => perform(async () => {
    await withdrawConsent();
    return { status: "needed", saved: 0 };
  }, WITHDRAW_ERROR), [perform]);

  // Hasta que el efecto se ejecuta, el estado puede ser el de la persona anterior.
  const own = userId === null ? { status: "off", saved: 0, error: null, busy: false }
    : state.userId === userId ? state : { status: "loading", saved: 0, error: null, busy: false };
  return { status: own.status, saved: own.saved, error: own.error, busy: own.busy, grant, withdraw, retry: () => setAttempt((n) => n + 1) };
}
