import { describe, it, expect } from "vitest";
import {
  checkFrontmatter,
  frontmatterValue,
  splitFrontmatter,
} from "../src/frontmatter.js";

const fm = (sot: string, lv: string, extra = "") =>
  `---\ntitle: t\nmodels: m\nsource_of_truth: ${sot}\nlast_verified: ${lv}\n${extra}---\nbody\n`;

describe("checkFrontmatter", () => {
  it("passes with all four keys", () => {
    const { error, body } = checkFrontmatter(fm("diagram", "bootstrap 2026-06-15"));
    expect(error).toBeNull();
    expect(body.trim()).toBe("body");
  });

  it("reports a missing key", () => {
    const content =
      "---\ntitle: foo\nmodels: bar\nsource_of_truth: diagram\n---\nbody\n";
    const { error } = checkFrontmatter(content);
    expect(error).toContain("last_verified");
  });

  it("reports a missing opening delimiter", () => {
    expect(checkFrontmatter("no frontmatter here\n").error).toContain(
      "opening delimiter",
    );
  });

  it("reports a missing closing delimiter", () => {
    const content =
      "---\ntitle: foo\nmodels: bar\nsource_of_truth: diagram\nlast_verified: x\nbody never closes\n";
    expect(checkFrontmatter(content).error).toContain("closing delimiter");
  });

  it("tolerates an extra key", () => {
    const { error } = checkFrontmatter(
      fm("spec", "abc1234 2026-06-15", "diagram_type: flowchart\n"),
    );
    expect(error).toBeNull();
  });
});

describe("frontmatterValue", () => {
  it("reads values and strips quotes via YAML", () => {
    const c = '---\ntitle: "hello world"\nfoo: bar\n---\nbody\n';
    expect(frontmatterValue(c, "title")).toBe("hello world");
    expect(frontmatterValue(c, "foo")).toBe("bar");
    expect(frontmatterValue(c, "missing")).toBeNull();
  });

  it("returns null without frontmatter", () => {
    expect(frontmatterValue("plain markdown\n", "title")).toBeNull();
  });
});

describe("splitFrontmatter", () => {
  it("returns body after the closing delimiter", () => {
    const fmBlock = splitFrontmatter("---\na: 1\n---\nthe body\nmore\n");
    expect(fmBlock?.body).toBe("the body\nmore\n");
    expect(fmBlock?.data.a).toBe(1);
  });
});
