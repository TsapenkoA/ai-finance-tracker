import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  plugins: [react(), tailwindcss()],
  envDir: "..",
  build: {
    rollupOptions: {
      output: { manualChunks: { "react-vendor": ["react", "react-dom", "react-router-dom"] } },
    },
  },
});
