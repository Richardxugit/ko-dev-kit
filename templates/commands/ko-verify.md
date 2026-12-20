---
name: ko-verify
description: Post-implementation verification — checks lint, build, type check, tests, a11y, storybook, and generates a QA report. Run after completing a feature or plan to confirm quality gates pass before handoff.
skills-optional: [wcag-2.2-aa]
---

# Verify Implementation

Run after completing a feature implementation (or a significant chunk of one) to verify quality gates and generate a QA handoff report — the final step before code review.

Invoke **`superpowers:verification-before-completion`** — run the commands and confirm output before any success claim. If not installed, the gates below still run, but treat every result as unverified.

Continue through all steps even if earlier steps find issues — the goal is to gather all findings into a single report, not to fail fast.

## Lean mode (`/ko-verify --lean`)

Used by the `--fast` feature profile or on request. Run only: Step 1 (scope), Step 1.5 (capability matrix + baseline — still required, it's what keeps lean results honest), type check, and the test suites covering the changed feature. Report results in chat — no QA report file, no Storybook audit, no browser check. The recommendation is capped at **"Lean verification passed — manual QA required before merge"**; lean mode can never output "Ready for code review."

## Step 1: Detect Repository Context and Scope

1. Read `AGENTS.md` and list `.cursor/rules/`: installed archetype rules add stack-specific guidance; no archetype rule means the universal core. A stack pack is optional, never a prerequisite for verification.

2. Determine what to verify:
   - If specs exist in `.cursor/specs/`, list files with unchecked items. If multiple, ask the user to pick. If one, use it.
   - If no spec, use `git diff main...HEAD --name-only` (or `master`) to identify changed files
   - Ask the user to confirm scope if ambiguous

3. If a spec was found, cross-check that all planned deliverables exist in the codebase — key files, functions, and types mentioned in the plan should be present. Report any that are missing as "Incomplete Implementation."

## Step 1.5: Capability Matrix and Base-Branch Baseline

Gates must reflect what THIS repo is actually wired for, and failures must be separated into "introduced by this work" vs "already broken on the base branch." Do this once, before running any gate.

### Capability detection

Use the first verified command source: `.cursor/env-recipe.md`, `AGENTS.md`/contributor docs, CI configuration (`.github/workflows/`, `.buildkite/`, `.gitlab-ci.yml`), then native manifests and task files: `package.json` scripts plus `nx.json`/`project.json`; `pyproject.toml`; `go.mod`; `pom.xml` or `build.gradle`; `Cargo.toml`; `Makefile`, `justfile`, and other repo-owned build files.

For Node repositories, use the declared package manager and, in Nx, configured affected/target mechanisms. For every other repository, use the exact native commands. Never invent a command or substitute a preferred tool for the repo's declared one.

Build the matrix and N/A policy per `.cursor/skills/workflow-refs/references/verify-capabilities.md`. N/A gates are Repo Health items, not failures; only configured-and-failing gates block.

### Base-branch baseline

For every gate that FAILS, determine whether the failure pre-exists on the base branch before
attributing it to the feature — the worktree procedure is in
`.cursor/skills/workflow-refs/references/verify-baseline.md`. Failures present on base are reported
as `PRE-EXISTING (also fails on base)` under Repo Health; only the delta counts against the feature.

Shortcut: if a gate passes on HEAD, skip its baseline run. Cache baseline results for the session.

## Step 2: Lint, Type Check, Build

Run the project's configured lint, type-check, and build commands from the capability matrix to catch errors before testing. For Nx, use its affected/target mechanism when configured; for other repositories, use the exact commands discovered from AGENTS.md, the env recipe, CI configuration, or native build files. Gates with no backing tooling are `N/A`, not run.

Apply the Step 1.5 baseline to any failures — only failures introduced by this work are blocking; they must be fixed before tests can be trusted.

## Step 3: Test Coverage Verification

Check that the implementation has appropriate tests at each configured level. What "appropriate" means depends on the changed surface and existing project conventions. Discover the test runner and commands from the capability matrix, not from an assumed language or framework.

Follow the applicable installed-pack checks or universal fallback, plus the coverage report format, in
`.cursor/skills/workflow-refs/references/verify-archetype-tests.md`.

## Step 4: Accessibility Audit (UI Changes Only)

Run this step only when the changed files include a user-facing UI surface. Otherwise record `N/A — no UI surface changed`. Do not infer UI applicability from an archetype name alone.

Activate the `wcag-2.2-aa` skill and audit all changed/new components. If the skill is not available,
use the fallback code-review checklist in
`.cursor/skills/workflow-refs/references/verify-a11y-checklist.md` instead.

1. **Automated** — Check axe results from the test suite (run in Step 3). If axe tests are missing for any component, flag it explicitly: "No automated a11y verification for `<file>` — axe test required."

2. **Code review** — checklist per the skill (or the fallback reference).

3. **Report** findings by severity (critical / serious / moderate) with WCAG criterion references.

## Step 5: Storybook Verification (When Configured)

Check whether Storybook is installed: look for `.storybook/` or `@storybook/*` in the project's dependencies. If not configured, record `N/A` and skip this step regardless of archetype.

1. Check that new/changed components have `.stories.tsx` files
2. Verify stories cover meaningful states (Default, Loading, Error, Disabled, Empty)
3. If Storybook is running, check the a11y addon tab for violations
4. Report missing or incomplete stories

## Step 6: Browser / Live Verification (Runnable UI Changes Only)

Skip with `N/A` when the change has no browser-rendered surface. For UI changes, use the runnable dev server and browser tooling discovered in the capability matrix; do not require a particular frontend archetype.

**Preflight first:** confirm a dev server is runnable from the repo's documented/configured command and its port is free. No runnable server → record the skip and move on; don't fight the environment.

Then follow the tier procedure (Playwright MCP when configured, fallback otherwise) and skip
conditions in `.cursor/skills/workflow-refs/references/verify-browser-tiers.md`.

In any non-trivial skip case, the final recommendation in Step 8 cannot be "Ready for code review."

## Step 7: Generate QA Report

Produce a QA handoff report that tells a human tester exactly what needs manual attention. Save to
`.cursor/specs/qa-reports/YYYY-MM-DD-<feature-name>.md` using the template in
`.cursor/skills/workflow-refs/references/verify-qa-report-template.md`.

## Step 8: Report to User

Present a summary:
- Lint / type / build results
- Test results (pass/fail counts)
- A11y audit findings (critical issues if any)
- Storybook coverage
- **Browser verification:** `browser verification: PASS|FAIL|SKIPPED` (top-level signal)
- Implementation completeness (any missing deliverables)
- Path to the QA report file

**Recommendation logic:**

Only **introduced** failures count against the feature. `N/A` gates and `PRE-EXISTING` failures never block — they appear under Repo Health instead.

| Conditions | Recommendation |
|-----------|----------------|
| All configured checks PASS or pre-existing-only, browser verification PASS | "Ready for code review" (note Repo Health items) |
| Browser verification FAIL | "Address browser issues before review" |
| Browser verification SKIPPED (non-UI change) | "Ready for code review" if other checks pass |
| Browser verification SKIPPED (no runner) | "Manual browser testing required before review" |
| Any check has introduced failures | "Address N issues before review" with the specific introduced issues listed |

**Unit-of-work bolt log:** if the verified work belongs to a unit (`.cursor/specs/*/stories.md` — only when the `unit-of-work` skill is installed, shipped by ko-product-kit), append a bolt-log row (`verify` / `/ko-verify` / gate outcome summary, e.g. "all gates pass" or "2 introduced failures"). Append-only — never edit prior rows.

Finish by suggesting `/ko-review` on the diff.
