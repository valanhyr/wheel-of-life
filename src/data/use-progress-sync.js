import { useCallback, useEffect, useRef, useState } from "react";
import { completeEvaluation, createEvaluation, getEvaluation, listEvaluations, saveEvaluation } from "./evaluations-client.js";
import {
  applyDiff, defaultSelfEval, diffProgress, emptySnapshot, latestInProgress, restoreProgress, snapshotFromEvaluation, snapshotOf,
} from "./progress-sync.js";

/**
 * Guarda el progreso en la API mientras la persona responde.
 *
 * - Al activarse retoma la evaluación en curso más reciente (si es de la misma versión del catálogo) y la vuelca en
 *   la pantalla con `apply({ answers, selfEval })`.
 * - No crea ninguna evaluación hasta que hay un cambio real, y entonces guarda solo las diferencias, agrupadas con un
 *   pequeño retraso (`debounceMs`) y en serie.
 * - Si la referencia `keepLocal` vale true al activarse, lo que hay en la pantalla se guarda como evaluación nueva en
 *   lugar de sustituirlo por la que estaba en curso.
 * - Estados: off (sin sesión o sin catálogo de la API), loading, idle (sin cambios), saving, saved y error.
 */
export function useProgressSync({ enabled, catalogId, answers, selfEval, apply, keepLocal, debounceMs = 800 }) {
  const [state, setState] = useState({ status: enabled ? "loading" : "off", readOnly: false, evaluationId: null, error: null });
  const [reload, setReload] = useState(0);
  const store = useRef({ id: null, saved: emptySnapshot(), loaded: false, readOnly: false, timer: null, chain: Promise.resolve(), generation: 0 });
  const latest = useRef({ answers, selfEval });
  const applyRef = useRef(apply);
  const catalogRef = useRef(catalogId);
  latest.current = { answers, selfEval };
  applyRef.current = apply;
  catalogRef.current = catalogId;

  const set = useCallback((patch) => setState((current) => ({ ...current, ...patch })), []);

  const pending = () => {
    const s = store.current;
    return s.loaded && !s.readOnly ? diffProgress(s.saved, snapshotOf(latest.current.answers, latest.current.selfEval)) : null;
  };

  const schedule = useCallback(() => {
    clearTimeout(store.current.timer);
    store.current.timer = setTimeout(() => { save(); }, debounceMs);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounceMs]);

  const save = useCallback(() => {
    const job = store.current.chain.then(async () => {
      const s = store.current;
      if (!s.loaded || s.readOnly) return;
      const generation = s.generation;
      const diff = diffProgress(s.saved, snapshotOf(latest.current.answers, latest.current.selfEval));
      if (!diff) return;
      set({ status: "saving", error: null });
      try {
        if (s.id === null) {
          const created = await createEvaluation();
          if (generation !== s.generation) return;
          s.id = created.id;
          set({ evaluationId: created.id });
        }
        await saveEvaluation(s.id, diff);
        if (generation !== s.generation) return;
        s.saved = applyDiff(s.saved, diff);
        set({ status: "saved" });
        // Si la persona siguió respondiendo mientras se guardaba, queda otra ronda.
        if (diffProgress(s.saved, snapshotOf(latest.current.answers, latest.current.selfEval))) schedule();
      } catch (error) {
        if (generation !== s.generation) return;
        if (error.status === 409) { s.readOnly = true; set({ readOnly: true }); }
        set({ status: "error", error: error.message });
      }
    });
    store.current.chain = job.catch(() => {});
    return job;
  }, [set, schedule]);

  const flush = useCallback(() => {
    clearTimeout(store.current.timer);
    return save();
  }, [save]);

  // Vuelca una evaluación en la pantalla y decide si se sigue guardando en ella.
  const adopt = useCallback((evaluation) => {
    const s = store.current;
    const restored = restoreProgress(evaluation);
    applyRef.current({ answers: restored.answers, selfEval: restored.selfEval });
    if (evaluation.status === "completed") {
      Object.assign(s, { id: evaluation.id, saved: snapshotFromEvaluation(evaluation), readOnly: true });
    } else if (evaluation.catalogVersion === catalogRef.current) {
      Object.assign(s, { id: evaluation.id, saved: snapshotFromEvaluation(evaluation), readOnly: false });
    } else {
      // Otra versión del catálogo: se conserva lo compatible y se guarda como una evaluación nueva.
      Object.assign(s, { id: null, saved: emptySnapshot(), readOnly: false });
    }
    set({ readOnly: s.readOnly, evaluationId: s.id });
  }, [set]);

  useEffect(() => {
    const s = store.current;
    s.generation += 1;
    const generation = s.generation;
    clearTimeout(s.timer);
    Object.assign(s, { id: null, saved: emptySnapshot(), loaded: false, readOnly: false, chain: Promise.resolve() });
    if (!enabled) {
      setState({ status: "off", readOnly: false, evaluationId: null, error: null });
      return undefined;
    }
    setState({ status: "loading", readOnly: false, evaluationId: null, error: null });
    // Solo vale para esta carga; si falla, `retry` ya conserva lo que haya en la pantalla.
    const keep = Boolean(keepLocal?.current);
    if (keepLocal) keepLocal.current = false;
    (async () => {
      try {
        const current = latestInProgress(await listEvaluations());
        if (generation !== s.generation) return;
        if (current && !keep) {
          const evaluation = await getEvaluation(current.id);
          if (generation !== s.generation) return;
          adopt(evaluation);
        }
        s.loaded = true;
        set({ status: "idle" });
      } catch (error) {
        if (generation === s.generation) set({ status: "error", error: error.message });
      }
    })();
    return () => { s.generation += 1; clearTimeout(s.timer); };
  }, [enabled, catalogId, reload, adopt, set, keepLocal]);

  useEffect(() => {
    if (pending()) schedule();
    return () => clearTimeout(store.current.timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answers, selfEval, state.status === "loading"]);

  useEffect(() => {
    const unsaved = state.status === "saving" || state.status === "error" || Boolean(pending());
    if (!unsaved) return undefined;
    const warn = (event) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answers, selfEval, state.status]);

  const unsavedProgress = () => diffProgress(store.current.saved, snapshotOf(latest.current.answers, latest.current.selfEval));

  // Guarda lo pendiente antes de sustituir la pantalla. Devuelve false si queda algo sin guardar y no se acepta perderlo.
  const canReplace = useCallback(async (confirmLoss) => {
    const wasReadOnly = store.current.readOnly;
    await flush();
    return wasReadOnly || !unsavedProgress() || confirmLoss();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flush]);

  // `newEvaluation` y `openEvaluation` devuelven false, sin cambiar nada, si `confirmLoss` no acepta perder lo pendiente.
  // Ambas dejan decidido dónde se guarda, así que se sigue guardando aunque el historial no hubiera cargado.
  const newEvaluation = useCallback(async ({ confirmLoss = () => true } = {}) => {
    if (!await canReplace(confirmLoss)) return false;
    const s = store.current;
    s.generation += 1;
    Object.assign(s, { id: null, saved: emptySnapshot(), loaded: enabled, readOnly: false });
    applyRef.current({ answers: {}, selfEval: defaultSelfEval() });
    setState({ status: enabled ? "idle" : "off", readOnly: false, evaluationId: null, error: null });
    return true;
  }, [canReplace, enabled]);

  const openEvaluation = useCallback(async (id, { confirmLoss = () => true } = {}) => {
    if (!await canReplace(confirmLoss)) return false;
    try {
      const evaluation = await getEvaluation(id);
      store.current.generation += 1;
      adopt(evaluation);
      store.current.loaded = enabled;
      set({ status: enabled || store.current.readOnly ? "idle" : "off", error: null });
    } catch (error) {
      set({ status: "error", error: error.message });
    }
    return true;
  }, [canReplace, adopt, set, enabled]);

  const complete = useCallback(async () => {
    await flush();
    const s = store.current;
    if (!s.loaded || s.readOnly || s.id === null) return;
    try {
      await completeEvaluation(s.id);
      s.readOnly = true;
      set({ readOnly: true, status: "saved", error: null });
    } catch (error) {
      set({ status: "error", error: error.message });
    }
  }, [flush, set]);

  const retry = useCallback(async () => {
    if (!store.current.loaded) {
      if (!unsavedProgress()) { setReload((n) => n + 1); return; }
      // Retomar la evaluación en curso borraría lo respondido mientras no cargaba: se guarda como evaluación nueva.
      store.current.loaded = true;
    }
    await flush();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flush]);

  return { ...state, newEvaluation, openEvaluation, complete, retry };
}
