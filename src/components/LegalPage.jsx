import React from "react";
import legalPages from "../data/legal-pages.json";

export function LegalPage({ slug }) {
  const page = legalPages.pages[slug];

  if (!page) {
    return (
      <article className="ui-section legal-page">
        <h1 className="ui-text">Página no encontrada</h1>
        <p className="ui-subtitle">La página legal solicitada no existe.</p>
      </article>
    );
  }

  return (
    <article className="ui-section legal-page">
      <h1 className="ui-text">{page.title}</h1>
      <p className="ui-subtitle">{page.intro}</p>
      <p className="legal-page__date"><strong>Entrada en vigor:</strong> {page.effectiveDate}</p>
      <section className="legal-page__sections">
        {page.sections.map((section, i) => (
          <div key={i} className="legal-page__section">
            <h2 className="legal-page__heading">{section.heading}</h2>
            <p>{section.content}</p>
          </div>
        ))}
      </section>
    </article>
  );
}
