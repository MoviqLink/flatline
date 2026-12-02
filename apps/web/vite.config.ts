import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { countriesPlugin } from "./build/countries-plugin.ts";

export default defineConfig({
  plugins: [react(), countriesPlugin()],
  build: {
    outDir: "dist/site",
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes("node_modules/maplibre-gl")) return "vendor-maplibre";
          if (id.includes("node_modules/react")) return "vendor-react";
          return undefined;
        },
      },
    },
  },
});
