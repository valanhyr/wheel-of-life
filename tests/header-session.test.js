import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { Window } from "happy-dom";
import { loadSession, endSession, hasUnsavedProgress } from "../src/data/auth-client.js";

test("session client returns the authenticated user and distinguishes 401", async () => {
  const user = { id: "user-1", email: "ana@example.com" };
  const load = async (url, options) => {
    assert.equal(url, "/api/v1/me");
    assert.equal(options.credentials, "same-origin");
    return Response.json({ user });
  };
  assert.deepEqual(await loadSession(load), user);
  assert.equal(await loadSession(async () => new Response(null, { status: 401 })), null);
  assert.deepEqual(await loadSession(async () => Response.json({ user: { id: "legacy", email: null } })), { id: "legacy", email: null });
});

test("session client rejects outages, malformed responses and network errors", async () => {
  await assert.rejects(loadSession(async () => new Response(null, { status: 503 })));
  await assert.rejects(loadSession(async () => Response.json({ user: {} })));
  await assert.rejects(loadSession(async () => { throw new Error("offline"); }));
});

test("logout requires a successful API response", async () => {
  await endSession(async (url, options) => {
    assert.equal(url, "/api/v1/auth/logout");
    assert.equal(options.method, "POST");
    assert.equal(options.credentials, "same-origin");
    return new Response(null, { status: 204 });
  });
  await assert.rejects(endSession(async () => new Response(null, { status: 403 })));
});

test("progress detection includes answers and changed initial perceptions", () => {
  assert.equal(hasUnsavedProgress({}, [5, 5, 5, 5, 5, 5, 5, 5]), false);
  assert.equal(hasUnsavedProgress({ SAL_HAB_01: "a_veces" }, [5, 5, 5, 5, 5, 5, 5, 5]), true);
  assert.equal(hasUnsavedProgress({}, [5, 5, 5, 5, 5, 7, 5, 5]), true);
});

test("header renders real session states and the part of the email before @", async () => {
  const server = await createServer({ configFile: false, cacheDir: "node_modules/.vite-header-tests", optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: "custom" });
  try {
    const { AppHeader, displayName } = await server.ssrLoadModule("/src/AppHeader.jsx");
    assert.equal(displayName("ana@example.com"), "ana");
    assert.equal(displayName(null), "Mi cuenta");
    assert.equal(displayName("no-email"), "Mi cuenta");
    assert.equal(displayName("@example.com"), "Mi cuenta");
    const render = (session) => renderToStaticMarkup(React.createElement(AppHeader, { session }));
    const anonymous = render({ status: "anonymous" });
    assert.match(anonymous, /Iniciar sesión/);
    assert.match(anonymous, /href="\/api\/v1\/auth\/google"/);
    assert.match(anonymous, /Rueda de la Vida/);
    const signedIn = render({ status: "authenticated", user: { id: "1", email: "ana@example.com" } });
    assert.match(signedIn, />ana\s*</);
    assert.doesNotMatch(signedIn, /Iniciar sesión/);
    assert.match(render({ status: "authenticated", user: { id: "1", email: null } }), /Mi cuenta/);
    const error = render({ status: "error" });
    assert.match(error, /No se pudo consultar la sesión/);
    assert.doesNotMatch(error, /Iniciar sesión/);
  } finally {
    await server.close();
  }
});

