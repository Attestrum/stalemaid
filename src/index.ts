// The runCheck orchestrator — see docs/diagrams/engine/check-pipeline.md.

import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { checkFrontmatter } from "./frontmatter.js";
import { checkMermaidBlocks } from "./mermaid.js";
import { checkFreshness, checkForwardRefs, checkDrift } from "./checks.js";
import { changedFiles, findRepoRoot, recentShas } from "./git.js";
import { CheckReport } from "./report.js";

export { CheckReport } from "./report.js";
export type { Failure } from "./report.js";

/** Default rolling freshness window (commits). */
export const DEFAULT_WINDOW = 30;

/** Paths excluded from the freshness window (docs-only churn). */
export const DOCS_ONLY_EXCLUDES = ["CHANGELOG.md"] as const;

const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  "diagrams-png",
  "target",
]);

/** Basenames skipped when scanning — docs that live among diagrams but aren't ones. */
const SKIP_FILES = new Set(["readme.md", "index.md"]);

/** Recursively collect every `*.md` file under `root`, sorted. */
export function walkMarkdown(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    let entries: string[];
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const name of entries) {
      const full = path.join(dir, name);
      let st;
      try {
        st = statSync(full);
      } catch {
        continue;
      }
      if (st.isDirectory()) {
        if (SKIP_DIRS.has(name)) continue;
        walk(full);
      } else if (name.endsWith(".md") && !SKIP_FILES.has(name.toLowerCase())) {
        out.push(full);
      }
    }
  };
  walk(root);
  out.sort();
  return out;
}

export interface RunOptions {
  root: string;
  strict?: boolean;
  /** Override the repo root (defaults to discovery via `git rev-parse`). */
  repoRoot?: string;
  /** Override the freshness window size. */
  window?: number;
  /** Skip Check 1 (mermaid parse) — useful when mmdc is unavailable. */
  skipMermaid?: boolean;
}

/** Run all checks against every diagram under `opts.root`. */
export function runCheck(opts: RunOptions): CheckReport {
  const { root, strict = false } = opts;
  const repoRoot = opts.repoRoot ?? findRepoRoot(root);
  const window = opts.window ?? DEFAULT_WINDOW;
  const report = new CheckReport(strict);

  const files = walkMarkdown(root);
  const recent = recentShas(repoRoot, window, DOCS_ONLY_EXCLUDES);

  const diagrams: { file: string; content: string }[] = [];

  for (const file of files) {
    const content = readFileSync(file, "utf8");
    diagrams.push({ file, content });

    // Check 2: frontmatter complete.
    report.recordCheck();
    const { error: fmError, body } = checkFrontmatter(content);
    if (fmError) {
      report.recordFailure(file, "frontmatter", fmError);
      // Skip freshness — it would only re-report the same problem.
    } else {
      // Check 3: freshness.
      report.recordCheck();
      const freshErr = checkFreshness(content, recent);
      if (freshErr) report.recordFailure(file, "freshness", freshErr);
    }

    // Check 1: mermaid parse.
    if (!opts.skipMermaid) {
      report.recordCheck();
      const mmErr = checkMermaidBlocks(body);
      if (mmErr) report.recordFailure(file, "mermaid", mmErr);
    }
  }

  // Check 4: forward refs (once).
  report.recordCheck();
  for (const d of checkForwardRefs(diagrams, repoRoot)) {
    report.recordFailure(
      d.file,
      "forward-ref",
      `models: token '${d.token}' does not resolve to an existing file`,
    );
  }

  // Check 5: co-change / drift (once).
  report.recordCheck();
  const changed = changedFiles(repoRoot);
  for (const drift of checkDrift(diagrams, repoRoot, changed)) {
    report.recordFailure(drift.diagram, "drift", drift.message);
  }

  return report;
}
