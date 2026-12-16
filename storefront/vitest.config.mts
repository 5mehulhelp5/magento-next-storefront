import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
      // Next.js resolves "server-only" itself; outside its bundler it is an empty module.
      "server-only": "next/dist/compiled/server-only/empty.js",
      // Likewise "client-only" (components/ui/navigation-pending.ts): its browser entry is empty.
      "client-only": "next/dist/compiled/client-only/index.js",
    },
  },
  test: {
    include: ["tests/**/*.test.{ts,tsx}"],
    exclude: ["tests/fixtures/**", "node_modules/**"],
    environment: "node",
    env: {
      // The local kv (spec 09, section 1); CI points REDIS_URL at its Valkey service.
      REDIS_URL: process.env.REDIS_URL ?? "redis://127.0.0.1:6380",
      STORE_CURRENCY: process.env.STORE_CURRENCY ?? "USD",
    },
  },
});
