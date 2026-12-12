import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/db/**/*.test.ts"],
    globals: true,
    // These tests share one real Postgres instance, including a singleton
    // row (ReplySettings, id "reply-settings") that several files read and
    // mutate without restoring it. Running files in parallel lets one
    // file's writes land mid-assertion in another (surfaced by T3 wiring
    // ReplySettings into runAgentForLead/approveReply, which added more
    // readers/writers of that row) — sequential file execution avoids that
    // cross-file race entirely.
    fileParallelism: false,
  },
  resolve: { alias: { "@": path.resolve(__dirname, ".") } },
});
