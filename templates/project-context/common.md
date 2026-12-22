# Project Context: Common project

This repository uses the common AI-DLC template because no supported stack-specific archetype was detected. Every project fact below must come from repository evidence rather than assumptions.

<!-- run /ko-onboard to replace placeholders with verified repository details -->

## Stack

- **Languages and frameworks:** <!-- /ko-onboard: identify from source and native manifests -->
- **Runtime and tool versions:** <!-- /ko-onboard: read version files, manifests, and CI -->
- **Dependency and task runner:** <!-- /ko-onboard: use the lockfile and repository scripts -->
- **Test frameworks:** <!-- /ko-onboard: identify configured runners and test locations -->
- **CI/CD:** <!-- /ko-onboard: record the real quality and deployment workflows -->

## Repository structure

<!-- /ko-onboard: map the meaningful source, test, infrastructure, and configuration directories -->

## Commands

Use the repository's own commands. Do not substitute npm, pnpm, yarn, or another tool without evidence.

| Task | Command |
|------|---------|
| Install dependencies | <!-- /ko-onboard: verified install command --> |
| Run locally | <!-- /ko-onboard: verified run command or N/A --> |
| Build / compile | <!-- /ko-onboard: verified build command or N/A --> |
| Lint / format check | <!-- /ko-onboard: verified commands or N/A --> |
| Type check | <!-- /ko-onboard: verified command or N/A --> |
| Unit / integration tests | <!-- /ko-onboard: verified commands or N/A --> |
| End-to-end tests | <!-- /ko-onboard: verified commands or N/A --> |

## Conventions

- Match the surrounding code and existing project layout; reuse established modules before introducing new patterns.
- Follow `.cursor/rules/coding-standards.mdc` for cross-stack behavior. Apply language-specific guidance only when that language is present.
- Read existing tests before changing behavior. Add or update tests in the repository's configured framework.
- Keep secrets out of source, logs, tests, specs, and generated documents.
- Use the commit convention evidenced by repository history and hooks.

## Architecture and boundaries

<!-- /ko-onboard: document the actual entry points, data flow, external dependencies, and ownership boundaries -->

## AI-DLC workflow

| Command | Purpose |
|---------|---------|
| `/ko-onboard` | Explore the repository and replace this skeleton with verified project context |
| `/ko-feature <name>` | Brainstorm → spec → plan → implement → verify → review |
| `/ko-spike <question>` | Timeboxed experiment with findings and a go/no-go decision |
| `/ko-implement [plan]` | Resume an approved plan from `.cursor/specs/` |
| `/ko-bugfix <description>` | Reproduce, find root cause, fix, and add regression coverage |
| `/ko-test <target>` | Generate or repair tests using the repository's configured framework |
| `/ko-verify` | Run applicable repository-owned quality gates and produce a QA report |
| `/ko-review [--team]` | Review the complete diff before delivery |
| `/ko-fix-review <PR>` | Address review findings in a fresh session |
| `/ko-pr-creation` | Preview logical commits, commit, push, and create a GitHub PR |

The usual path is `/ko-feature` → implementation and tests → `/ko-verify` → `/ko-review` → `/ko-pr-creation`. Use `/ko-spike` first when a technical question needs evidence.

## Delivery

- **Environments and deployment:** <!-- /ko-onboard: verified pipeline and environment names -->
- **Feature flags:** <!-- /ko-onboard: tool and conventions, or N/A -->
- **Post-deploy checks:** <!-- /ko-onboard: smoke checks, dashboards, and monitors -->
- **Related repositories:** <!-- /ko-onboard: product-family repositories and local paths -->
