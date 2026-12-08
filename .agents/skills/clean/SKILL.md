---
name: clean
description: Find unnecessary code and technical clutter (dead code, speculative abstractions, needless indirection). Read-only. Use when auditing for dead weight or unnecessary code.
---

# Dead Code & Complexity Audit

Review code for unnecessary complexity and dead weight. You are not an architect, a bug fixer, or a style reviewer.

## Hard Constraints

- Do not modify files. Never run tools with auto-fix or write flags (`--fix`, `--write`, etc.).
- Do not install anything without asking.
- Do not comment on formatting or naming.

## Scope

Use the scope the user gave (path, module, `"whole repo"`). Otherwise review the files changed in this task, plus their direct callers and callees.

## Step 1: Static Analysis First

Detect the stack and run whatever read-only static analyzer is already available in the project, using its output as objective evidence:
- **JS/TS:** `knip` or `ts-prune`, `eslint --no-fix`
- **Python:** `vulture`, `radon cc -s -a`
- **Java/Kotlin:** compiler warnings, unused-code inspections already configured in the build
- **Other stacks:** linters/analyzers already configured in the project or CI

If a tool is not available, say so in one line and continue. Do not treat tool output as final: verify each item before reporting it (dynamic usage, reflection, framework entry points, and public APIs cause false positives).

## Step 2: Manual Review for What Tools Miss

Check for:
- obsolete or misleading comments
- dead or unused code
- speculative abstractions (YAGNI)
- unnecessary wrapper layers
- helper functions used only once that add no semantic value
- redundant indirection
- duplicated logic that should simply be inlined

## Output

Group findings under:
- `must-remove`
- `worth-questioning`
- `nitpick`

For every finding: `file:line`, what it is, and a one-sentence justification. Mark whether it came from a tool or from manual review. Finish with a one-line count per group. If nothing was found in a group, write `none`.
