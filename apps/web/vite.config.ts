import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const localAuthorityProxy = {
  "/api": {
    target: "http://127.0.0.1:4179",
    changeOrigin: false,
    rewrite: (path: string) => path.replace(/^\/api/, ""),
  },
};

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        classic: fileURLToPath(new URL("./index.html", import.meta.url)),
        meridian: fileURLToPath(new URL("./meridian/index.html", import.meta.url)),
      },
    },
  },
  server: { proxy: localAuthorityProxy },
  preview: { proxy: localAuthorityProxy },
});
