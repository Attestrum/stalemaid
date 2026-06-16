---
title: "Co-change / drift gate: code in models: changed but diagram did not"
models: "src/checks.ts, src/git.ts"
source_of_truth: diagram
last_verified: bootstrap 2026-06-15
diagram_type: flowchart
---

# Co-change / drift gate

The differentiator — the seam Drift (AST-staleness) and Swimm (auto-fix) leave open. For
every `source_of_truth: code` diagram, intersect its `models:` file paths with the PR
change-set. If a modeled code file changed but the diagram itself did not change in the same
PR, that is drift and CI fails.

Two ways to get the change-set, both in `src/git.ts`:
- **PR mode** (`STALEMAID_BASE` set, e.g. `origin/main`): `git diff --name-only base...HEAD`.
- **Pre-commit mode** (no base): `git diff --cached --name-only` (the staged set).

Both sides of the comparison are normalized to absolute paths before intersection — a
relative `--root` would otherwise make the diagram path never match the absolute change-set
and fire false drift. (This was a real, thrice-recurring bug in the reference impl.)

```mermaid
flowchart TD
    start([check_drift]) --> base{STALEMAID_BASE<br/>set?}
    base -- yes --> diff1[git diff --name-only<br/>base...HEAD]
    base -- no --> diff2[git diff --cached<br/>--name-only]
    diff1 --> norm[Normalize change-set<br/>to absolute paths]
    diff2 --> norm
    norm --> loop{For each<br/>source_of_truth: code<br/>diagram}
    loop -- next --> sot{source_of_truth<br/>== code?}
    sot -- no, skip --> loop
    sot -- yes --> dchg[diagram_changed =<br/>change-set has this diagram?]
    dchg --> tloop{For each models:<br/>token that is a<br/>file path}
    tloop -- path --> inset{code path in<br/>change-set?}
    inset -- no --> tloop
    inset -- yes --> both{diagram also<br/>changed?}
    both -- yes, co-changed --> tloop
    both -- no --> drift[record DRIFT:<br/>code changed,<br/>diagram did not]
    drift --> tloop
    tloop -- done --> loop
    loop -- done --> out([return drift findings])
```

## Rules that keep it honest

- Only `source_of_truth: code` diagrams are gated. A `diagram` (planning) or `spec`
  (external-authoritative) file describes contracted or external state — its `models:`
  paths may legitimately not match the current code yet, so drift does not apply.
- Bare-identifier `models:` tokens (no `/`) are skipped here — drift is tracked at file
  level only. Symbol-level coverage is a post-v1 concern.
- Empty change-set (no git, or nothing staged) → no drift findings; the other four checks
  still run.
