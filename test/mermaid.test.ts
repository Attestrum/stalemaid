import { describe, it, expect } from "vitest";
import { extractMermaidBlocks } from "../src/mermaid.js";

describe("extractMermaidBlocks", () => {
  it("extracts a single block", () => {
    const body = "intro\n\n```mermaid\nflowchart TD\n  A --> B\n```\nouttro\n";
    const blocks = extractMermaidBlocks(body);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toContain("flowchart TD");
  });

  it("extracts multiple blocks", () => {
    const body =
      "```mermaid\ngraph TD\nA-->B\n```\n\n```mermaid\nsequenceDiagram\nA->>B: hi\n```\n";
    expect(extractMermaidBlocks(body)).toHaveLength(2);
  });

  it("ignores non-mermaid fences", () => {
    const body = "```ts\nconst x = 1\n```\n\n```\nplain\n```\n";
    expect(extractMermaidBlocks(body)).toHaveLength(0);
  });
});
