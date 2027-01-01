import React, { useEffect, useRef, useState } from "react";

export function displayName(email) {
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+$/.test(email)) return "Mi cuenta";
  return email.slice(0, email.indexOf("@"));
}

export function AppHeader({ session, hasEditor, showEditor, onEdit, onExport, onImport, onHistory, onNew, onLogin, onLogout, onWithdraw, onRetry, onHeightChange }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const navToggleRef = useRef(null);
  const headerRef = useRef(null);
  const accountRef = useRef(null);
  const accountButtonRef = useRef(null);
  const loginRef = useRef(null);

  useEffect(() => {
    if (session.status === "anonymous" && session.focusAfterLogout) loginRef.current?.focus();
  }, [session.status, session.focusAfterLogout]);

  useEffect(() => {
    if (!onHeightChange || !headerRef.current) return;
    const header = headerRef.current;
    const measure = () => onHeightChange(header.getBoundingClientRect().height);
    measure();
    if (typeof window.ResizeObserver === "function") {
      const observer = new window.ResizeObserver(measure);
      observer.observe(header);
      return () => observer.disconnect();
    }
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [onHeightChange]);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOutside = (event) => {
      if (!accountRef.current?.contains(event.target)) setMenuOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [menuOpen]);

  useEffect(() => {
    if (!navOpen) return;
    const closeOnEscape = (event) => {
      if (event.key !== "Escape") return;
      setNavOpen(false);
      navToggleRef.current?.focus();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [navOpen]);

  function handleNavClick(event) {
    const target = event.target.closest?.("button, a");
    if (target && !target.classList.contains("account__toggle")) setNavOpen(false);
  }

  function handleAccountKeyDown(event) {
    if (event.key === "Escape" && menuOpen) {
      setMenuOpen(false);
      accountButtonRef.current?.focus();
    }
  }

  const signedIn = session.status === "authenticated";

  return (
    <header className="app__header" ref={headerRef}>
      <div className="app__brand">
        <img className="app__logo" src="/assets/logo-mark.svg" alt="" width="44" height="44" />
        <div>
          <h1 className="app__title">Rueda de la Vida</h1>
          <p className="app__subtitle">Medir · Priorizar · Actuar</p>
        </div>
      </div>
      <button type="button" className="app__menu-toggle" ref={navToggleRef} aria-controls="app-nav" aria-expanded={navOpen} aria-label={navOpen ? "Cerrar menú" : "Abrir menú"} onClick={() => setNavOpen((open) => !open)}>
        <span className="app__menu-icon" aria-hidden="true" />
      </button>
      {signedIn && session.refreshError && <p className="app__session-notice" role="status">No se pudo comprobar la sesión. <button type="button" className="header-link" onClick={onRetry}>Reintentar</button></p>}
      {navOpen && <div className="app__backdrop" onClick={() => setNavOpen(false)} />}
      <nav id="app-nav" className={`app__header-actions${navOpen ? " is-open" : ""}`} aria-label="Acciones principales" onClick={handleNavClick}>
        {signedIn && hasEditor && !showEditor && <button type="button" className="header-link" onClick={onEdit}>Editar preguntas</button>}
        {signedIn && <button type="button" className="header-link" onClick={onHistory}>Mis evaluaciones</button>}
        {signedIn && !showEditor && <button type="button" className="header-link" onClick={onNew}>Nueva evaluación</button>}
        {signedIn && <button type="button" className="header-link" onClick={onExport}>Exportar progreso</button>}
        {signedIn && <button type="button" className="header-link" onClick={onImport}>Importar progreso</button>}
        {session.status === "checking" && <span className="account-status" role="status">Comprobando sesión…</span>}
        {session.status === "anonymous" && <a ref={loginRef} className="header-login" href="/api/v1/auth/google" onClick={onLogin}>Iniciar sesión</a>}
        {session.status === "error" && <span className="account-error" role="status">No se pudo consultar la sesión. <button type="button" className="header-link" onClick={onRetry}>Reintentar</button></span>}
        {session.status === "authenticated" && (
          <div className="account" ref={accountRef} onKeyDown={handleAccountKeyDown} onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false);
          }}>
            <button type="button" ref={accountButtonRef} className="account__toggle" aria-expanded={menuOpen} aria-controls="account-menu" onClick={() => setMenuOpen((open) => !open)}>
              {displayName(session.user.email)} <span aria-hidden="true">▾</span>
            </button>
            {menuOpen && <div className="account__menu" id="account-menu">
              <span className="account__name">{displayName(session.user.email)}</span>
              {onWithdraw && <button type="button" className="account__logout" onClick={() => { setMenuOpen(false); onWithdraw(); }}>Retirar permiso y borrar respuestas</button>}
              <button type="button" className="account__logout" onClick={onLogout} disabled={session.loggingOut}>Cerrar sesión</button>
              {session.logoutError && <p className="account__error" role="alert">No se pudo cerrar la sesión.</p>}
            </div>}
          </div>
        )}
      </nav>
    </header>
  );
}
