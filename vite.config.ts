import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { VitePWA } from "vite-plugin-pwa";
import { manualPlugin } from "./build/manual.ts";

// Relative Pfade: Derselbe Build läuft auf einer eigenen Domain und in einem Unterordner.
export default defineConfig({
  base: "./",
  plugins: [
    react(),
    manualPlugin(),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["icon.svg"],
      manifest: {
        name: "Kilocoach",
        short_name: "Kilocoach",
        description: "Kalorienbilanz ohne Konto und Cloud",
        lang: "de",
        start_url: ".",
        display: "standalone",
        orientation: "portrait",
        background_color: "#101418",
        theme_color: "#2f6f4f",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: { globPatterns: ["**/*.{js,css,html,svg,png,tsv,wasm}"] },
    }),
  ],
  test: { environment: "node" },
});
