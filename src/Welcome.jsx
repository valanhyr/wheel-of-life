import React from "react";
import { areas } from "./data/scoring";

const VIEW = 120;
const CENTER = VIEW / 2;
const MAX_R = 42;
const SAMPLE_LEVELS = [8, 6, 9, 5, 7, 4, 8, 6];

function polar(r, angle) {
  return [CENTER + r * Math.cos(angle), CENTER + r * Math.sin(angle)];
}

function petalPath(index, level) {
  const radius = 14 + (MAX_R - 14) * level / 10;
  const start = (index / areas.length) * Math.PI * 2 - Math.PI / 2 + 0.045;
  const end = ((index + 1) / areas.length) * Math.PI * 2 - Math.PI / 2 - 0.045;
  const [x1, y1] = polar(14, start);
  const [x2, y2] = polar(radius, start);
  const [x3, y3] = polar(radius, end);
  const [x4, y4] = polar(14, end);
  return `M ${x1} ${y1} L ${x2} ${y2} A ${radius} ${radius} 0 0 1 ${x3} ${y3} L ${x4} ${y4} A 14 14 0 0 0 ${x1} ${y1} Z`;
}

export function WheelHero() {
  return (
    <svg className="welcome__hero" viewBox={`0 0 ${VIEW} ${VIEW}`} role="img" aria-label="Ilustración de la rueda de la vida con sus ocho áreas">
      {areas.map((area, a) => {
        const level = SAMPLE_LEVELS[a % SAMPLE_LEVELS.length];
        return <path key={area.id} className="welcome__sector" d={petalPath(a, level)} fill={`var(--area-${area.id})`} />;
      })}
      <circle className="wheel__hub" cx={CENTER} cy={CENTER} r="12" />
      <text className="wheel__hub-value" x={CENTER} y={CENTER - 1} textAnchor="middle">6,6</text>
      <text className="wheel__hub-caption" x={CENTER} y={CENTER + 5} textAnchor="middle">MEDIA</text>
    </svg>
  );
}

export function Welcome({ denied = false, onTrial, trialStarted = false }) {
  return (
    <main className="welcome">
      <div className="welcome__copy">
        {denied && (
          <p className="welcome__denied" role="alert">
            Esta cuenta no tiene acceso todavía. Inicia sesión con una cuenta autorizada. Mientras tanto, puedes probar Finanzas.
          </p>
        )}
        <h2 className="welcome__title">Descubre el equilibrio de tu vida</h2>
        <p className="welcome__subtitle">Mide, prioriza y actúa en las áreas que más importan.</p>
        <p className="welcome__description">
          La Rueda de la Vida te ayuda a visualizar cómo estás en ocho áreas clave, como salud, finanzas, trabajo o relaciones,
          a detectar desequilibrios y a decidir en qué enfocarte primero. Inicia sesión desde la cabecera para empezar.
        </p>
        {onTrial && (
          <div className="welcome__trial">
            <button type="button" className="btn" onClick={onTrial}>
              {trialStarted ? "Continuar mi prueba de Finanzas" : "Probar Finanzas sin registrarme"}
            </button>
            <p className="hint">12 preguntas. Tus respuestas se guardan solo en este dispositivo.</p>
          </div>
        )}
      </div>
      <WheelHero />
    </main>
  );
}
