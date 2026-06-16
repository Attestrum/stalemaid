// Frontmatter parsing and the required-keys check.
//
// Diagram files carry a `---`-delimited YAML frontmatter block. We use a real
// YAML parser for the values, but the required-keys check only looks at the raw
// `---` block so a malformed body never masks a missing key.

import { parse as parseYaml } from "yaml";

/** The four frontmatter keys every diagram file MUST carry. */
export const REQUIRED_FRONTMATTER_KEYS = [
  "title",
  "models",
  "source_of_truth",
  "last_verified",
] as const;

export interface Frontmatter {
  /** Parsed key/value map (top-level keys only matter to us). */
  data: Record<string, unknown>;
  /** The markdown body after the closing `---`. */
  body: string;
}

/**
 * Split a file into its frontmatter block and body. Returns `null` if there is
 * no well-formed `---` ... `---` block at the very top of the file.
 */
export function splitFrontmatter(content: string): Frontmatter | null {
  const lines = content.split(/\r?\n/);
  if (lines[0]?.trim() !== "---") return null;
  let close = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === "---") {
      close = i;
      break;
    }
  }
  if (close === -1) return null;
  const fmText = lines.slice(1, close).join("\n");
  const body = lines.slice(close + 1).join("\n");
  let data: Record<string, unknown> = {};
  try {
    const parsed = parseYaml(fmText);
    if (parsed && typeof parsed === "object") {
      data = parsed as Record<string, unknown>;
    }
  } catch {
    // Leave data empty; the required-keys check will report the missing keys.
  }
  return { data, body };
}

/**
 * Check that the four required keys are present. Returns an error message, or
 * `null` if the frontmatter is complete. Also returns the body so callers can
 * reuse it without re-parsing.
 */
export function checkFrontmatter(content: string): {
  error: string | null;
  body: string;
} {
  const lines = content.split(/\r?\n/);
  if (lines[0]?.trim() !== "---") {
    return {
      error: "missing frontmatter opening delimiter (---) on line 1",
      body: content,
    };
  }
  const fm = splitFrontmatter(content);
  if (!fm) {
    return {
      error: "missing frontmatter closing delimiter (---)",
      body: content,
    };
  }
  const present = new Set(Object.keys(fm.data));
  const missing = REQUIRED_FRONTMATTER_KEYS.filter((k) => !present.has(k));
  if (missing.length > 0) {
    return {
      error: `missing required frontmatter key(s): ${missing.join(", ")}`,
      body: fm.body,
    };
  }
  return { error: null, body: fm.body };
}

/**
 * Extract a single top-level frontmatter value as a trimmed string, or `null`
 * if absent. Non-string scalars are coerced via String().
 */
export function frontmatterValue(content: string, key: string): string | null {
  const fm = splitFrontmatter(content);
  if (!fm) return null;
  const v = fm.data[key];
  if (v === undefined || v === null) return null;
  return String(v).trim();
}
