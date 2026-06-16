// Check 1 — every ```mermaid fenced block parses via mermaid-cli (mmdc).
//
// Resolver chain for the mmdc binary (first hit wins):
//   1. $STALEMAID_MMDC (absolute path override)
//   2. node_modules/.bin/mmdc (the optional dependency, if installed)
//   3. `mmdc` on PATH (a global install)
//   4. `npx -y @mermaid-js/mermaid-cli@<pin>` fallback
//
// mmdc requires a file output even when we only care that the block parses, so
// we render each block to a throwaway temp SVG and delete it.

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const MERMAID_CLI_PIN = "@mermaid-js/mermaid-cli@11";

interface Runner {
  program: string;
  baseArgs: string[];
}

function findOnPath(binary: string): string | null {
  const pathVar = process.env.PATH ?? "";
  for (const dir of pathVar.split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, binary);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function localBin(): string | null {
  // Resolve node_modules/.bin/mmdc relative to this module's package.
  try {
    const here = path.dirname(fileURLToPath(import.meta.url));
    // dist/ or src/ -> package root -> node_modules/.bin/mmdc
    const candidate = path.resolve(here, "..", "node_modules", ".bin", "mmdc");
    if (existsSync(candidate)) return candidate;
  } catch {
    /* ignore */
  }
  return null;
}

function resolveRunner(): Runner {
  const override = process.env.STALEMAID_MMDC;
  if (override) return { program: override, baseArgs: [] };

  const local = localBin();
  if (local) return { program: local, baseArgs: [] };

  const onPath = findOnPath("mmdc");
  if (onPath) return { program: onPath, baseArgs: [] };

  const npx = findOnPath("npx");
  if (npx) return { program: npx, baseArgs: ["-y", MERMAID_CLI_PIN] };

  throw new Error(
    "mmdc not found and npx unavailable. Install with: npm install -g @mermaid-js/mermaid-cli",
  );
}

/** Extract every ```mermaid fenced block from a markdown body. */
export function extractMermaidBlocks(body: string): string[] {
  const lines = body.split(/\r?\n/);
  const blocks: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const t = lines[i].trimStart();
    if (t === "```mermaid" || t.startsWith("```mermaid ")) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trimStart().startsWith("```")) {
        buf.push(lines[i]);
        i++;
      }
      blocks.push(buf.join("\n") + "\n");
    }
    i++;
  }
  return blocks;
}

/**
 * Parse every mermaid block in `body`. Returns an error string on the first
 * failure (with mmdc's stderr), or `null` if all blocks parse. A diagram file
 * with no mermaid block is an error — it has nothing to govern.
 */
export function checkMermaidBlocks(body: string): string | null {
  const blocks = extractMermaidBlocks(body);
  if (blocks.length === 0) {
    return "no ```mermaid``` fenced code block found";
  }
  let runner: Runner;
  try {
    runner = resolveRunner();
  } catch (e) {
    return (e as Error).message;
  }
  const dir = mkdtempSync(path.join(tmpdir(), "stalemaid-"));
  try {
    for (let idx = 0; idx < blocks.length; idx++) {
      const inputPath = path.join(dir, `block-${idx}.mmd`);
      const outPath = path.join(dir, `block-${idx}.svg`);
      // Write the block to a file (avoids stdin quoting pitfalls across shells).
      writeFileSync(inputPath, blocks[idx], "utf8");
      try {
        execFileSync(
          runner.program,
          [...runner.baseArgs, "-i", inputPath, "-o", outPath, "--quiet"],
          { stdio: ["ignore", "ignore", "pipe"], encoding: "utf8" },
        );
      } catch (e) {
        const err = e as { stderr?: string; message?: string };
        const detail = (err.stderr || err.message || "").toString().trim();
        return `block ${idx}: mmdc parse failed: ${detail}`;
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return null;
}
