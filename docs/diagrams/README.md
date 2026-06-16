# docs/diagrams/

Architecture diagrams for stalemaid itself. The rule: for any new module, flow, or
schema, a diagram exists **before** the production code. We dogfood our own gate — once a
module lands, its diagram flips to `source_of_truth: code` and stalemaid enforces that the
two co-change from then on.

## Frontmatter (mandatory — it's what the gate reads)

```yaml
---
title: "<short imperative description>"
models: "<the code path(s) this diagram describes>"
source_of_truth: diagram   # diagram | code | spec
last_verified: <commit-sha> <YYYY-MM-DD>   # or `bootstrap <YYYY-MM-DD>` before first commit
diagram_type: flowchart    # flowchart | stateDiagram-v2 | sequenceDiagram | classDiagram | erDiagram
---
```

- **`source_of_truth` lifecycle:** `diagram` (contract, before code) → `code` (derived
  view once built, now gated for drift) → `spec` (external authority; drift means our code
  is wrong).
- **`last_verified`:** the short SHA + date you last confirmed the diagram matches the
  code. `bootstrap <date>` is a sentinel allowed only while `source_of_truth` is `diagram`
  or `spec`.
- **Drift is a bug.** When code a `code`-authoritative diagram describes changes, update
  the diagram in the same PR and bump `last_verified`. stalemaid fails the PR otherwise.

## Render and eyeball (every time you touch a diagram)

```bash
bash tools/render-diagrams.sh
```

PNGs land in gitignored `diagrams-png/`. Open each one and read it — a diagram that parses
can still be wrong. Requires `npm install -g @mermaid-js/mermaid-cli`.

## Diagrams here

- `engine/check-pipeline.md` — top-level `stalemaid check` control flow (five checks → report).
- `engine/cochange-gate.md` — the co-change/drift differentiator.
- `engine/freshness-window.md` — the `last_verified` freshness rule and window build.
