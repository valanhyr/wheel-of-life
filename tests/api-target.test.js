import test from "node:test";
import assert from "node:assert/strict";
import { resolveApiTarget } from "../vite.api-target.js";

const LOCAL = "http://127.0.0.1:8787";
const DEV = "https://wol-api-dev.franciscojose-rayacarmona.workers.dev";

test("local-api defaults to the local Worker without changing origin", () => {
  assert.deepEqual(resolveApiTarget("local-api", {}), { target: LOCAL, changeOrigin: false, warning: null });
});

test("local-api honours WOL_API_LOCAL_URL", () => {
  assert.equal(resolveApiTarget("local-api", { WOL_API_LOCAL_URL: "http://127.0.0.1:9999" }).target, "http://127.0.0.1:9999");
});

test("unknown modes such as development behave as local", () => {
  assert.equal(resolveApiTarget("development", {}).target, LOCAL);
});

test("production build mode does not require a prod API URL", () => {
  assert.equal(resolveApiTarget("production", {}).target, LOCAL);
});

test("dev defaults to the dev Worker and changes origin", () => {
  assert.deepEqual(resolveApiTarget("dev", {}), { target: DEV, changeOrigin: true, warning: null });
});

test("dev honours WOL_API_DEV_URL", () => {
  assert.equal(resolveApiTarget("dev", { WOL_API_DEV_URL: "https://x.example" }).target, "https://x.example");
});

test("prod uses WOL_API_PROD_URL and warns about real data", () => {
  const result = resolveApiTarget("prod", { WOL_API_PROD_URL: "https://prod.example" });
  assert.equal(result.target, "https://prod.example");
  assert.equal(result.changeOrigin, true);
  assert.match(result.warning, /datos reales/);
});

test("prod fails clearly when WOL_API_PROD_URL is missing", () => {
  assert.throws(() => resolveApiTarget("prod", {}), /WOL_API_PROD_URL/);
});

test("WOL_API_TARGET overrides the mode target", () => {
  assert.equal(resolveApiTarget("dev", { WOL_API_TARGET: "https://override.example" }).target, "https://override.example");
});

test("an empty WOL_API_TARGET is ignored", () => {
  assert.equal(resolveApiTarget("dev", { WOL_API_TARGET: "" }).target, DEV);
});
