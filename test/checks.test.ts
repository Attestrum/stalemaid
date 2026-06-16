import { describe, it, expect } from "vitest";
import {
  checkFreshness,
  extractModelsTokens,
  checkForwardRefs,
} from "../src/checks.js";

const fm = (sot: string, lv: string, models = "m") =>
  `---\ntitle: t\nmodels: ${models}\nsource_of_truth: ${sot}\nlast_verified: ${lv}\n---\nbody\n`;

describe("checkFreshness", () => {
  it("accepts bootstrap on diagram", () => {
    expect(checkFreshness(fm("diagram", "bootstrap 2026-06-15"), new Set())).toBeNull();
  });

  it("accepts bootstrap on spec", () => {
    expect(checkFreshness(fm("spec", "bootstrap 2026-06-15"), new Set())).toBeNull();
  });

  it("rejects bootstrap on code", () => {
    const err = checkFreshness(fm("code", "bootstrap 2026-06-15"), new Set());
    expect(err).toContain("source_of_truth: code");
  });

  it("accepts a SHA in the window", () => {
    expect(
      checkFreshness(fm("code", "abc1234 2026-06-15"), new Set(["abc1234"])),
    ).toBeNull();
  });

  it("rejects a SHA outside the window", () => {
    const err = checkFreshness(fm("code", "deadbee 2026-06-15"), new Set(["abc1234"]));
    expect(err).toContain("deadbee");
  });

  it("rejects a SHA without a date", () => {
    expect(checkFreshness(fm("code", "abc1234"), new Set(["abc1234"]))).toContain(
      "missing date",
    );
  });

  it("rejects an invalid source_of_truth", () => {
    expect(checkFreshness(fm("garbage", "bootstrap 2026-06-15"), new Set())).toContain(
      "invalid source_of_truth",
    );
  });
});

describe("extractModelsTokens", () => {
  it("splits on comma and semicolon and strips ::symbol on paths", () => {
    const toks = extractModelsTokens(
      "src/a.ts, src/b.ts::Parser; src/cli.ts",
    );
    expect(toks).toContain("src/a.ts");
    expect(toks).toContain("src/b.ts");
    expect(toks).toContain("src/cli.ts");
  });

  it("preserves bare identifiers", () => {
    expect(extractModelsTokens("FooError, Bar")).toEqual(["FooError", "Bar"]);
  });
});

describe("checkForwardRefs", () => {
  it("flags a missing path on a code diagram", () => {
    const diagrams = [
      {
        file: "d.md",
        content: fm("code", "abc1234 2026-06-15", "does/not/exist.ts"),
      },
    ];
    const bad = checkForwardRefs(diagrams, process.cwd());
    expect(bad).toHaveLength(1);
    expect(bad[0].token).toBe("does/not/exist.ts");
  });

  it("accepts an existing path", () => {
    const diagrams = [
      { file: "d.md", content: fm("code", "abc1234 2026-06-15", "package.json") },
    ];
    expect(checkForwardRefs(diagrams, process.cwd())).toHaveLength(0);
  });

  it("skips non-code diagrams (paths may not exist yet)", () => {
    const diagrams = [
      {
        file: "d.md",
        content: fm("diagram", "bootstrap 2026-06-15", "does/not/exist.ts"),
      },
    ];
    expect(checkForwardRefs(diagrams, process.cwd())).toHaveLength(0);
  });

  it("accepts URLs and free-form prose", () => {
    const diagrams = [
      {
        file: "d.md",
        content: fm(
          "code",
          "abc1234 2026-06-15",
          "https://example.com/spec, the external billing service",
        ),
      },
    ];
    expect(checkForwardRefs(diagrams, process.cwd())).toHaveLength(0);
  });
});
