import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { countriesPlugin } from "./build/countries-plugin.ts";
import { replayPowerPlugin } from "./build/replay-power-plugin.ts";

export default defineConfig({
  plugins: [react(), countriesPlugin(), replayPowerPlugin()],
  // The map library's worker is built as an ES module, so that its address can be given to the library.
  worker: { format: "es" },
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
