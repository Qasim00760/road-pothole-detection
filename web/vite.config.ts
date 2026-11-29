import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // GitHub Pages serves the site from /road-pothole-detection/; set BASE_PATH=/ for other hosts
  base: process.env.BASE_PATH ?? "/road-pothole-detection/",
  plugins: [react()],
  worker: { format: "es" },
  test: { environment: "node", testTimeout: 60000 },
});
