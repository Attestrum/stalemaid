import { describe, it, expect } from "vitest";
import path from "node:path";
import { checkDrift } from "../src/checks.js";

const codeDiagram = (models: string) =>
  `---\ntitle: t\nmodels: ${models}\nsource_of_truth: code\nlast_verified: abc1234 2026-06-15\n---\n\`\`\`mermaid\nflowchart TD\nA-->B\n\`\`\`\n`;

describe("checkDrift", () => {
  const repo = "/repo";

  it("flags a code change without a diagram update", () => {
    const diagrams = [
      { file: "docs/diagrams/foo.md", content: codeDiagram("src/foo.ts") },
    ];
    const changed = new Set([path.resolve(repo, "src/foo.ts")]);
    const findings = checkDrift(diagrams, repo, changed);
    expect(findings).toHaveLength(1);
    expect(findings[0].diagram).toBe("docs/diagrams/foo.md");
  });

  it("clears when both code and diagram change", () => {
    const diagrams = [
      { file: "docs/diagrams/foo.md", content: codeDiagram("src/foo.ts") },
    ];
    const changed = new Set([
      path.resolve(repo, "src/foo.ts"),
      path.resolve(repo, "docs/diagrams/foo.md"),
    ]);
    expect(checkDrift(diagrams, repo, changed)).toHaveLength(0);
  });

  it("clears with a relative diagram path (regression: false drift)", () => {
    // The diagram file path is relative; the change-set is absolute. Without
    // path normalization this reports false drift even though both are staged.
    const diagrams = [
      { file: "docs/diagrams/bar.md", content: codeDiagram("src/bar.ts") },
    ];
    const changed = new Set([
      path.resolve(repo, "src/bar.ts"),
      path.resolve(repo, "docs/diagrams/bar.md"),
    ]);
    expect(checkDrift(diagrams, repo, changed)).toHaveLength(0);
  });

  it("ignores non-code (planning/spec) diagrams", () => {
    const planning = codeDiagram("src/foo.ts").replace(
      "source_of_truth: code",
      "source_of_truth: diagram",
    );
    const diagrams = [{ file: "docs/diagrams/foo.md", content: planning }];
    const changed = new Set([path.resolve(repo, "src/foo.ts")]);
    expect(checkDrift(diagrams, repo, changed)).toHaveLength(0);
  });

  it("returns nothing for an empty change-set", () => {
    const diagrams = [
      { file: "docs/diagrams/foo.md", content: codeDiagram("src/foo.ts") },
    ];
    expect(checkDrift(diagrams, repo, new Set())).toHaveLength(0);
  });

  it("skips bare-identifier models tokens (file-level drift only)", () => {
    const diagrams = [
      { file: "docs/diagrams/foo.md", content: codeDiagram("SomeSymbol") },
    ];
    const changed = new Set([path.resolve(repo, "src/foo.ts")]);
    expect(checkDrift(diagrams, repo, changed)).toHaveLength(0);
  });
});
