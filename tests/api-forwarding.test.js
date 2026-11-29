import test from "node:test";
import assert from "node:assert/strict";
import { createServer as createHttpServer } from "node:http";
import { once } from "node:events";
import { createServer as createViteServer } from "vite";
import { onRequest } from "../functions/api/v1/[[path]].js";

test("Pages forwards the full request and preserves redirects and cookies", async () => {
  const request = new Request("https://wheel.pages.dev/api/v1/auth/google?next=1", {
    method: "POST",
    headers: { Cookie: "session=example", Origin: "https://wheel.pages.dev" },
    body: "payload",
  });
  let received;
  const response = await onRequest({
    request,
    env: { WOL_API: { async fetch(input) {
      received = input;
      const headers = new Headers({ Location: "https://accounts.google.com/authorize" });
      headers.append("Set-Cookie", "state=example; HttpOnly; Secure");
      return new Response(null, { status: 303, headers });
    } } },
  });

  assert.equal(received, request);
  assert.equal(received.method, "POST");
  assert.equal(received.headers.get("cookie"), "session=example");
  assert.equal(received.headers.get("origin"), "https://wheel.pages.dev");
  assert.equal(await received.text(), "payload");
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), "https://accounts.google.com/authorize");
  assert.deepEqual(response.headers.getSetCookie(), ["state=example; HttpOnly; Secure"]);
});

test("Vite forwards only versioned API requests while retaining the browser origin", async () => {
  const received = [];
  const upstream = createHttpServer((req, res) => {
    received.push({ url: req.url, host: req.headers.host, origin: req.headers.origin, cookie: req.headers.cookie });
    res.writeHead(303, { Location: "/after-login", "Set-Cookie": ["session=example; HttpOnly; SameSite=Lax"] });
    res.end();
  });
  upstream.listen(0, "127.0.0.1");
  await once(upstream, "listening");
  const previous = process.env.WOL_API_LOCAL_URL;
  process.env.WOL_API_LOCAL_URL = `http://127.0.0.1:${upstream.address().port}`;
  let vite;
  try {
    vite = await createViteServer({
      configFile: "vite.config.js",
      cacheDir: "node_modules/.vite-forwarding-tests",
      optimizeDeps: { noDiscovery: true, include: [] },
      server: { host: "127.0.0.1", port: 0, strictPort: true, hmr: false, ws: false, watch: null },
    });
    await vite.listen();
    const origin = `http://127.0.0.1:${vite.httpServer.address().port}`;
    const response = await fetch(`${origin}/api/v1/me?from=test`, {
      redirect: "manual",
      headers: { Cookie: "session=example", Origin: origin },
    });
    assert.equal(response.status, 303);
    assert.equal(response.headers.get("location"), "/after-login");
    assert.deepEqual(response.headers.getSetCookie(), ["session=example; HttpOnly; SameSite=Lax"]);
    assert.deepEqual(received, [{ url: "/api/v1/me?from=test", host: new URL(origin).host, origin, cookie: "session=example" }]);

    const editor = await fetch(`${origin}/api/editor/questions`);
    assert.equal(editor.status, 200);
    assert.equal(received.length, 1, "the local editor must not reach the Worker");
  } finally {
    if (previous === undefined) delete process.env.WOL_API_LOCAL_URL;
    else process.env.WOL_API_LOCAL_URL = previous;
    await vite?.close();
    await new Promise((resolve, reject) => upstream.close((error) => error ? reject(error) : resolve()));
  }
});
