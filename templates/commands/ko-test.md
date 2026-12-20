---
name: ko-test
description: Generate or repair tests using the repo's existing test framework and conventions
---

# Generate / Repair Tests

Create or update tests for a file, module, changed behavior, or reported failure. Match the repository instead of imposing a preferred language or framework.

## Step 1: Establish Repository Context

1. Locate the target and read its implementation plus nearby callers.
2. Read `AGENTS.md`, applicable `.cursor/rules/*.mdc`, native build/test configuration, and the closest existing tests.
3. Identify the repo's existing test framework, test naming/location conventions, assertion style, test utilities, and exact commands from `package.json`, `pyproject.toml`, `go.mod`, `pom.xml`, `build.gradle`, `Cargo.toml`, CI configuration, or other native files that exist.
4. If no test runner is configured, report that gap and ask before introducing one. Never invent a test command or claim an unrun test passed.

## Step 2: Match the Existing Test Layers

Use the nearest peer tests and changed behavior to choose the appropriate level: unit, integration, contract, UI interaction, API, infrastructure, or end-to-end. Not every repository has every layer.

- Mirror existing file placement and naming. Classify each helper or harness as **[REUSE]** an existing one, **[ADAPT]** a peer pattern, or **[NEW]** only when neither fits; reuse is the default.
- Follow the project's established isolation style. Mock only out-of-process boundaries such as HTTP services, databases, queues, and cloud APIs; do not mock the unit under test or internal modules merely to force a result.
- For bug fixes, reproduce the reported behavior in a regression test before changing implementation code.

## Step 3: Write a Failing Test First

Cover the requested behavior and relevant edge/error paths. Run the narrowest configured test command and confirm the new test fails for the expected reason before implementing or repairing production code.

If the test already passes, investigate whether it actually exercises the behavior; do not manufacture a failure or weaken the assertion.

## Step 4: Implement Focused Tests

Tests must be deterministic, isolated, and meaningful:

- Arrange real inputs and observable outputs; avoid assertions on private implementation details.
- Cover success, boundary, and error behavior that the requirement or implementation exposes.
- Use existing async, time, randomness, and environment helpers so tests do not depend on wall-clock timing, ordering, network access, or shared state.
- For UI changes, follow existing interaction and accessibility test conventions when configured.
- For API/schema/infrastructure changes, use the repository's contract, snapshot, synthesis, or integration tests only where those mechanisms already exist or the task explicitly adds them.

## Step 5: Run and Iterate

1. Run the focused test with the repository's exact command.
2. Fix the production code or the test according to the observed failure; never reverse-engineer a value just to make an assertion green.
3. Run the relevant package/module suite and then the configured affected or full suite required by the change.
4. Report actual pass/fail counts and any pre-existing failures separately. Do not stop at an unexecuted dry run.

## Step 6: Run Applicable Static Gates

Run the repo-configured lint, formatting check, type check, build, schema validation, or infrastructure synthesis commands affected by the test changes. Mark unconfigured gates `N/A`; do not substitute tools from another stack.

## Report

- Test files created or updated and the behaviors covered.
- Exact commands run and their real results.
- Regression evidence for bug fixes: failing before, passing after.
- Remaining unconfigured or unrun checks, explicitly marked rather than presented as passes.

Continue with `/ko-verify` before review, then `/ko-review` on the complete diff. `/ko-pr-creation` handles the final preview → commit → push → GitHub PR flow.
