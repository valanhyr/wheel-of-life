import React, { useState } from "react";

/** Si cambia lo que se acepta aquí, hay que cambiar CONSENT_VERSION en data/consent-client.js. */
export function ConsentScreen({ consent, onAccept, onDecline, onErase }) {
  const [adult, setAdult] = useState(false);
  const [ageError, setAgeError] = useState(false);

  function accept() {
    if (adult) onAccept();
    else setAgeError(true);
  }

  if (consent.status === "error") {
    return (
      <main className="consent ui-panel" aria-labelledby="consent-title">
        <h2 id="consent-title" className="consent__title">No se pudo comprobar tu permiso</h2>
        <p role="alert">Mientras tanto no guardamos nada en tu cuenta. Puedes reintentarlo o responder sin guardar.</p>
        <div className="consent__actions">
          <button type="button" className="btn" onClick={consent.retry}>Reintentar</button>
          <button type="button" className="btn consent__decline" onClick={onDecline}>Continuar sin guardar</button>
        </div>
      </main>
    );
  }
  return (
    <main className="consent ui-panel" aria-labelledby="consent-title">
      <h2 id="consent-title" className="consent__title">¿Guardamos tus respuestas en tu cuenta?</h2>
      <p>Tus respuestas hablan de tu salud, tus emociones, tus relaciones y tu dinero. Algunas pueden revelar datos de salud, que la ley protege de forma especial. Por eso solo las guardamos si tú lo aceptas.</p>
      <dl className="consent__details">
        <div><dt>Qué guardamos</dt><dd>Tus respuestas, la nota de 0 a 10 que das a cada área y las fechas de cada evaluación.</dd></div>
        <div><dt>Para qué</dt><dd>Para que puedas continuar otro día, ver tus resultados y consultar tus evaluaciones anteriores.</dd></div>
        <div><dt>Dónde y quién puede verlas</dt><dd>En la base de datos de la web, alojada en Cloudflare. La web solo te las muestra a ti, aunque quien la administra tiene acceso técnico a la base de datos.</dd></div>
        <div><dt>Hasta cuándo</dt><dd>Hasta que retires el permiso o pasen 2 años sin actividad en tu cuenta. Puedes retirarlo cuando quieras desde el menú de tu cuenta, y entonces se borran todas tus evaluaciones.</dd></div>
      </dl>
      <p>Si no aceptas, puedes responder igualmente. Tus respuestas se perderán al cerrar o recargar la página, salvo que las exportes a un archivo.</p>
      {consent.saved > 0 && (
        <div className="consent__saved">
          <p>Ya tienes respuestas guardadas de antes de pedirte este permiso. Si aceptas, las conservamos. Si no, puedes borrarlas ahora.</p>
          <button type="button" className="header-link" disabled={consent.busy} onClick={onErase}>Borrar las respuestas guardadas</button>
        </div>
      )}
      <div className="consent__age">
        <label><input type="checkbox" checked={adult} aria-invalid={ageError} aria-describedby={ageError ? "consent-age-error" : undefined} onChange={(event) => { setAdult(event.target.checked); setAgeError(false); }} /> Tengo 18 años o más</label>
        {ageError && <p id="consent-age-error" role="alert">Para guardar tus respuestas, confirma que tienes 18 años o más.</p>}
      </div>
      {consent.error && <p role="alert">{consent.error}</p>}
      <div className="consent__actions">
        <button type="button" className="btn" disabled={consent.busy} onClick={accept}>Acepto que se guarden mis respuestas</button>
        <button type="button" className="btn consent__decline" disabled={consent.busy} onClick={onDecline}>Continuar sin guardar</button>
      </div>
      <p className="hint"><a href="/privacidad" target="_blank" rel="noopener">Leer la política de privacidad</a> (se abre en otra pestaña)</p>
    </main>
  );
}
