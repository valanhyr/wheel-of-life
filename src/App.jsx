import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppHeader } from "./AppHeader";
import { Footer } from "./Footer";
import { Welcome } from "./Welcome";
import FinanceRecommendations from "./FinanceRecommendations";
import { exportProgress, importProgress, MAX_PROGRESS_FILE_SIZE } from "./data/answer-transfer.js";
import { endSession, hasUnsavedProgress, loadSession } from "./data/auth-client.js";
import { LegalPage } from "./components/LegalPage";
import Frontdesk from "./components/Frontdesk.jsx";
import { useCatalog } from "./data/use-catalog.js";
import { defaultSelfEval } from "./data/progress-sync.js";
import { useProgressSync } from "./data/use-progress-sync.js";
import { useConsent } from "./data/use-consent.js";
import { ConsentScreen } from "./components/ConsentScreen.jsx";
import EvaluationHistory from "./components/EvaluationHistory.jsx";
import { ContactForm } from "./components/ContactForm";
import {
  areas,
  areaScores,
  scoreLevel,
  gapStatus,
  optionsFor,
  priorityOrder,
  detailedResult,
  guidanceFor,
  questionsForTier,
} from "./data/scoring";
import areaBooks from "./data/area-resources.json";
import { clearTrial, loadTrial, saveTrial, TRIAL_AREA } from "./data/finance-trial.js";

/** Nivel del cuestionario que recorre la aplicación; el extendido se conserva sin acceso público. */
const TIER = "core";
const MAX_PRIORITIES = 3;
const RINGS = 10;
const VIEW = 120;
const CENTER = VIEW / 2;
const MAX_R = 44;
const LocalQuestionEditor = import.meta.env.DEV ? React.lazy(() => import("./QuestionEditor")) : null;

const colorFor = (i) => `var(--area-${areas[i].id})`;
const areaColor = (area) => `var(--area-${area.id})`;
const round1 = (n) => Math.round(n * 10) / 10;

function polar(cx, cy, r, angle) {
  return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
}

function petalPath(index, radius) {
  const start = (index / areas.length) * Math.PI * 2 - Math.PI / 2 + 0.045;
  const end = ((index + 1) / areas.length) * Math.PI * 2 - Math.PI / 2 - 0.045;
  const inner = 14;
  const [x1, y1] = polar(CENTER, CENTER, inner, start);
  const [x2, y2] = polar(CENTER, CENTER, radius, start);
  const [x3, y3] = polar(CENTER, CENTER, radius, end);
  const [x4, y4] = polar(CENTER, CENTER, inner, end);
  return `M ${x1} ${y1} L ${x2} ${y2} A ${radius} ${radius} 0 0 1 ${x3} ${y3} L ${x4} ${y4} A ${inner} ${inner} 0 0 0 ${x1} ${y1} Z`;
}

/* ------------------------------------------------------------------ wheel */

