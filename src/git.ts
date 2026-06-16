// All git shell-outs live here, with the environment hardening that the
// reference implementation learned the hard way: inherited GIT_* env vars
// (GIT_DIR, GIT_INDEX_FILE, GIT_WORK_TREE) silently override `git -C <root>`
// and corrupt results. We strip them and disable system/global config so the
// gate behaves identically in a developer shell, a pre-commit hook, and CI.

import { execFileSync } from "node:child_process";
import path from "node:path";

/** Build a sanitized environment for git subprocesses. */
function gitEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.GIT_DIR;
  delete env.GIT_INDEX_FILE;
  delete env.GIT_WORK_TREE;
  delete env.GIT_OBJECT_DIRECTORY;
  delete env.GIT_ALTERNATE_OBJECT_DIRECTORIES;
  env.GIT_CONFIG_NOSYSTEM = "1";
  env.GIT_CONFIG_GLOBAL = "/dev/null";
  return env;
}

/** Run git in `repoRoot`, returning stdout. Returns `null` on any failure. */
function git(repoRoot: string, args: string[]): string | null {
  try {
    return execFileSync("git", ["-C", repoRoot, ...args], {
      env: gitEnv(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return null;
  }
}

/**
 * The set of short SHAs of the most recent `window` commits, excluding commits
 * that touched ONLY paths in `excludePaths` (docs-only commits that can't
 * change what a diagram describes). OR-based pathspec matching: a mixed commit
 * still counts. Empty set on no-repo / no-commits (callers fail closed on
 * SHA-bearing diagrams, open on bootstrap ones).
 */
export function recentShas(
  repoRoot: string,
  window: number,
  excludePaths: readonly string[],
): Set<string> {
  const args = ["log", "--pretty=format:%h", "-n", String(window)];
  if (excludePaths.length > 0) {
    args.push("--", ".");
    for (const p of excludePaths) args.push(`:!${p}`);
  }
  const out = git(repoRoot, args);
  if (out === null) return new Set();
  return new Set(
    out
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0),
  );
}

/**
 * The set of files changed in this PR / commit, as absolute paths.
 *
 * - PR mode: if `STALEMAID_BASE` is set (e.g. `origin/main`), uses
 *   `git diff --name-only <base>...HEAD`.
 * - Pre-commit mode: otherwise uses the staged set,
 *   `git diff --cached --name-only`.
 *
 * Empty set on any git failure (drift check then finds nothing; the other
 * checks still run).
 */
export function changedFiles(repoRoot: string): Set<string> {
  const base = process.env.STALEMAID_BASE;
  const args = base
    ? ["diff", "--name-only", `${base}...HEAD`]
    : ["diff", "--cached", "--name-only"];
  const out = git(repoRoot, args);
  if (out === null) return new Set();
  return new Set(
    out
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
      .map((l) => path.resolve(repoRoot, l)),
  );
}

/**
 * Find the repository root by walking up from `start` to the nearest `.git`.
 * Falls back to `start` if none is found (git commands then fail-open to empty
 * sets, which is the safe degradation).
 */
export function findRepoRoot(start: string): string {
  const out = git(start, ["rev-parse", "--show-toplevel"]);
  if (out) {
    const trimmed = out.trim();
    if (trimmed) return trimmed;
  }
  return path.resolve(start);
}
