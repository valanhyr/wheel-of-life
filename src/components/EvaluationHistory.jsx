import React, { useEffect, useState } from "react";
import { listEvaluations } from "../data/evaluations-client.js";
import { questions } from "../data/scoring.js";

const statusLabel = { in_progress: "En curso", completed: "Finalizada" };
const format = (iso) => new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

export function EvaluationHistoryView({ state, total = questions.length, currentId = null, onOpen, onClose, onRetry }) {
  let body;
  if (state.status === "loading") {
    body = <p className="hint" role="status">Cargando tu historial…</p>;
  } else if (state.status === "error") {
    body = (
      <>
        <p className="hint" role="alert">{state.message}</p>
        <div className="editor__actions"><button type="button" className="btn" onClick={onRetry}>Reintentar</button></div>
      </>
    );
  } else if (state.evaluations.length === 0) {
    body = <p className="hint">Todavía no tienes evaluaciones guardadas. Se guardan solas mientras respondes.</p>;
  } else {
    body = (
      <ul className="history__list">
        {state.evaluations.map((evaluation) => {
          const done = evaluation.status === "completed";
          const current = evaluation.id === currentId;
          const date = format(evaluation.createdAt);
          return (
            <li key={evaluation.id} className="history__item" data-evaluation={evaluation.id}>
              <div>
                <strong><time dateTime={evaluation.createdAt}>{date}</time></strong>
                <span className={`history__status${done ? " is-done" : ""}`}>{statusLabel[evaluation.status] ?? evaluation.status}</span>
                {current && <span className="history__current">Abierta ahora</span>}
                <p className="history__progress">{`${evaluation.answered ?? 0} de ${total} respuestas`}</p>
              </div>
              <button type="button" className="btn btn--ghost" disabled={current} aria-label={`Abrir evaluación del ${date}`} onClick={() => onOpen?.(evaluation.id)}>
                {done ? "Ver resultados" : "Continuar"}
              </button>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <section className="ui-section history" aria-label="Mis evaluaciones">
      <h1 className="ui-text">Mis evaluaciones</h1>
      {body}
      <div className="editor__actions"><button type="button" className="btn btn--ghost" onClick={onClose}>Volver</button></div>
    </section>
  );
}

export default function EvaluationHistory({ currentId, onOpen, onClose }) {
  const [state, setState] = useState({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "loading" });
    listEvaluations(fetch, controller.signal)
      .then((evaluations) => { if (!controller.signal.aborted) setState({ status: "ready", evaluations }); })
      .catch((error) => { if (error.name !== "AbortError") setState({ status: "error", message: error.message }); });
    return () => controller.abort();
  }, [attempt]);

  return <EvaluationHistoryView state={state} currentId={currentId} onOpen={onOpen} onClose={onClose} onRetry={() => setAttempt((n) => n + 1)} />;
}
