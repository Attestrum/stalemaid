import { describe, it, expect } from "vitest";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { walkMarkdown } from "../src/index.js";

describe("walkMarkdown", () => {
  it("collects diagram .md files but skips README/index and noisy dirs", () => {
    const root = mkdtempSync(path.join(tmpdir(), "stalemaid-walk-"));
    try {
      mkdirSync(path.join(root, "engine"));
      mkdirSync(path.join(root, "node_modules"));
      writeFileSync(path.join(root, "README.md"), "# guide\n");
      writeFileSync(path.join(root, "index.md"), "# index\n");
      writeFileSync(path.join(root, "engine", "a.md"), "---\n---\n");
      writeFileSync(path.join(root, "engine", "b.md"), "---\n---\n");
      writeFileSync(path.join(root, "node_modules", "junk.md"), "x\n");

      const files = walkMarkdown(root).map((f) => path.relative(root, f));
      expect(files).toEqual([
        path.join("engine", "a.md"),
        path.join("engine", "b.md"),
      ]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