export function Wheel({ selfEval, scores, activeIndex, onSelect, onStartSection }) {
  const answeredAreas = scores.filter((s) => s != null).length;

  const overlay = useMemo(() => {
    const pts = scores.map((v, a) => {
      const r = ((v ?? 0) / 10) * MAX_R;
      const angle = ((a + 0.5) / areas.length) * Math.PI * 2 - Math.PI / 2;
      return polar(CENTER, CENTER, r, angle);
    });
    return { pts, d: pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p[0]} ${p[1]}`).join(" ") + " Z" };
  }, [scores]);

  return (
    <div className="wheel">
      <svg viewBox={`0 0 ${VIEW} ${VIEW}`} role="img" aria-label="Rueda de la vida">
        <defs>
          <linearGradient id="overlayFill" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--accent-1)" stopOpacity="0.2" />
            <stop offset="100%" stopColor="var(--accent-1)" stopOpacity="0.08" />
          </linearGradient>
        </defs>
        {Array.from({ length: 5 }, (_, i) => {
          const r = ((i + 1) / 5) * MAX_R;
          return (
            <circle
              key={`ring-${i}`}
              className="wheel__ring"
              cx={CENTER}
              cy={CENTER}
              r={r}
              fill="none"
              stroke="var(--line)"
              strokeWidth="0.5"
            />
          );
        })}
        <g className="wheel__sectors">
          {areas.map((area, a) => (
            <path
              key={area.id}
              d={petalPath(a, 16 + (MAX_R - 16) * Math.max(0, Math.min(10, selfEval[a] ?? 0)) / 10)}
              className={`wheel__petal${scores[a] == null ? " is-pending" : ""}${activeIndex === a ? " is-active" : ""}`}
              fill={colorFor(a)}
              stroke={colorFor(a)}
              strokeWidth="2.6"
              strokeLinejoin="round"
              style={{ animationDelay: `${a * 60}ms` }}
              onClick={() => onSelect(a)}
            />
          ))}
        </g>
        <circle className="wheel__hub" cx={CENTER} cy={CENTER} r="12" />
        <text className="wheel__hub-value" x={CENTER} y={CENTER - 1} textAnchor="middle">
          {answeredAreas ? round1(scores.reduce((sum, score) => sum + (score ?? 0), 0) / answeredAreas).toString().replace(".", ",") : "—"}
        </text>
        <text className="wheel__hub-caption" x={CENTER} y={CENTER + 5} textAnchor="middle">MEDIA</text>

        {answeredAreas > 0 && (
          <g className="wheel__overlay">
            <path d={overlay.d} fill="url(#overlayFill)" stroke="var(--accent-1)" strokeWidth="0.5" />
            {overlay.pts.map(([x, y], a) =>
              scores[a] == null ? null : (
                <circle key={a} cx={x} cy={y} r="1.4" fill={colorFor(a)} stroke="var(--bg-0)" strokeWidth="0.35" />
              )
            )}
          </g>
        )}

        {areas.map((area, a) => {
          const angle = ((a + 0.5) / areas.length) * Math.PI * 2 - Math.PI / 2;
          const [lx, ly] = polar(CENTER, CENTER, MAX_R + 10, angle);
          return (
            <text
              key={area.id}
              x={lx}
              y={ly}
              className={`wheel__label${activeIndex === a ? " is-active" : ""}`}
              textAnchor="middle"
              dominantBaseline="middle"
              role="button"
              tabIndex={0}
              aria-label={`Comenzar cuestionario de ${area.name}`}
              onClick={() => onStartSection(a)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onStartSection(a);
                }
              }}
            >
              {area.name}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

/* -------------------------------------------------------- accordion shell */

function Section({ id, title, summary, meter, open, onOpen, children }) {
  return (
    <section className={`section ui-panel${open ? " is-open" : " is-compact"}`} aria-label={title}>
      <h2 className="section__head">
        <button type="button" className="section__toggle" aria-expanded={open} aria-controls={`${id}-body`} onClick={onOpen}>
          <span className="section__text">
            <span className="section__title">{title}</span>
            <span className="section__summary">{summary}</span>
          </span>
          {meter}
          <span className="section__chevron" aria-hidden="true" />
        </button>
      </h2>

      <div id={`${id}-body`} className="section__body" hidden={!open}>
        <div className="section__inner">{children}</div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ views */

export function WheelInstructions() {
  return (
    <article className="instructions">
      <p className="instructions__lead">
        La rueda resume ocho áreas de tu vida. Cada área tiene su propio cuestionario y puedes hacerlas en el orden
        que prefieras.
      </p>
      <ol className="instructions__steps">
        <li>
          <span className="instructions__step-body">
            <strong>Elige un área en la rueda.</strong> Pulsa su nombre —Salud, Emocional, Relaciones, Familia,
            Trabajo, Finanzas, Crecimiento u Ocio— para abrir su cuestionario.
          </span>
        </li>
        <li>
          <span className="instructions__step-body">
            <strong>Puntúa tu percepción (0–10).</strong> Antes de las preguntas, marca cómo crees que está esa área
            hoy; después se compara con el resultado.
          </span>
        </li>
        <li>
          <span className="instructions__step-body">
            <strong>Responde sus 12 preguntas.</strong> Tres por cada una de las cuatro dimensiones del área. Todas
            cuentan para la nota.
          </span>
        </li>
        <li>
          <span className="instructions__step-body">
            <strong>Lee el resultado del área.</strong> Verás tus cuatro dimensiones, el primer foco, una acción para
            empezar, algunos libros y la brecha con tu percepción. Puedes volver a cualquier paso cuando quieras.
          </span>
        </li>
      </ol>
      <p className="instructions__note">
        La nota de un área aparece en la rueda cuando completas sus 12 preguntas; hasta entonces, los
        parciales son orientativos. Puedes dejar un área a medias y volver más tarde: el ranking bajo la rueda
        sugiere hasta tres áreas por las que empezar.
      </p>
    </article>
  );
}

const AREA_STEPS = [
  { id: "initial", label: "Evaluación inicial" },
  { id: "quiz", label: "Cuestionario" },
  { id: "result", label: "Resultado" },
];

export function SectionStepper({ area, step, complete, onStep }) {
  return (
    <nav className="stepper" aria-label={`Pasos de ${area.name}`} style={{ "--aspect-color": areaColor(area) }}>
      <span className="stepper__area">{area.name}</span>
      <ol className="stepper__list">
        {AREA_STEPS.map((item, i) => {
          const active = item.id === step;
          return (
            <li key={item.id} className="stepper__item">
              <button
                type="button"
                className={`stepper__button${active ? " is-active" : ""}`}
                aria-current={active ? "step" : undefined}
                aria-label={`Ir a ${item.label.toLowerCase()}`}
                disabled={item.id === "result" && !complete}
                onClick={() => onStep(item.id)}
              >
                <span className="stepper__index" aria-hidden="true">{i + 1}</span>
                <span className="stepper__label">{item.label}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function Quiz({ qIndex, setQIndex, answers, onAnswer, onDone, areaIndex, tier = TIER }) {
  const areaQuestions = questionsForTier(tier, areaIndex != null ? areas[areaIndex].id : undefined);
  const current = areaQuestions[qIndex];
  const area = areas.find((a) => a.id === current.areaId);
  const options = optionsFor(current);

  return (
    <article className="question" key={current.id} style={{ "--aspect-color": areaColor(area) }}>
      <p className="question__meta">
        <span className="question__badge">{area.name}</span>
        <span>{current.dimension}</span>
        <span className="question__count">
          {qIndex + 1}/{areaQuestions.length}
        </span>
      </p>

      <h3 className="question__text">{current.text}</h3>

      {area.id === "trabajo" && <p className="hint">Piensa en tu actividad profesional actual. Si estás en búsqueda, formación o pausa, toma como referencia tu actividad actual o tu experiencia profesional más reciente y mantén esa referencia durante el bloque.</p>}
      {area.questionnaireHint && <p className="hint">{area.questionnaireHint}</p>}
      {current.scored === false && <p className="hint">Esta respuesta aporta contexto y no modifica tu puntuación.</p>}
      <div className={`scale scale--${typeof options[0].value === "number" ? "rating" : "choices"}`} role="radiogroup" aria-label={current.text}>
        {options.map((opt) => {
          const id = `${current.id}-${opt.value}`;
          return (
            <React.Fragment key={id}>
              <input
                className="scale__input"
                type="radio"
                id={id}
                name={current.id}
                checked={answers[current.id] === opt.value}
                onChange={() => onAnswer(current.id, opt.value)}
              />
              <label className="scale__label" htmlFor={id}>
                {opt.label}
              </label>
            </React.Fragment>
          );
        })}
      </div>

      {current.polarity === "negativa" && <p className="question__note">Pregunta inversa: responder menos suma más.</p>}

      <nav className="question__nav">
        <button type="button" className="btn btn--ghost" disabled={qIndex === 0} onClick={() => setQIndex(qIndex - 1)}>
          Anterior
        </button>
        <button
          type="button"
          className="btn"
          disabled={answers[current.id] === undefined}
          onClick={() => qIndex === areaQuestions.length - 1 ? onDone() : setQIndex(qIndex + 1)}
        >
          {qIndex === areaQuestions.length - 1 ? "Ver resumen" : "Siguiente"}
        </button>
      </nav>
    </article>
  );
}

export function SectionIntro({ area, onStart }) {
  const total = questionsForTier(TIER, area.id).length;
  return (
    <article className="section-intro" style={{ "--aspect-color": areaColor(area) }}>
      <p className="section-intro__eyebrow">Comenzar cuestionario</p>
      <h3 className="section-intro__title">{area.fullName}</h3>
      <p className="section-intro__desc">{area.desc}</p>
      <p className="section-intro__question">{area.question}</p>
      <div className="section-intro__meta">
        <span>{total} preguntas</span>
        <span>·</span>
        <span>{area.dimensions.length} dimensiones</span>
      </div>
      <p className="section-intro__desc">
        Miden cómo estás en este momento y todas suman para la nota del área, que aparece al responder la última.
      </p>
      <button type="button" className="btn" onClick={onStart}>
        Comenzar
      </button>
    </article>
  );
}

export function SectionSelfEval({ area, value, onChange, onStart }) {
  return (
    <article className="section-selfeval" style={{ "--aspect-color": areaColor(area) }}>
      <h3 className="section-selfeval__title">Tu percepción de {area.name}</h3>
      <p className="section-selfeval__desc">
        Antes de responder las preguntas, puntúa de 0 a 10 cómo crees que está este área actualmente.
      </p>
      <div className="section-selfeval__row">
        <input
          type="range"
          min="0"
          max="10"
          step="1"
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={`Puntuación de ${area.name}`}
        />
        <span className="section-selfeval__value">{value}/10</span>
      </div>
      <button type="button" className="btn" onClick={onStart}>
        Continuar a las preguntas
      </button>
    </article>
  );
}

export function SectionSummary({ area, score, perception, onBack, backLabel = "Volver a la rueda", answers, tier = TIER }) {
  const result = detailedResult(area.id, answers, perception, tier);
  const extended = tier === "extended";

  return (
    <article className="section-summary" style={{ "--aspect-color": areaColor(area) }}>
      <h3 className="section-summary__title">Resultado de {area.name}</h3>
      <AreaDetail result={result} areaName={area.name} tier={tier} />
      {!extended && result.complete && <AreaNextStep area={area} score={result.score} />}
      {area.id === "finanzas" && result.complete && <FinanceRecommendations result={result} answers={extended ? answers : {}} defaultRoute={extended ? null : "grow"} />}
      <AreaSummaryBlock area={area} score={score} perception={perception} detail={result} />
      <button type="button" className="btn btn--ghost" onClick={onBack}>
        {backLabel}
      </button>
    </article>
  );
}

/** Una acción y los libros del área. Las bandas de la guía tienen un decimal, así que la nota se redondea antes. */
function AreaNextStep({ area, score }) {
  const action = guidanceFor(area.id, round1(score))?.actions[0];
  const books = areaBooks[area.id] ?? [];
  return <>
    {action && <div className="next-step" data-action>
      <h4 className="result__subtitle">Una acción para empezar</h4>
      <p className="result__band">{action}</p>
    </div>}
    {books.length > 0 && <div className="next-step">
      <h4 className="result__subtitle">Libros para profundizar</h4>
      <ul className="dimension-list">{books.map((book) => <li key={book.id} data-book>
        <strong>{book.title} · {book.author}</strong>
        <p>{book.description}</p>
        <a className="book-link" href={book.url} target="_blank" rel="noopener noreferrer">Ver en {book.provider} ↗</a>
      </li>)}</ul>
      <p className="hint">Lecturas orientativas, sin enlaces afiliados. No sustituyen la ayuda profesional.</p>
    </div>}
  </>;
}

/** Bloque de cierre de área: percepción, resultado y brecha. Único para el resumen del
 * cuestionario y para la cola de cada fila en la sección global. */
export function AreaSummaryBlock({ area, score, perception, detail }) {
  const level = scoreLevel(score, area.id);
  const gap = gapStatus(score, perception, area.id);
  const pending = score == null ? (detail?.answered > 0 ? "Pendiente de completar" : "Sin responder") : null;

  return (
    <div className="area-summary">
      <h4 className="result__subtitle">Percepción vs resultado</h4>
      <div className="section-summary__scores">
        <div className="section-summary__score">
          <span className="section-summary__label">Tu percepción</span>
          <span className="section-summary__value">{perception}/10</span>
        </div>
        <div className="section-summary__score">
          <span className="section-summary__label">Resultado</span>
          <span className="section-summary__value">{score != null ? `${round1(score)}/10` : "Pendiente"}</span>
        </div>
        <div className="section-summary__score">
          <span className="section-summary__label">Brecha</span>
          <span className="section-summary__value">{gap.gap != null ? `${gap.gap > 0 ? "+" : ""}${gap.gap}` : "—"}</span>
        </div>
      </div>
      <p className={`section-summary__level section-summary__level--${level.tone}`}>{pending ?? level.label}</p>
      <p className="result__gap">{gap.label}</p>
    </div>
  );
}

export function AreaDetail({ result, areaName, tier = TIER }) {
  const extended = tier === "extended";
  return <>
    {!result.complete && <p className="hint">Completa las {result.total} preguntas puntuables de {areaName} para ver su resultado en la rueda y compararlo con tu percepción. Las puntuaciones parciales por dimensión son orientativas.</p>}
    {result.summary && <p className="result__band"><strong>{result.summary.headline}</strong> {result.summary.body}</p>}
    {result.perceptionText && <p className="result__gap">{result.perceptionText}</p>}
    <h4 className="result__subtitle">Tus dimensiones</h4>
    <ul className="dimension-list">{result.dimensions.map((d) => <li key={d.name}>
      <strong>{d.name} · {d.score == null ? "Sin responder" : `${round1(d.score)}/10`}</strong>
      <span>{d.complete ? d.band.label : `Parcial: ${d.answered}/${d.total} respuestas`}</span>
      {d.text && <p>{d.text}</p>}
    </li>)}</ul>
    {extended && result.pattern && <p className="result__band"><strong>{result.pattern.headline}</strong> {result.pattern.text}</p>}
    {extended && result.complete && result.factors.length > 0 && <>
      <h4 className="result__subtitle">Señales provisionales en {areaName}</h4>
      <p className="hint">{result.factorNote}</p>
      <ul className="dimension-list">{result.factors.map((f) => <li key={f.name}><strong>{f.name} · {round1(f.score)}/10</strong><p>{f.text}</p></li>)}</ul>
    </>}
    {extended && <>
      <h4 className="result__subtitle">Tu contexto y prioridades</h4>
      {!result.contextComplete && <p className="hint">Quedan respuestas de contexto o prioridades por completar para personalizar esta lectura.</p>}
      {result.importance != null && <p className="result__gap">Prioridad de esta área: {result.importance}/10.</p>}
      {result.notes.length > 0 && <ul className="actions">{result.notes.map((note) => <li key={note}>{note}</li>)}</ul>}
    </>}
    {result.focus && <><h4 className="result__subtitle">Primer foco: {result.focus.name}</h4><p className="result__band">{result.focus.text}</p>{extended && <p className="result__gap">{result.summary.action_logic}</p>}</>}
  </>;
}

/* ---------------------------------------------------------------- ranking */

export function PriorityRanking({ selfEval, scores }) {
  const ranked = priorityOrder(scores, selfEval).slice(0, MAX_PRIORITIES);

  return (
    <section className="ranking" aria-label="Ranking sugerido de prioridad">
      <h2 className="ranking__title">Ranking sugerido</h2>
      {ranked.length === 0 ? (
        <p className="hint">Completa un área para ver su prioridad sugerida.</p>
      ) : (
        <ol className="ranking__list">
          {ranked.map((row, i) => (
            <li key={row.area.id} className="ranking__item" style={{ "--aspect-color": areaColor(row.area) }}>
              <span className="ranking__position" aria-hidden="true">{i + 1}</span>
              <span className="ranking__name">{row.area.name}</span>
              <span className={`dot dot--${row.level.tone}`} title={row.level.label} aria-label={row.level.label} />
              <span className="ranking__score">{round1(row.score)}/10</span>
              <span className="ranking__level">{row.level.label}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/* ----------------------------------------------------- prueba de Finanzas */

/** Finanzas completa sin cuenta. Las respuestas no salen del navegador. */
export function FinanceTrial({ onExit, onLogin }) {
  const areaIndex = areas.findIndex(({ id }) => id === TRIAL_AREA);
  const area = areas[areaIndex];
  const trialQuestions = questionsForTier(TIER, TRIAL_AREA);
  const nextOpen = (answers) => trialQuestions.findIndex((q) => answers[q.id] === undefined);
  const [progress, setProgress] = useState(() => loadTrial() ?? { answers: {}, perception: 5 });
  const [flow, setFlow] = useState(() => {
    const answered = Object.keys(progress.answers).length;
    return answered === 0 ? "intro" : nextOpen(progress.answers) === -1 ? "summary" : "questions";
  });
  const [qIndex, setQIndex] = useState(() => Math.max(0, nextOpen(progress.answers)));
  const [stored, setStored] = useState(true);
  const score = detailedResult(TRIAL_AREA, progress.answers, progress.perception, TIER).score;

  function update(next) {
    setProgress(next);
    setStored(saveTrial(next));
  }

  function handleStep(step) {
    if (step === "initial") setFlow("intro");
    else if (step === "result") setFlow("summary");
    else {
      setQIndex(Math.max(0, nextOpen(progress.answers)));
      setFlow("questions");
    }
  }

  function handleClear() {
    if (!window.confirm("¿Borrar de este dispositivo tus respuestas de la prueba? No se pueden recuperar.")) return;
    clearTrial();
    setProgress({ answers: {}, perception: 5 });
    setQIndex(0);
    setFlow("intro");
  }

  return (
    <main className="trial" aria-label="Prueba de Finanzas">
      <div className="trial__bar">
        {stored
          ? <p className="hint">Estás probando Finanzas sin cuenta. Tus respuestas se guardan solo en este dispositivo, sin cifrar.</p>
          : <p className="hint" role="alert">Este navegador no permite guardar: perderás tus respuestas al cerrar la página.</p>}
        <div className="trial__actions">
          <button type="button" className="header-link" onClick={onExit}>Volver al inicio</button>
          {Object.keys(progress.answers).length > 0 && <button type="button" className="header-link" onClick={handleClear}>Borrar mis respuestas</button>}
        </div>
      </div>
      <SectionStepper area={area} step={flow === "questions" ? "quiz" : flow === "summary" ? "result" : "initial"} complete={score != null} onStep={handleStep} />
      {flow === "intro" ? <SectionIntro area={area} onStart={() => setFlow("selfeval")} />
        : flow === "selfeval" ? <SectionSelfEval area={area} value={progress.perception} onChange={(perception) => update({ ...progress, perception })} onStart={() => handleStep("quiz")} />
        : flow === "questions" ? <Quiz qIndex={qIndex} setQIndex={setQIndex} answers={progress.answers} onAnswer={(id, value) => update({ ...progress, answers: { ...progress.answers, [id]: value } })} onDone={() => setFlow("summary")} areaIndex={areaIndex} />
        : <>
          <SectionSummary area={area} score={score} perception={progress.perception} answers={progress.answers} onBack={onExit} backLabel="Volver al inicio" />
          <TrialInvite onLogin={onLogin} />
        </>}
    </main>
  );
}

function TrialInvite({ onLogin }) {
  const names = areas.filter(({ id }) => id !== TRIAL_AREA).map(({ name }) => name);
  return (
    <section className="trial-invite ui-panel" aria-label="Regístrate">
      <h2 className="trial-invite__title">Regístrate para continuar con las demás áreas</h2>
      <p>Finanzas es una de las ocho áreas de tu rueda. Con una cuenta puedes completar también {new Intl.ListFormat("es").format(names)}, ver por cuál empezar y guardar tu progreso.</p>
      <p className="hint">Te registras con tu cuenta de Google. Después podrás elegir si añades a ella las respuestas de esta prueba.</p>
      <a className="btn trial-invite__link" href="/api/v1/auth/google" onClick={onLogin}>Registrarme con Google</a>
    </section>
  );
}

/** Ofrece pasar la prueba del dispositivo a la cuenta. Nada se sube sin que la persona lo pida. */
function TrialOffer({ onAdd, onDiscard }) {
  return (
    <div className="trial-offer" role="status">
      <p>Hay respuestas de Finanzas guardadas en este dispositivo. ¿Quieres añadirlas a tu cuenta?</p>
      <div className="trial__actions">
        <button type="button" className="btn" onClick={onAdd}>Añadir a mi cuenta</button>
        <button type="button" className="btn btn--ghost" onClick={onDiscard}>Descartar</button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- app */

/** Estado del guardado en la cuenta, aviso de solo lectura y botón para finalizar la evaluación. */
function SaveStatus({ sync, canFinish, onFinish, onNew }) {
  if (sync.status === "off" || sync.status === "loading") return null;
  if (sync.readOnly) {
    return (
      <p className="save-status" role="status">
        Estás viendo una evaluación finalizada: los cambios no se guardan.{" "}
        <button type="button" className="header-link" onClick={onNew}>Nueva evaluación</button>
      </p>
    );
  }
  return (
    <div className="save-status">
      {sync.status === "error"
        ? <p role="alert">No se pudo guardar tu progreso: {sync.error} <button type="button" className="header-link" onClick={sync.retry}>Reintentar</button></p>
        : <p role="status" aria-live="polite">{sync.status === "saving" ? "Guardando…" : sync.status === "saved" ? "Progreso guardado" : "Los cambios se guardan automáticamente."}</p>}
      {canFinish && <button type="button" className="btn btn--ghost" onClick={onFinish}>Finalizar evaluación</button>}
    </div>
  );
}

export default function App({ initialSession = { status: "checking" } }) {
  const [selfEval, setSelfEval] = useState(() => new Array(areas.length).fill(5));
  const [activeIndex, setActiveIndex] = useState(null);
  const [answers, setAnswers] = useState({});
  const [qIndex, setQIndex] = useState(0);
  const [openSection, setOpenSection] = useState("quiz");
  const [showEditor, setShowEditor] = useState(false);
  const [sectionFlow, setSectionFlow] = useState(null);
  const [transferStatus, setTransferStatus] = useState("");
  const [session, setSession] = useState(initialSession);
  const [loginDenied, setLoginDenied] = useState(false);
  const [sessionAttempt, setSessionAttempt] = useState(0);
  const catalog = useCatalog(session.status === "authenticated");
  useEffect(() => {
    // El catálogo activo puede tener otro número de áreas: la autoevaluación vuelve a su valor inicial.
    setSelfEval((current) => (current.length === areas.length ? current : new Array(areas.length).fill(5)));
  }, [catalog.version]);
  const [headerHeight, setHeaderHeight] = useState(0);
  const fileInput = useRef(null);
  const sessionRequest = useRef(null);
  const logoutInProgress = useRef(false);

  /* Bypass de solo desarrollo: ?dev-auth=1 salta el login real y entra como usuario dev.
     Opcional: ?dev-area=salud&dev-step=quiz para abrir directo la vista de preguntas de un área. */
  const devSearch = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const devAuth = import.meta.env.DEV && devSearch.get("dev-auth") === "1";
  const devArea = devSearch.get("dev-area");
  const devStep = devSearch.get("dev-step");

  const [showHistory, setShowHistory] = useState(false);
  const trialTransfer = useRef(null);
  const restoreProgressState = useCallback(({ answers: restoredAnswers, selfEval: restoredSelfEval }) => {
    // Otra evaluación sustituye la pantalla: un guardado posterior ya no confirma el paso de la prueba de Finanzas.
    trialTransfer.current = null;
    setAnswers(restoredAnswers);
    setSelfEval(restoredSelfEval);
    setActiveIndex(null);
    setSectionFlow(null);
    setQIndex(0);
    setOpenSection("quiz");
  }, []);
  // El progreso se guarda en la cuenta solo con sesión real, con el catálogo de la API (no con la copia empaquetada) y con permiso.
  const canSave = session.status === "authenticated" && !devAuth && catalog.status === "ready";
  const userId = session.user?.id ?? null;
  const consent = useConsent(canSave ? userId : null);
  const [declinedBy, setDeclinedBy] = useState(null);
  const askConsent = canSave && (consent.status === "needed" || consent.status === "error") && declinedBy !== userId;
  const keepLocal = useRef(false);
  const syncEnabled = canSave && consent.status === "granted";
  const sync = useProgressSync({ enabled: syncEnabled, catalogId: catalog.catalogId, answers, selfEval, apply: restoreProgressState, keepLocal });
  const syncLoading = (canSave && consent.status === "loading") || sync.status === "loading" || (syncEnabled && sync.status === "off");

  // Si entra otra cuenta en la misma pestaña, no hereda lo que respondió la anterior.
  const lastUserId = useRef(userId);
  useEffect(() => {
    if (userId === null || userId === lastUserId.current) return;
    const changed = lastUserId.current !== null;
    lastUserId.current = userId;
    if (!changed) return;
    keepLocal.current = false;
    setShowHistory(false);
    restoreProgressState({ answers: {}, selfEval: new Array(areas.length).fill(5) });
  }, [userId, restoreProgressState]);

  const [showTrial, setShowTrial] = useState(false);
  const [deviceTrial, setDeviceTrial] = useState(null);
  useEffect(() => { setDeviceTrial(loadTrial()); }, [session.status, showTrial]);
  const canOfferTrial = deviceTrial && Object.keys(deviceTrial.answers).length > 0 && syncEnabled && !syncLoading && sync.status !== "error" && !sync.readOnly
    && !questionsForTier(TIER, TRIAL_AREA).some((q) => answers[q.id] !== undefined);

  function discardTrial() {
    clearTrial();
    setDeviceTrial(null);
  }

  function addTrialToAccount() {
    // Con otro guardado ya hecho o en marcha hay que esperar a que empiece el que lleva estas respuestas.
    trialTransfer.current = sync.status === "idle" ? "saving" : "pending";
    setAnswers((current) => ({ ...current, ...deviceTrial.answers }));
    handleSelf(areas.findIndex(({ id }) => id === TRIAL_AREA), deviceTrial.perception);
  }

  // La copia del dispositivo se borra solo cuando la cuenta confirma que la ha guardado.
  useEffect(() => {
    if (trialTransfer.current === "pending" && sync.status === "saving") trialTransfer.current = "saving";
    else if (trialTransfer.current === "saving" && sync.status === "saved") {
      trialTransfer.current = null;
      discardTrial();
    }
  }, [sync.status]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("login") !== "denied") return;
    setLoginDenied(true);
    params.delete("login");
    const query = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
  }, []);

  useEffect(() => {
    function refresh() {
      if (logoutInProgress.current) return;
      if (devAuth) {
        setSession({ status: "authenticated", user: { id: "dev-user", email: "dev@local" } });
        return;
      }
      sessionRequest.current?.abort();
      const controller = new AbortController();
      sessionRequest.current = controller;
      loadSession(fetch, controller.signal).then((user) => {
        if (!controller.signal.aborted) setSession(user ? { status: "authenticated", user } : { status: "anonymous" });
      }).catch(() => {
        if (controller.signal.aborted) return;
        // Un fallo al revalidar no cierra la sesión: se mantiene la pantalla y la cabecera avisa.
        setSession((current) => current.status === "authenticated" ? { ...current, refreshError: true } : { status: "error" });
      });
    }
    function onVisibilityChange() {
      if (document.visibilityState === "visible") refresh();
    }
    refresh();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      sessionRequest.current?.abort();
    };
  }, [sessionAttempt]);

  /* Navegación directa de desarrollo: si se pide dev-area y dev-step, se abre el área y paso solicitados. */
  useEffect(() => {
    if (!devAuth || !devArea || session.status !== "authenticated") return;
    const idx = areas.findIndex((a) => a.id === devArea);
    if (idx === -1) return;
    setActiveIndex(idx);
    if (devStep === "quiz") {
      setSectionFlow("questions");
      const areaQuestions = questionsForTier(TIER, areas[idx].id);
      const firstOpen = areaQuestions.findIndex((q) => answers[q.id] === undefined);
      setQIndex(firstOpen === -1 ? 0 : firstOpen);
    } else if (devStep === "result") {
      setSectionFlow("summary");
    } else {
      setSectionFlow("intro");
    }
  }, [devAuth, devArea, devStep, session.status, answers]);

  const scores = useMemo(() => areaScores(answers, TIER), [answers, catalog.version]);

  const tierQuestions = questionsForTier(TIER);
  const answered = tierQuestions.filter((q) => answers[q.id] !== undefined).length;
  const progress = Math.round((answered / tierQuestions.length) * 100);

  function handleSelf(i, value) {
    setSelfEval((prev) => {
      const next = [...prev];
      next[i] = Number(value);
      return next;
    });
  }

  function handleAnswer(id, value) {
    setAnswers((prev) => ({ ...prev, [id]: value }));
  }

  function handleLogin(event) {
    if (hasUnsavedProgress(answers, selfEval) && !window.confirm(
      "Tu progreso solo está en esta página y se perderá al iniciar sesión. Puedes exportarlo antes de continuar. ¿Quieres continuar?",
    )) event.preventDefault();
  }

  async function handleLogout() {
    if (logoutInProgress.current) return;
    logoutInProgress.current = true;
    sessionRequest.current?.abort();
    setSession((current) => ({ ...current, loggingOut: true, logoutError: false }));
    try {
      await endSession();
      setSession({ status: "anonymous", focusAfterLogout: true });
    } catch {
      setSession((current) => ({ ...current, loggingOut: false, logoutError: true }));
    } finally {
      logoutInProgress.current = false;
    }
  }

  function handleStartSection(areaIdx) {
    setActiveIndex(areaIdx);
    const areaQuestions = questionsForTier(TIER, areas[areaIdx].id);
    const firstOpen = areaQuestions.findIndex((q) => answers[q.id] === undefined);
    if (scores[areaIdx] != null) setSectionFlow("summary");
    else if (areaQuestions.some((q) => answers[q.id] !== undefined)) {
      setQIndex(firstOpen);
      setSectionFlow("questions");
    } else setSectionFlow("intro");
    setOpenSection("quiz");
  }

  function handleExport() {
    try {
      const blob = new Blob([exportProgress(answers, selfEval)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `rueda-de-la-vida-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
      setTransferStatus("Progreso exportado. Guarda el archivo en un lugar privado.");
    } catch (error) {
      setTransferStatus(`No se pudo exportar: ${error.message}`);
    }
  }

  async function handleImport(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      if (file.size > MAX_PROGRESS_FILE_SIZE) throw new Error("El archivo supera el límite de 1 MB.");
      const restored = importProgress(await file.text());
      if (!window.confirm("¿Sustituir el progreso actual por el del archivo? Esta acción no se puede deshacer.")) {
        setTransferStatus("Importación cancelada; tu progreso no ha cambiado.");
        return;
      }
      setAnswers(restored.answers);
      setSelfEval(restored.selfEval);
      setActiveIndex(null);
      setSectionFlow(null);
      setQIndex(0);
      setOpenSection("quiz");
      setTransferStatus("Progreso importado. Selecciona un área para continuar o ver sus resultados y recursos actualizados.");
    } catch (error) {
      setTransferStatus(`No se pudo importar: ${error.message}`);
    } finally {
      event.target.value = "";
    }
  }

  function handleSectionSelfEval() {
    setSectionFlow("questions");
    setQIndex(0);
  }

  function handleSectionDone() {
    setSectionFlow("summary");
  }

  function handleStep(step) {
    if (activeIndex == null) return;
    if (step === "initial") {
      setSectionFlow("intro");
      return;
    }
    if (step === "quiz") {
      const areaQuestions = questionsForTier(TIER, areas[activeIndex].id);
      const firstOpen = areaQuestions.findIndex((q) => answers[q.id] === undefined);
      setQIndex(firstOpen === -1 ? 0 : firstOpen);
      setSectionFlow("questions");
      return;
    }
    if (step === "result") setSectionFlow("summary");
  }

  const areaStep = sectionFlow === "questions" ? "quiz" : sectionFlow === "summary" ? "result" : "initial";
  const signedIn = session.status === "authenticated";

  /* Rutas de páginas públicas: legales y contacto */
  const pathname = typeof window !== "undefined" ? window.location.pathname : "/";
  const isLegalRoute = ["/cookies", "/privacidad", "/aviso-legal"].includes(pathname);
  const isContactRoute = pathname === "/contacto";
  const isFrontdeskRoute = pathname === "/frontdesk";
  const legalSlug = isLegalRoute ? pathname.slice(1) : null;

  function handleBackToWheel() {
    setSectionFlow(null);
    setActiveIndex(null);
    setOpenSection("quiz");
  }

  function reset() {
    setAnswers({});
    setSelfEval(defaultSelfEval());
    setQIndex(0);
    setOpenSection("quiz");
    setSectionFlow(null);
    setActiveIndex(null);
  }

  const confirmLoss = () => window.confirm(
    "Tu progreso no está guardado en tu cuenta: se borrarán tus respuestas y percepciones. Puedes cancelar y exportarlo antes. ¿Quieres continuar?",
  );

  async function handleNew() {
    if (sync.status === "off") {
      if (hasUnsavedProgress(answers, selfEval) && !confirmLoss()) return;
      reset();
    } else if (!await sync.newEvaluation({ confirmLoss })) return;
    setShowHistory(false);
    setTransferStatus("");
  }

  async function handleOpenEvaluation(id) {
    if (await sync.openEvaluation(id, { confirmLoss })) setShowHistory(false);
  }

  async function handleAcceptConsent() {
    // Lo respondido sin guardar pasa a la cuenta; no lo sustituye la evaluación que hubiera en curso.
    keepLocal.current = hasUnsavedProgress(answers, selfEval);
    setTransferStatus("");
    await consent.grant();
  }

  async function handleWithdrawConsent() {
    if (!window.confirm("Se borrarán definitivamente todas las evaluaciones guardadas en tu cuenta y dejaremos de guardar tus respuestas. Puedes cancelar y exportar antes tu progreso. ¿Quieres continuar?")) return;
    const wasSaving = consent.status === "granted";
    if (!await consent.withdraw()) {
      setTransferStatus("No se pudieron borrar tus respuestas ni retirar tu permiso. Inténtalo de nuevo.");
      return;
    }
    if (wasSaving) restoreProgressState({ answers: {}, selfEval: new Array(areas.length).fill(5) });
    setShowHistory(false);
    setDeclinedBy(null);
    setTransferStatus("Hemos borrado tus respuestas guardadas. Ya no guardamos nada en tu cuenta.");
  }

  function handleFinish() {
    if (window.confirm("¿Finalizar la evaluación? Quedará guardada en tu historial y ya no podrás modificar sus respuestas.")) sync.complete();
  }

  const allAreasScored = scores.length > 0 && scores.every((score) => score != null);

  return (
    <div className="app" style={{ "--app-header-height": `${headerHeight}px` }}>
      <AppHeader
        session={session}
        onWithdraw={syncEnabled ? handleWithdrawConsent : undefined}
        hasEditor={Boolean(LocalQuestionEditor)}
        showEditor={showEditor}
        onEdit={() => setShowEditor(true)}
        onExport={handleExport}
        onImport={() => fileInput.current?.click()}
        onHistory={() => (canSave && !syncEnabled ? setDeclinedBy(null) : setShowHistory(true))}
        onNew={handleNew}
        onLogin={handleLogin}
        onLogout={handleLogout}
        onRetry={() => { if (!signedIn) setSession({ status: "checking" }); setSessionAttempt((attempt) => attempt + 1); }}
        onHeightChange={setHeaderHeight}
      />
      <input ref={fileInput} type="file" accept=".json,application/json" aria-label="Archivo JSON de progreso" hidden onChange={handleImport} />
      {signedIn && catalog.status === "fallback" && <p className="hint app__catalog-note" role="status">No se pudo cargar el catálogo en línea; se usa la copia local.</p>}
      {signedIn && <div className="app__transfer-note">
        <p>{sync.status === "off"
          ? "El archivo JSON contiene tus respuestas y no está cifrado. Guárdalo en un lugar privado; en este momento el progreso no se guarda en tu cuenta."
          : "Tu progreso se guarda en tu cuenta mientras respondes. El archivo JSON es una copia de seguridad: contiene tus respuestas y no está cifrado, guárdalo en un lugar privado."}</p>
        {canSave && !askConsent && (consent.status === "needed" || consent.status === "error") && <button type="button" className="header-link" onClick={() => setDeclinedBy(null)}>Guardar en mi cuenta</button>}
        <p role="status" aria-live="polite">{transferStatus}</p>
        {canOfferTrial && <TrialOffer onAdd={addTrialToAccount} onDiscard={discardTrial} />}
        <SaveStatus sync={sync} canFinish={allAreasScored} onFinish={handleFinish} onNew={handleNew} />
      </div>}

      {isFrontdeskRoute ? <Frontdesk /> : isLegalRoute ? <LegalPage slug={legalSlug} /> : isContactRoute ? <ContactForm /> : showTrial && !signedIn ? <FinanceTrial onExit={() => setShowTrial(false)} onLogin={handleLogin} /> : session.status === "anonymous" ? <Welcome denied={loginDenied} onTrial={() => setShowTrial(true)} trialStarted={Boolean(deviceTrial && Object.keys(deviceTrial.answers).length)} /> : !signedIn ? null : catalog.status === "loading" || syncLoading ? <p className="hint" role="status">Cargando cuestionario…</p> : askConsent ? <ConsentScreen consent={consent} onAccept={handleAcceptConsent} onDecline={() => setDeclinedBy(userId)} onErase={handleWithdrawConsent} /> : showHistory ? <EvaluationHistory currentId={sync.evaluationId} onOpen={handleOpenEvaluation} onClose={() => setShowHistory(false)} /> : showEditor && LocalQuestionEditor ? <React.Suspense fallback={<p className="hint">Cargando editor local…</p>}><LocalQuestionEditor onClose={() => setShowEditor(false)} /></React.Suspense> :
      <main className={`layout${activeIndex != null ? " is-focus" : ""}`}>
        <div className="layout__wheel">
          <Wheel selfEval={selfEval} scores={scores} activeIndex={activeIndex} onSelect={handleStartSection} onStartSection={handleStartSection} />
          <PriorityRanking selfEval={selfEval} scores={scores} />
        </div>

        <div className="layout__stack">
          <Section
            id="quiz"
            title={activeIndex == null ? "Cómo usar la rueda" : "Cuestionario"}
            summary={activeIndex == null ? "Selecciona un área en la rueda" : `${answered} de ${tierQuestions.length} respondidas`}
            open={openSection === "quiz"}
            onOpen={() => setOpenSection("quiz")}
            meter={activeIndex == null ? null : (
              <span className="progress" role="progressbar" aria-valuenow={progress} aria-valuemin="0" aria-valuemax="100">
                <span className="progress__bar" style={{ width: `${progress}%` }} />
              </span>
            )}
          >
            {activeIndex != null && (
              <SectionStepper
                area={areas[activeIndex]}
                step={areaStep}
                complete={scores[activeIndex] != null}
                onStep={handleStep}
              />
            )}
            {sectionFlow === "intro" && activeIndex != null ? (
              <SectionIntro area={areas[activeIndex]} onStart={() => setSectionFlow("selfeval")} />
            ) : sectionFlow === "selfeval" && activeIndex != null ? (
              <SectionSelfEval
                area={areas[activeIndex]}
                value={selfEval[activeIndex]}
                onChange={(v) => handleSelf(activeIndex, v)}
                onStart={handleSectionSelfEval}
              />
            ) : sectionFlow === "questions" && activeIndex != null ? (
              <Quiz
                qIndex={qIndex}
                setQIndex={setQIndex}
                answers={answers}
                onAnswer={handleAnswer}
                onDone={handleSectionDone}
                areaIndex={activeIndex}
              />
            ) : sectionFlow === "summary" && activeIndex != null ? (
              <SectionSummary
                area={areas[activeIndex]}
                score={scores[activeIndex]}
                perception={selfEval[activeIndex]}
                onBack={handleBackToWheel}
                answers={answers}
              />
            ) : (
              <WheelInstructions />
            )}
          </Section>
        </div>
      </main>
      }
      <Footer />
    </div>
  );
}
