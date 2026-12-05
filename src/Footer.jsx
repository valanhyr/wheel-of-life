import { useEffect, useState } from "react";
import { fetchFooterContent } from "./services/footerService";

const ICONS = {
  instagram: <path d="M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Zm5 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm5.5-2.2a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Z" />,
  linkedin: <path d="M4.5 3a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6ZM3 8.5h3V21H3V8.5Zm5 0h2.9v1.7c.5-.9 1.7-2 3.6-2 3.2 0 3.7 2.1 3.7 4.8V21h-3v-6.9c0-1.6 0-3-1.8-3s-2.4 1.4-2.4 2.9V21H8V8.5Z" />,
  youtube: <path d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4a2.5 2.5 0 0 0-1.8 1.8C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8C22 15.2 22 12 22 12s0-3.2-.4-4.8ZM10 15V9l5.2 3L10 15Z" />,
};

const isExternal = (url) => /^https?:\/\//i.test(url);

export function FooterView({ status, content }) {
  if (status === "loading") return <footer className="footer footer--loading" aria-busy="true" aria-label="Pie de página" />;
  if (status !== "ready" || !content) return <footer className="footer footer--minimal" aria-label="Pie de página" />;
  const { brand, social, links, resources, legal, copyright } = content;
  return (
    <footer className="footer bleed" aria-label="Pie de página">
      <div className="footer__grid">
        <div className="footer__col footer__brand">
          <p className="footer__title">{brand.title}</p>
          <p className="footer__subtitle">{brand.subtitle}</p>
          {social.length > 0 && (
            <ul className="footer__social">
              {social.map((item) => (
                <li key={item.id}>
                  <a href={item.url} aria-label={item.label} target="_blank" rel="noopener noreferrer">
                    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="currentColor">{ICONS[item.id]}</svg>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
        {links.length > 0 && (
          <nav className="footer__col" aria-label="Enlaces del sitio">
            <h2 className="footer__heading">Enlaces</h2>
            <ul>{links.map((link) => <li key={link.url}><a href={link.url}>{link.label}</a></li>)}</ul>
          </nav>
        )}
        {resources.items.length > 0 && (
          <div className="footer__col">
            <h2 className="footer__heading">Recursos</h2>
            <ul>
              {resources.items.map((item) => (
                <li key={item.url}><a href={item.url} target="_blank" rel="sponsored noopener noreferrer">{item.label}</a></li>
              ))}
            </ul>
            {resources.disclosure && <p className="footer__disclosure">{resources.disclosure}</p>}
          </div>
        )}
      </div>
      <div className="footer__legal">
        {legal.length > 0 && (
          <nav aria-label="Información legal">
            <ul>{legal.map((link) => <li key={link.url}><a href={link.url} {...(isExternal(link.url) ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{link.label}</a></li>)}</ul>
          </nav>
        )}
        {copyright && <p>{copyright}</p>}
      </div>
    </footer>
  );
}

export function Footer() {
  const [state, setState] = useState({ status: "loading", content: null });
  useEffect(() => {
    const controller = new AbortController();
    fetchFooterContent({ signal: controller.signal })
      .then((content) => setState({ status: "ready", content }))
      .catch((error) => { if (error.name !== "AbortError") setState({ status: "error", content: null }); });
    return () => controller.abort();
  }, []);
  return <FooterView status={state.status} content={state.content} />;
}

export default Footer;
