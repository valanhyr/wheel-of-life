import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { createQuestionEditorMiddleware } from "./server/question-editor-api.js";
import { fileURLToPath } from "node:url";

const dataRoot = fileURLToPath(new URL("./src/data/", import.meta.url));

// Ensure PostCSS runs before LightningCSS minifier to avoid unknown-tailwind-rule errors
const DEV_API_URL = "https://wol-api-dev.franciscojose-rayacarmona.workers.dev";

export default defineConfig(({ mode }) => {
  const remote = mode === "remote";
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
        target: remote
          ? process.env.WOL_API_REMOTE_URL || DEV_API_URL
          : process.env.WOL_API_LOCAL_URL || "http://127.0.0.1:8787",
        changeOrigin: remote,
        secure: true,
      },
    },
  },
  css: {
    transformer: 'postcss'
  }
  };
});
