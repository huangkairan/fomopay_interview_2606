import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vitest/config";

export default defineConfig({
  plugins: react() as Plugin[],
  test: {
    environment: "node",
    globals: true
  }
});
