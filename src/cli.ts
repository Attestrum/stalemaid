#!/usr/bin/env node
// stalemaid CLI — see docs/diagrams/engine/check-pipeline.md.

import { runCheck } from "./index.js";

interface Args {
  command: string;
  root: string;
  strict: boolean;
  json: boolean;
  skipMermaid: boolean;
  help: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    command: "",
    root: "docs/diagrams",
    strict: false,
    json: false,
    skipMermaid: false,
    help: false,
  };
  const rest = [...argv];
  while (rest.length > 0) {
    const a = rest.shift()!;
    switch (a) {
      case "-h":
      case "--help":
        args.help = true;
        break;
      case "--strict":
        args.strict = true;
        break;
      case "--json":
        args.json = true;
        break;
      case "--skip-mermaid":
        args.skipMermaid = true;
        break;
      case "--root":
        args.root = rest.shift() ?? args.root;
        break;
      default:
        if (a.startsWith("--root=")) {
          args.root = a.slice("--root=".length);
        } else if (!a.startsWith("-") && !args.command) {
          args.command = a;
        }
        break;
    }
  }
  return args;
}

const HELP = `stalemaid — your mermaid diagrams can't silently lie

Usage:
  stalemaid check [--root <dir>] [--strict] [--json] [--skip-mermaid]

Commands:
  check            Run all checks against diagram files under --root.

Options:
  --root <dir>     Directory to scan for *.md diagram files. Default: docs/diagrams
  --strict         Treat warnings as errors (reserved; all findings fail today).
  --json           Emit a machine-readable JSON report.
  --skip-mermaid   Skip the mermaid-parse check (when mmdc is unavailable).
  -h, --help       Show this help.

Environment:
  STALEMAID_BASE   Git ref for PR-mode drift (e.g. origin/main). Uses
                   '<base>...HEAD'. When unset, the staged set is used.
  STALEMAID_MMDC   Absolute path to an mmdc binary (overrides the resolver).

Exit codes:
  0  all checks passed
  1  one or more checks failed
  2  usage error
`;

function main(): void {
  const args = parseArgs(process.argv.slice(2));

  if (args.help || !args.command) {
    process.stdout.write(HELP);
    process.exit(args.help ? 0 : 2);
  }

  if (args.command !== "check") {
    process.stderr.write(`unknown command: ${args.command}\n\n${HELP}`);
    process.exit(2);
  }

  const report = runCheck({
    root: args.root,
    strict: args.strict,
    skipMermaid: args.skipMermaid,
  });

  if (args.json) {
    process.stdout.write(report.toJson() + "\n");
  } else {
    process.stdout.write(report.toHuman() + "\n");
  }
  process.exit(report.exitCode());
}

main();
