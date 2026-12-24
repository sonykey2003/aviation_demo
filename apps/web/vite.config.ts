import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const apiProxy = process.env.VITE_DEV_API_PROXY ?? "http://localhost:8000";
const otlpProxy = process.env.VITE_DEV_OTLP_PROXY ?? "http://localhost:4318";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": {
        target: apiProxy,
        changeOrigin: true
      },
      "/otlp": {
        target: otlpProxy,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/otlp/, "")
      }
    }
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"]
  }
});
