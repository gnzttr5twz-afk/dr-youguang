import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { clinicApi } from "./server/vite-plugin.mjs";

export default defineConfig({
  base: '/dr-youguang/consult/',
  plugins: [react(), clinicApi()],
  server: { host: "0.0.0.0", port: 5173 },
  preview: { host: "0.0.0.0", port: 4173 },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
