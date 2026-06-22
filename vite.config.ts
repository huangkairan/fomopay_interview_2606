import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const 配置 = {
  plugins: [react()],
  test: {
    environment: "node",
    globals: true
  }
};

export default defineConfig(配置);
