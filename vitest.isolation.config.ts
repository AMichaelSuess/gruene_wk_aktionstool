import path from "path";
import { defineConfig } from "vitest/config";

/** `npm run test:isolation`: needs PostgreSQL, so it is not part of `npm test`, which runs in the Docker build */
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/__tests__/isolation/*.db.ts"],
    globalSetup: ["src/__tests__/isolation/database.ts"],
    testTimeout: 30_000,
    silent: "passed-only",
  },
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
});
