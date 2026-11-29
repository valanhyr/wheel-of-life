import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { createQuestionEditorMiddleware } from "./server/question-editor-api.js";
import { resolveApiTarget } from "./vite.api-target.js";
import { fileURLToPath } from "node:url";

const dataRoot = fileURLToPath(new URL("./src/data/", import.meta.url));

// Ensure PostCSS runs before LightningCSS minifier to avoid unknown-tailwind-rule errors
export default defineConfig(({ mode }) => {
  const { target, changeOrigin, warning } = resolveApiTarget(mode, loadEnv(mode, process.cwd(), "WOL_API_"));
  if (warning) console.warn(warning);
  return {
  plugins: [react(), {
    name: "local-question-editor",
    apply: "serve",
    configureServer(server) { server.middlewares.use(createQuestionEditorMiddleware(dataRoot)); },
  }],
  server: {
    host: "127.0.0.1",
    proxy: {
      "^/api/v1(?:/|$)": {
        target,
        changeOrigin,
        secure: true,
      },
    },
  },
  css: {
    transformer: 'postcss'
  }
  };
});
