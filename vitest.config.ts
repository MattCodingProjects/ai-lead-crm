import { defineConfig, configDefaults } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    globals: true,
    // .claude holds session worktrees (full repo checkouts with their own
    // node_modules); without this their duplicate test files run against a
    // second React copy and fail every render.
    exclude: [...configDefaults.exclude, "tests/db/**", ".claude/**"],
  },
  resolve: { alias: { "@": path.resolve(__dirname, ".") } },
});