async function withApp(fetchImpl, check, beforeRender = () => {}) {
  const window = new Window({ url: "http://127.0.0.1:5173/" });
  beforeRender(window);
  const original = new Map();
  const globals = { window, document: window.document, navigator: window.navigator, IS_REACT_ACT_ENVIRONMENT: true,
    fetch: (url, options) => (url === "/assets/footer.json" ? Promise.resolve(new Response(null, { status: 404 })) : fetchImpl(url, options)) };
  for (const [key, value] of Object.entries(globals)) {
    original.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  const server = await createServer({ configFile: false, cacheDir: "node_modules/.vite-header-tests", optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: "custom" });
  let root;
  try {
    const { default: App } = await server.ssrLoadModule("/src/App.jsx");
    const { createRoot } = await import("react-dom/client");
    const container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    await React.act(async () => { root.render(React.createElement(App)); });
    const click = async (element) => {
      assert.ok(element, "expected an interactive element");
      await React.act(async () => {
        if (typeof element.click === "function") element.click();
        else element.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
      });
    };
    const button = (text) => [...document.querySelectorAll("button")].find((item) => item.textContent.trim() === text);
    await check({ window, document, click, button });
  } finally {
    if (root) await React.act(async () => root.unmount());
    await server.close();
    await window.happyDOM.abort();
    for (const [key, descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}

test("the app shows Google login only after the API reports no session", async () => {
  await withApp(async () => new Response(null, { status: 401 }), async ({ document }) => {
    const login = document.querySelector('a[href="/api/v1/auth/google"]');
    assert.ok(login, "the login action must appear for an unauthenticated session");
    assert.match(login.textContent, /Iniciar sesión/);
  });
});

test("login asks before abandoning questionnaire answers and respects cancellation", async () => {
  let signedIn = true;
  const fetchImpl = async (url) => {
    if (url === "/api/v1/auth/logout") { signedIn = false; return new Response(null, { status: 204 }); }
    return signedIn ? Response.json({ user: { id: "user-1", email: "ana@example.com" } }) : new Response(null, { status: 401 });
  };
  await withApp(fetchImpl, async ({ window, document, click, button }) => {
    await click(document.querySelector('[aria-label="Comenzar cuestionario de Salud"]'));
    await click(button("Comenzar"));
    await click(button("Continuar a las preguntas"));
    await click(document.querySelector('input[type="radio"]'));
    await click(document.querySelector(".account__toggle"));
    await click(button("Cerrar sesión"));
    let prompt = "";
    window.confirm = (message) => { prompt = message; return false; };
    const login = document.querySelector('a[href="/api/v1/auth/google"]');
    const event = new window.MouseEvent("click", { bubbles: true, cancelable: true });
    await React.act(async () => { login.dispatchEvent(event); });
    assert.equal(event.defaultPrevented, true);
    assert.match(prompt, /export/i);
  });
});

test("logout returns to the welcome page and hides the wheel", async () => {
  const fetchImpl = async (url, options) => {
    if (url === "/api/v1/me") return Response.json({ user: { id: "user-1", email: "ana@example.com" } });
    assert.equal(url, "/api/v1/auth/logout");
    assert.equal(options.method, "POST");
    return new Response(null, { status: 204 });
  };
  await withApp(fetchImpl, async ({ window, document, click, button }) => {
    const account = document.querySelector(".account__toggle");
    assert.match(account.textContent, /ana/);
    await click(account);
    assert.equal(account.getAttribute("aria-expanded"), "true");
    assert.ok(button("Cerrar sesión"));
    await React.act(async () => {
      account.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    assert.equal(account.getAttribute("aria-expanded"), "false");
    assert.equal(document.activeElement, account);
    await click(account);
    const logout = button("Cerrar sesión");
    logout.focus();
    await click(logout);
    const login = document.querySelector('a[href="/api/v1/auth/google"]');
    assert.ok(login);
    assert.ok(document.activeElement === login, "keyboard focus must move to the login control");
    assert.ok(document.querySelector(".welcome__title"), "the welcome page must replace the wheel");
    assert.equal(document.querySelector(".layout"), null);
  });
});

test("account menu closes when keyboard focus moves elsewhere", async () => {
  await withApp(async () => Response.json({ user: { id: "user-1", email: "ana@example.com" } }), async ({ document, click, button }) => {
    const account = document.querySelector(".account__toggle");
    account.focus();
    await click(account);
    assert.equal(account.getAttribute("aria-expanded"), "true");
    await React.act(async () => { button("Exportar progreso").focus(); });
    assert.equal(account.getAttribute("aria-expanded"), "false");
  });
});

test("session errors remain distinct from signed-out state and can be retried", async () => {
  let calls = 0;
  await withApp(async () => {
    calls++;
    return new Response(null, { status: calls === 1 ? 503 : 401 });
  }, async ({ document, click, button }) => {
    assert.match(document.body.textContent, /No se pudo consultar la sesión/);
    assert.equal(document.querySelector('a[href="/api/v1/auth/google"]'), null);
    await click(button("Reintentar"));
    assert.ok(document.querySelector('a[href="/api/v1/auth/google"]'));
  });
});

test("failed logout keeps the session visible and reports the error", async () => {
  await withApp(async (url) => url === "/api/v1/me"
    ? Response.json({ user: { id: "user-1", email: "ana@example.com" } })
    : new Response(null, { status: 403 }), async ({ document, click, button }) => {
    await click(document.querySelector(".account__toggle"));
    await click(button("Cerrar sesión"));
    assert.match(document.body.textContent, /No se pudo cerrar la sesión/);
    assert.match(document.querySelector(".account__toggle").textContent, /ana/);
    assert.equal(document.querySelector('a[href="/api/v1/auth/google"]'), null);
  });
});

test("the header is positioned to remain visible above scrolling content", async () => {
  await withApp(async () => new Response(null, { status: 401 }), async ({ window, document }) => {
    const style = document.createElement("style");
    style.textContent = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
    document.head.append(style);
    const header = document.querySelector(".app__header");
    const computed = window.getComputedStyle(header);
    assert.equal(computed.position, "sticky");
    assert.equal(computed.top, "0px");
    assert.ok(Number(computed.zIndex) > 5, "the header must stay above the sticky wheel");
  });
});

test("the sticky wheel can account for the actual header height", async () => {
  await withApp(async () => new Response(null, { status: 401 }), async ({ document }) => {
    assert.equal(document.querySelector(".app").style.getPropertyValue("--app-header-height"), "120px");
  }, (window) => {
    const original = window.HTMLElement.prototype.getBoundingClientRect;
    window.HTMLElement.prototype.getBoundingClientRect = function () {
      return this.classList.contains("app__header") ? { height: 120 } : original.call(this);
    };
  });
});

test("the account menu lives inside the mobile drawer on narrow screens", async () => {
  await withApp(async () => Response.json({ user: { id: "user-1", email: "ana@example.com" } }), async ({ window, document, click }) => {
    const style = document.createElement("style");
    style.textContent = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
    document.head.append(style);
    await click(document.querySelector(".account__toggle"));
    const menu = window.getComputedStyle(document.querySelector(".account__menu"));
    assert.equal(menu.position, "static");
    assert.equal(window.getComputedStyle(document.querySelector("#app-nav")).position, "fixed");
  }, (window) => window.happyDOM.setWindowSize({ width: 390, height: 844 }));
});

test("returning to a tab refreshes login state without losing its answers", async () => {
  let user = { id: "user-1", email: "ana@example.com" };
  await withApp(async () => user ? Response.json({ user }) : new Response(null, { status: 401 }), async ({ window, document, click, button }) => {
    await click(document.querySelector('[aria-label="Comenzar cuestionario de Salud"]'));
    await click(button("Comenzar"));
    await click(button("Continuar a las preguntas"));
    await click(document.querySelector('input[type="radio"]'));
    user = null;
    await React.act(async () => { document.dispatchEvent(new window.Event("visibilitychange")); });
    assert.ok(document.querySelector('a[href="/api/v1/auth/google"]'));
    assert.equal(document.querySelector('input[type="radio"]'), null, "the questionnaire is hidden without a session");
    user = { id: "user-1", email: "ana@example.com" };
    await React.act(async () => { document.dispatchEvent(new window.Event("visibilitychange")); });
    assert.match(document.querySelector(".account__toggle")?.textContent ?? "", /ana/);
    assert.equal(document.querySelector('input[type="radio"]').checked, true);
  });
});

test("an older session refresh cannot restore a session after logout", async () => {
  let getCount = 0;
  let resolveRefresh;
  const user = { id: "user-1", email: "ana@example.com" };
  await withApp(async (url) => {
    if (url === "/api/v1/auth/logout") return new Response(null, { status: 204 });
    getCount++;
    return getCount === 1 ? Response.json({ user }) : new Promise((resolve) => { resolveRefresh = resolve; });
  }, async ({ window, document, click, button }) => {
    await React.act(async () => { document.dispatchEvent(new window.Event("visibilitychange")); });
    assert.equal(typeof resolveRefresh, "function", "a session refresh must be started");
    await click(document.querySelector(".account__toggle"));
    await click(button("Cerrar sesión"));
    assert.ok(document.querySelector('a[href="/api/v1/auth/google"]'));
    await React.act(async () => { resolveRefresh(Response.json({ user })); });
    assert.ok(document.querySelector('a[href="/api/v1/auth/google"]'), "stale responses must not restore the logged-out session");
  });
});
