import { defineConfig } from "vitest/config";
import path from "node:path";
import { config } from "dotenv";

config({ quiet: true });

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      // the real package throws outside React Server Components
      "server-only": path.resolve(import.meta.dirname, "tests/stubs/empty.ts"),
    },
  },
  test: {
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    // integration tests share one test database
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 60000,
    globalSetup: ["tests/global-setup.ts"],
    setupFiles: ["tests/setup-env.ts"],
    env: {
      SMS_PROVIDER: "log",
      COURIER_PROVIDER: "mock",
      UPLOAD_DIR: "./tests/.uploads",
      SESSION_SECRET: "test-secret-test-secret-test-secret-123456",
    },
  },
});
