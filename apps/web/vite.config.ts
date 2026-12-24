import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const HEAVY_VENDOR_GROUPS = {
  three: ["three", "react-globe.gl", "@react-three/fiber", "@types/three"],
  motion: ["motion", "framer-motion"],
  router: ["react", "react-dom", "react-router-dom"],
  supabase: ["@supabase/supabase-js"],
};

export default defineConfig({
  envDir: "../../",
  plugins: [react(), tailwindcss()],
  server: { port: 5173 },
  build: {
    target: "es2022",
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (!id.includes("node_modules")) return;
          for (const [group, prefixes] of Object.entries(HEAVY_VENDOR_GROUPS)) {
            if (prefixes.some((p) => id.includes(`node_modules/${p}`))) {
              return `vendor-${group}`;
            }
          }
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
