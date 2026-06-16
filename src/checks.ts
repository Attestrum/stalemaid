// Checks 3, 4, 5 — freshness, forward references, and the co-change/drift gate.
// These are artifact-agnostic: they operate on frontmatter + git + the
// filesystem, not on mermaid syntax (that's mermaid.ts / Check 1).

import { existsSync } from "node:fs";
import path from "node:path";
import { frontmatterValue } from "./frontmatter.js";

// ---------------------------------------------------------------------------
// Check 3 — last_verified freshness (with bootstrap exception)
// ---------------------------------------------------------------------------

/**
 * Verify `last_verified` against the recent-commit window. `recent` is the set
 * of short SHAs from git.recentShas(). Returns an error message or `null`.
 *
 * - `bootstrap <date>` passes only for source_of_truth diagram | spec.
 * - `<sha> <date>` must have its SHA in `recent`.
 */
export function checkFreshness(
  content: string,
  recent: Set<string>,
): string | null {
  const lv = frontmatterValue(content, "last_verified");
  if (lv === null) return "last_verified not found in frontmatter";
  const sot = frontmatterValue(content, "source_of_truth");
  if (sot === null) return "source_of_truth not found in frontmatter";

  if (lv.startsWith("bootstrap ")) {
    if (sot === "diagram" || sot === "spec") return null;
    if (sot === "code") {
      return (
        "source_of_truth: code requires a real short-SHA in last_verified, not " +
        `'${lv}' — refresh the diagram and bump last_verified to the SHA of the ` +
        "commit verifying it against current code"
      );
    }
    return `invalid source_of_truth value: ${JSON.stringify(sot)} (allowed: code, diagram, spec)`;
  }

  const parts = lv.split(/\s+/).filter(Boolean);
  const sha = parts[0];
  if (!sha) return `empty last_verified value: ${JSON.stringify(lv)}`;
  if (parts.length < 2) {
    return `last_verified missing date: ${JSON.stringify(lv)} (expected: <short-sha> YYYY-MM-DD)`;
  }
  if (!recent.has(sha)) {
    return (
      `last_verified SHA '${sha}' not in recent ${recent.size} commits — ` +
      "re-verify this diagram against current code and bump the SHA"
    );
  }
  return null;
}

// ---------------------------------------------------------------------------
// models: token extraction (shared by Checks 4 and 5)
// ---------------------------------------------------------------------------

/**
 * Split a `models:` value into tokens on `,` and `;`. For path-shaped tokens we
 * strip a trailing `::symbol` so the file part can be checked on disk.
 */
export function extractModelsTokens(modelsValue: string): string[] {
  return modelsValue
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .map((s) => {
      const idx = s.indexOf("::");
      if (idx !== -1) {
        const head = s.slice(0, idx);
        if (head.includes("/")) return head;
      }
      return s;
    });
}

/** Does a token look like a file path we should verify on disk? */
function isFilePathToken(token: string): boolean {
  if (token.startsWith("http://") || token.startsWith("https://")) return false;
  // Free-form prose (contains spaces) is a description, not a path.
  if (/\s/.test(token)) return false;
  return token.includes("/");
}

// ---------------------------------------------------------------------------
// Check 4 — forward references (models: paths exist) for source_of_truth: code
// ---------------------------------------------------------------------------

export interface DanglingRef {
  file: string;
  token: string;
}

/**
 * For each `source_of_truth: code` diagram, every file-path token in `models:`
 * must exist on disk relative to `repoRoot`. URLs and free-form prose pass.
 * Bare identifiers (no `/`) are accepted (symbol resolution is post-v1).
 *
 * `diagram` and `spec` diagrams describe contracted-future or external state, so
 * their paths may legitimately not exist yet — they are skipped.
 */
export function checkForwardRefs(
  diagrams: { file: string; content: string }[],
  repoRoot: string,
): DanglingRef[] {
  const dangling: DanglingRef[] = [];
  for (const { file, content } of diagrams) {
    if (frontmatterValue(content, "source_of_truth") !== "code") continue;
    const models = frontmatterValue(content, "models");
    if (!models) continue;
    for (const token of extractModelsTokens(models)) {
      if (!isFilePathToken(token)) continue;
      const candidate = path.resolve(repoRoot, token.replace(/\/+$/, ""));
      if (!existsSync(candidate)) dangling.push({ file, token });
    }
  }
  return dangling;
}

// ---------------------------------------------------------------------------
// Check 5 — co-change / drift (the differentiator)
// ---------------------------------------------------------------------------

export interface DriftFinding {
  diagram: string;
  codeFile: string;
  message: string;
}

/**
 * For every `source_of_truth: code` diagram, a code file named in its `models:`
 * field that appears in `changed` (absolute paths) must be accompanied by the
 * diagram itself appearing in `changed`. An asymmetry is drift.
 *
 * Both sides are resolved to absolute paths before comparison so a relative
 * `--root` cannot produce false drift (a real, thrice-recurring bug in the
 * reference implementation).
 */
export function checkDrift(
  diagrams: { file: string; content: string }[],
  repoRoot: string,
  changed: Set<string>,
): DriftFinding[] {
  const findings: DriftFinding[] = [];
  if (changed.size === 0) return findings;
  for (const { file, content } of diagrams) {
    if (frontmatterValue(content, "source_of_truth") !== "code") continue;
    const models = frontmatterValue(content, "models");
    if (!models) continue;
    const diagramAbs = path.resolve(repoRoot, file);
    const diagramChanged = changed.has(diagramAbs);
    for (const token of extractModelsTokens(models)) {
      if (!token.includes("/")) continue; // file-level drift only
      const codeAbs = path.resolve(repoRoot, token.replace(/\/+$/, ""));
      if (changed.has(codeAbs) && !diagramChanged) {
        findings.push({
          diagram: file,
          codeFile: codeAbs,
          message:
            `code file ${token} changed but referencing diagram ${file} ` +
            "(source_of_truth: code) was not changed in the same PR/commit — " +
            "update the diagram and bump last_verified",
        });
      }
    }
  }
  return findings;
}
