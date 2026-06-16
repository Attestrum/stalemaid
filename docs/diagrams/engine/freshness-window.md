---
title: "Freshness check: last_verified SHA within rolling commit window, bootstrap rule"
models: "src/checks.ts, src/git.ts"
source_of_truth: diagram
last_verified: bootstrap 2026-06-15
diagram_type: flowchart
---

# Freshness window

`last_verified` must prove the diagram was checked against the code recently. It is either
a `bootstrap <date>` sentinel (allowed only before the diagram is code-authoritative) or a
`<short-sha> <date>` pair whose SHA must fall inside a rolling window of the most recent N
commits.

The window is built from `git log --pretty=format:%h -n <N> -- . :!<exclude>`. Docs-only
paths (e.g. `CHANGELOG.md`) are excluded so a pure-docs commit doesn't age real diagram
SHAs out of the window — a boundary-slippage failure mode the reference impl hit three
times. Matching is OR-based: a mixed commit that also touched real code still counts.

```mermaid
flowchart TD
    start([check_freshness]) --> read[Read last_verified<br/>and source_of_truth]
    read --> boot{value starts<br/>with 'bootstrap '?}

    boot -- yes --> sot{source_of_truth?}
    sot -- diagram or spec --> okBoot([PASS: bootstrap allowed])
    sot -- code --> failBoot([FAIL: code needs a real SHA])
    sot -- other --> failSot([FAIL: invalid source_of_truth])

    boot -- no --> parse[Split into sha + date]
    parse --> hasDate{date present?}
    hasDate -- no --> failDate([FAIL: missing date])
    hasDate -- yes --> inWin{sha in recent<br/>N-commit window?}
    inWin -- yes --> okSha([PASS])
    inWin -- no --> failSha([FAIL: re-verify and<br/>bump the SHA])
```

## The window build (src/git.ts)

```mermaid
flowchart LR
    a([recentShas N, excludes]) --> b[git log --pretty=format:%h<br/>-n N -- . :!CHANGELOG.md ...]
    b --> c{git ok?}
    c -- no repo / no commits --> d[empty set:<br/>bootstrap diagrams pass,<br/>SHA-bearing fail closed]
    c -- yes --> e[set of short SHAs]
```

## Rules

- `bootstrap <date>` passes only for `source_of_truth: diagram` or `spec`. A `code` diagram
  with a bootstrap token fails — it must carry the SHA of the commit that verified it
  against the implementation.
- No git repo or zero commits → empty window. Bootstrap diagrams still pass; any diagram
  asserting a real SHA fails closed (we can't prove freshness, so we don't pretend to).
- Window size N defaults to 30, matching the reference; configurable later.
