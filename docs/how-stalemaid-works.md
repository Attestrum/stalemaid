# Diagram Co-Change Gating: Keeping Mermaid Diagrams Honest in CI

Engineering documentation / feature explanation. Describes `stalemaid check`, the read-only
command that verifies every mermaid diagram in a repository against the code it claims to
model, and fails a pull request when the two drift apart. *Does this diagram still match the
code it describes — and if the code just changed, did the diagram change with it?* Intended
for engineers and teams who keep diagrams-as-code and need them to stay true over time.

Companion to the project [`README`](../README.md) (install and quick start) and the diagram
convention in [`docs/diagrams/README.md`](diagrams/README.md) (the frontmatter every governed
diagram carries). stalemaid governs its own diagrams under `docs/diagrams/engine/`.

Status: applies to **stalemaid v0.1.0** — the `stalemaid` CLI and the GitHub Action as
published. The worked example in §3 is genuine, unedited tool output.

---

## TL;DR

Diagrams checked into a repo go stale the moment the code moves and the diagram doesn't, and
a stale diagram is worse than none because people trust it. `stalemaid check` reads the
provenance header on each `docs/diagrams/**/*.md` file — `models:` (the code paths the diagram
describes), `source_of_truth` (`diagram | code | spec`), and `last_verified` (a short SHA +
date) — and runs five checks in CI: the mermaid parses, the frontmatter is complete,
`last_verified` is recent, the `models:` paths exist, and — the one that does the real work —
**code and its diagram co-change in the same pull request**. It is a pure read over the repo
and its git history, mutates nothing, and produces a deterministic pass/fail. Runs as a GitHub
Action or a pre-commit hook.

## 1. What it is

`stalemaid check [--root <dir>]` is a deterministic, read-only check over the diagram files in
a repository. It has no write path, changes no files, and signs nothing — it walks the
markdown diagrams under `--root` (default `docs/diagrams`), reads each one's frontmatter and
mermaid, consults git, and reports what passed and what failed.

Each diagram is a markdown file with a small, mandatory header:

```yaml
---
title: "Billing flow"
models: "src/billing.ts, src/lib/charge.ts"   # the code this diagram describes
source_of_truth: code                          # diagram | code | spec
last_verified: a1b2c3d 2026-06-16              # short SHA + date
diagram_type: flowchart
---
```

A single run applies five checks:

- **frontmatter** — every diagram declares `title`, `models`, `source_of_truth`, and
  `last_verified`. A diagram with no header has nothing to govern, so this fails closed.
- **freshness** — `last_verified` carries a short SHA that falls inside a rolling window of
  recent commits (docs-only churn excluded so a pure-docs commit can't age a real SHA out of
  the window). A `bootstrap <date>` sentinel is allowed only while a diagram is still a
  planning contract (`source_of_truth: diagram | spec`).
- **mermaid** — every ` ```mermaid ` block parses, via mermaid-cli (`mmdc`).
- **forward-ref** — for a `source_of_truth: code` diagram, every file path in `models:`
  exists on disk. (Planning and spec diagrams may legitimately point at code that doesn't
  exist yet, so they are skipped here.)
- **co-change / drift** — for a `source_of_truth: code` diagram, if a code file named in
  `models:` is in the pull request's change-set but the diagram itself is not, that is drift
  and the check fails.

The `source_of_truth` field describes a lifecycle: a diagram starts as the **`diagram`**
(the contract you draw before the code exists), flips to **`code`** once the code lands (now a
derived view, gated for drift), or is marked **`spec`** when an external specification is
authoritative and your code must match it. Only `code` diagrams are drift-gated.

```mermaid
flowchart TD
    C(["stalemaid check --root docs/diagrams"]) --> W["walk *.md diagrams"]
    W --> WIN["build freshness window<br/>(recent commit SHAs)"]
    WIN --> P{"for each diagram"}
    P -->|next| FM["frontmatter complete?"]
    FM -->|ok| FR["last_verified fresh?"]
    FM -->|missing| REC["record failure"]
    FR --> MM["mermaid parses?"]
    MM --> P
    P -->|all done| FWD["forward-ref:<br/>models: paths exist"]
    FWD --> CH["git change-set<br/>(base...HEAD or staged)"]
    CH --> DR["co-change / drift:<br/>code in models: changed<br/>but diagram did not?"]
    DR --> RPT{"any failures?"}
    RPT -->|yes| E1(["report · exit 1"])
    RPT -->|no| E0(["report · exit 0"])
