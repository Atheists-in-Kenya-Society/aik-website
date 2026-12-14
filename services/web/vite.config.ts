import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In production, nginx (see nginx.conf) proxies /api to the API service.
// In dev (`npm run dev`), Vite proxies to a locally running API on :8000.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": "http://localhost:8000",
    },
  },
});
