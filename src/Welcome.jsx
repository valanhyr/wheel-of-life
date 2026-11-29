import React from "react";
import { areas } from "./data/scoring";

const RINGS = 10;
const VIEW = 120;
const CENTER = VIEW / 2;
const MAX_R = 50;
const SAMPLE_LEVELS = [8, 6, 9, 5, 7, 4, 8, 6];

function polar(r, angle) {
  return [CENTER + r * Math.cos(angle), CENTER + r * Math.sin(angle)];
}

function sectorPath(index, ring) {
  const rOuter = (ring / RINGS) * MAX_R;
  const rInner = ((ring - 1) / RINGS) * MAX_R;
  const start = (index / areas.length) * Math.PI * 2 - Math.PI / 2;
  const end = ((index + 1) / areas.length) * Math.PI * 2 - Math.PI / 2;
  const [x1, y1] = polar(rInner, start);
  const [x2, y2] = polar(rOuter, start);
  const [x3, y3] = polar(rOuter, end);
  const [x4, y4] = polar(rInner, end);
  return `M ${x1} ${y1} L ${x2} ${y2} A ${rOuter} ${rOuter} 0 0 1 ${x3} ${y3} L ${x4} ${y4} A ${rInner} ${rInner} 0 0 0 ${x1} ${y1} Z`;
}

export function WheelHero() {
  return (
    <svg className="welcome__hero" viewBox={`0 0 ${VIEW} ${VIEW}`} role="img" aria-label="Ilustración de la rueda de la vida con sus ocho áreas">
      <defs>
        <radialGradient id="heroGlow" cx="50%" cy="50%" r="50%">
          <stop offset="60%" stopColor="rgba(109,40,217,0)" />
          <stop offset="100%" stopColor="rgba(6,182,212,0.22)" />
        </radialGradient>
      </defs>
      <circle cx={CENTER} cy={CENTER} r={MAX_R + 6} fill="url(#heroGlow)" />
      {areas.map((area, a) => {
        const level = SAMPLE_LEVELS[a % SAMPLE_LEVELS.length];
        const rings = [];
        for (let ring = RINGS; ring >= 1; ring--) {
          rings.push(
            <path
              key={ring}
              className="welcome__sector"
              d={sectorPath(a, ring)}
              fill={level >= ring ? area.color : "rgba(255,255,255,0.035)"}
            />,
          );
        }
        return <g key={area.id}>{rings}</g>;
      })}
    </svg>
  );
}

export function Welcome({ denied = false }) {
  return (
    <main className="welcome">
      <div className="welcome__copy">
        {denied && (
          <p className="welcome__denied" role="alert">
            Esta cuenta no tiene acceso todavía. Inicia sesión con una cuenta autorizada.
          </p>
        )}
        <h2 className="welcome__title">Descubre el equilibrio de tu vida</h2>
        <p className="welcome__subtitle">Mide, compara y prioriza las áreas que más importan.</p>
        <p className="welcome__description">
          La Rueda de la Vida te ayuda a visualizar cómo estás en ocho áreas clave, como salud, finanzas, trabajo o relaciones,
          a detectar desequilibrios y a decidir en qué enfocarte primero. Inicia sesión desde la cabecera para empezar.
        </p>
      </div>
      <WheelHero />
    </main>
  );
}
