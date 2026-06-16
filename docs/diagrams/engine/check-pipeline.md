---
title: "stalemaid check pipeline: discover diagrams, run five checks, report"
models: "src/index.ts, src/cli.ts, src/checks.ts, src/report.ts"
source_of_truth: diagram
last_verified: bootstrap 2026-06-15
diagram_type: flowchart
---

# Check pipeline

The top-level control flow of `stalemaid check`. Drawn before the code: this is the
contract `src/index.ts` (the `runCheck` orchestrator) and `src/cli.ts` must implement.

Per-file checks run for every diagram; the drift check runs once over the change-set. A
malformed frontmatter short-circuits the per-file freshness check (it would only re-report
the same problem). Exit code is 1 if any failure is recorded, else 0.

```mermaid
flowchart TD
    cli([stalemaid check<br/>--root --strict --json]) --> walk[Walk root for *.md<br/>skip node_modules/.git]
    walk --> window[Build freshness window<br/>recent N commit SHAs]
    window --> loop{For each<br/>diagram file}

    loop -- next file --> fm[Check 2: frontmatter<br/>4 required keys present?]
    fm -- missing keys --> recFm[record frontmatter failure]
    fm -- ok --> fresh[Check 3: freshness<br/>last_verified in window?]
    recFm --> mermaid
    fresh -- stale --> recFresh[record freshness failure]
    fresh -- ok --> mermaid
    recFresh --> mermaid[Check 1: every mermaid<br/>block parses via mmdc]
    mermaid -- parse error --> recMmd[record mermaid failure]
    mermaid -- ok --> loop
    recMmd --> loop

    loop -- all files done --> fwd[Check 4: forward refs<br/>models: paths exist<br/>for source_of_truth: code]
    fwd --> changed[git changed files<br/>base...HEAD or staged]
    changed --> drift[Check 5: co-change / drift<br/>see cochange-gate.md]
    drift --> report{Any<br/>failures?}
    report -- yes --> exit1([print report<br/>exit 1])
    report -- no --> exit0([print report<br/>exit 0])
```

## The five checks

| # | Check | Scope | Fails when |
|---|---|---|---|
| 1 | mermaid parse | per file | a ` ```mermaid ` block does not parse via `mmdc` |
| 2 | frontmatter | per file | any of `title`, `models`, `source_of_truth`, `last_verified` is missing |
| 3 | freshness | per file | `last_verified` SHA is outside the recent-commit window (see freshness-window.md) |
| 4 | forward-ref | once | a `models:` path on a `source_of_truth: code` diagram does not exist on disk |
| 5 | co-change / drift | once | a `models:` code file changed in the PR but the diagram did not (see cochange-gate.md) |

Output modes: human-readable (default), `--json` (machine-readable), exit code 0/1.
`--strict` is reserved for treating warnings as errors as the check set grows.
