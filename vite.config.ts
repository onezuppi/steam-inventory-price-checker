import react from "@vitejs/plugin-react";
import { defineConfig, Plugin } from "vite";

// Production only: the dev server needs inline scripts and a websocket for hot reload.
const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  // Mantine injects its styles at runtime.
  "style-src 'self' 'unsafe-inline'",
  // Steam avatars come from the Steam CDN hosts.
  "img-src 'self' data: https://*.steamstatic.com https://steamcdn-a.akamaihd.net",
  "font-src 'self' data:",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

const contentSecurityPolicy = (): Plugin => ({
  name: "content-security-policy",
  apply: "build",
  transformIndexHtml: () => [
    {
      tag: "meta",
      attrs: { "http-equiv": "Content-Security-Policy", content: CONTENT_SECURITY_POLICY },
      injectTo: "head-prepend",
    },
  ],
});

export default defineConfig({
  plugins: [react(), contentSecurityPolicy()],
  base: "./",
  server: {
    port: 5173,
  },
});