```

## 2. Why it is valuable

A diagram is only useful while it is true. The expensive failure isn't a malformed
diagram — those get noticed — it's a diagram that still *parses and renders cleanly* but
quietly describes a system that no longer exists. The reader who trusts it pays the cost
weeks later, far from the change that broke it. stalemaid moves that cost to the cheapest
possible moment: the pull request that introduces the drift.

This is a different posture from most documentation-freshness tooling, which tends to flag
staleness *after* a change has already merged, or to regenerate documentation automatically.
stalemaid instead makes co-change a **pre-merge gate** keyed to the code each diagram declares
it models: touch the code without touching its diagram and the build fails, with a message
naming the file and what to do. The signal is deterministic — it reads the git change-set, not
a heuristic — so the same pull request produces the same verdict on every machine.

Two caveats, stated up front. First, stalemaid checks **structural** co-change, not
**semantic** correctness: it guarantees the diagram was updated alongside the code, not that
the update is right. The eyeball pass — render the diagram and read it — stays a human step;
stalemaid is what forces that step to happen at all. Second, it only governs diagrams that
declare what they model. A diagram with no `models:` header, or one left as a planning
`diagram`, is not drift-gated — opting a diagram into the gate is the deliberate act of
setting `source_of_truth: code`.

## 3. How to use it

The command takes a directory of diagrams:

```
stalemaid check [--root <dir>] [--strict] [--json] [--skip-mermaid]
```

- **`--root <dir>`** — directory to scan for `*.md` diagram files (default: `docs/diagrams`).
- **`--json`** — emit a machine-readable report instead of the human one.
- **`--skip-mermaid`** — skip the parse check where a headless browser isn't available.
- **`STALEMAID_BASE`** — a git ref (e.g. `origin/main`) for pull-request drift, comparing
  `<base>...HEAD`. Unset, stalemaid uses the staged set (`git diff --cached`), which is what
  makes it work as a pre-commit hook.

Exit code is `0` when everything passes, `1` when any check fails, `2` on a usage error — so
it drops straight into CI.

### Worked example (genuine output)

Take a repo with `src/billing.ts` and a diagram `docs/diagrams/billing.md` whose header reads
`models: src/billing.ts` and `source_of_truth: code`. On a clean checkout:

```
$ stalemaid check
stalemaid: 5 checks run, 0 failure(s)
```

Now change the modeled code in a pull request, but leave the diagram untouched:

```
$ stalemaid check
stalemaid: 5 checks run, 1 failure(s)
  FAIL [drift] docs/diagrams/billing.md: code file src/billing.ts changed but referencing
       diagram docs/diagrams/billing.md (source_of_truth: code) was not changed in the same
       PR/commit — update the diagram and bump last_verified
```

Update the diagram in the same change — redraw the flow, bump `last_verified` — and it clears:

```
$ stalemaid check
stalemaid: 5 checks run, 0 failure(s)
```

As a GitHub Action on every pull request (`fetch-depth: 0` is required — the drift and
freshness checks read git history):

```yaml
# .github/workflows/diagrams.yml
on: pull_request
jobs:
  stalemaid:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: Attestrum/stalemaid@v0
        with:
          root: docs/diagrams
```

Or locally, catching drift before the commit is even made:

```
# .git/hooks/pre-commit
npx stalemaid check --root docs/diagrams || exit 1
```

## 4. When to use it

stalemaid earns its place wherever a diagram is meant to stay true to code over time:

- **On every pull request, in CI** — the primary use. Drift fails the build with an
  actionable message, so a stale diagram never silently merges.
- **As a pre-commit hook** — with no `STALEMAID_BASE`, it checks the staged set, so you catch
  drift on your own machine before pushing.
- **When promoting a diagram from plan to source of truth** — once the code lands, flip the
  diagram to `source_of_truth: code` and pin `last_verified` to the implementing commit. From
  then on the gate keeps the two in lockstep.
- **As periodic re-verification** — because `last_verified` ages out of the rolling window, a
  long-untouched `code` diagram eventually fails freshness, prompting a human to re-confirm it
  still matches and bump the SHA.

## 5. Why we made it — design philosophy

**Drift is a bug, caught at the cheapest moment.** The cheapest place to catch a wrong
diagram is the pull request that makes it wrong — not a reader's confusion months later.
stalemaid treats a code change without its diagram change as a build failure, deliberately, so
the correction happens while the author still has the context.

**The diagram declares what it models.** The whole gate rests on one small header: `models:`
names the code paths a diagram describes. That declaration is what turns "keep your docs
updated" from a wish into a checkable rule, and what lets the tool stay precise — it only
flags drift for code a diagram actually claims to cover.

**Deterministic, and in the pull request.** The drift signal is the git change-set, not a
guess. Both the diagram path and the changed-file paths are normalized to absolute before
comparison so a relative `--root` can't produce a false positive, and every git invocation
runs with a sanitized environment so inherited `GIT_*` variables can't silently redirect it.
Same pull request, same verdict, every machine.

**Structural, not semantic — and honest about it.** stalemaid guarantees the diagram moved
with the code; it does not claim the diagram is correct. Rendering it and reading it stays a
human step. The tool's job is to make sure that step can't be skipped, and it says so rather
than implying more.

**It governs its own diagrams.** The diagrams describing stalemaid's own pipeline live under
`docs/diagrams/engine/` and are marked `source_of_truth: code`, so stalemaid runs its own gate
against itself in CI. The tool either keeps its own diagrams honest or it fails its own build.

That is the whole intent: a small, single-purpose check that makes a diagram's claim about the
code verifiable, forces the claim to be re-made whenever the code changes, and is honest about
the one thing it leaves to a human.

---

### Links

- Source and issues: <https://github.com/Attestrum/stalemaid>
- Package: <https://www.npmjs.com/package/stalemaid>
- mermaid-cli (`mmdc`), used for the parse check: <https://github.com/mermaid-js/mermaid-cli>
