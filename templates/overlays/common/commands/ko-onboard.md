---
name: ko-onboard
description: Explore this repo and fill in AGENTS.md with repo-specific details
---

# Onboard: Customize AGENTS.md for This Repo

You are onboarding this repository for Cursor. Your job is to explore the project, understand its structure, and rewrite `AGENTS.md` with accurate, repo-specific details, replacing the kit's placeholders.

## Step 1: Read the current AGENTS.md and detect the stacks

Read AGENTS.md now — you need to know the baseline before dispatching exploration. Placeholders come in two spellings; treat both as yours to fill: any comment matching `<!-- run /ko-onboard ... -->` **or** `<!-- /ko-onboard: ... -->`.

Then list `.cursor/rules/*.mdc` — the archetype rules present tell you which stacks this repo contains. **If more than one archetype rule exists (e.g. `nestjs-graphql.mdc` + `react-app.mdc`), this is a multi-stack repo: AGENTS.md may be only a skeleton, and your final rewrite must cover EVERY stack — structure, commands, and conventions for the backend AND the frontend, not just the first archetype.** Explore `apps/`, `packages/`, and root-level frontend dirs for each side.

## Step 2: Dispatch Explore agent

Launch an Explore agent (thoroughness: "very thorough") with this prompt:

> Explore this repository and report back a structured summary for writing an AGENTS.md file. Do not assume Node.js, a particular framework, or a particular task runner. Use only commands and conventions evidenced by this repository.
>
> **Repository-owned commands:**
> - Read `AGENTS.md`, `README*`, contributor docs, and CI configuration (`.github/workflows/`, `.buildkite/`, `.gitlab-ci.yml`, or the repo's actual CI files). Record exact install, build, test, lint, type-check, run, and deploy commands where configured.
> - Prefer verified commands in an existing `.cursor/env-recipe.md`. Never invent a missing command; report it as not configured.
>
> **Native manifests and toolchains:**
> - Inspect only the manifests that exist: `package.json` + lockfile and `nx.json`/`project.json`; `pyproject.toml`/`requirements*.txt`; `go.mod`; `pom.xml` or `build.gradle`/`build.gradle.kts`; `Cargo.toml`; and other native build files such as `Makefile` or `justfile`.
> - Identify language/runtime versions from version files, manifests, and CI. Identify the dependency manager from lockfiles rather than preference.
>
> **Project structure:**
> - Map the meaningful source, test, infrastructure, and configuration directories and their ownership boundaries.
> - Identify monorepo/workspace configuration, path aliases, shared libraries, and rebuild/fan-out conventions when present.
>
> **Stack-specific patterns (only where evidence exists):**
> - Frontend: state management, styling, routing, API clients, and the repo's actual component conventions.
> - Backend: application entry points, modules/resolvers/services, API schema ownership, workers, and data stores.
> - GraphQL: identify code-first or SDL-first development, schema/codegen commands, and federation only when configured.
> - AWS: inspect `cdk.json`, CDK app entry points, Serverless/SAM config, Lambda handlers, and deployment workflows when present.
> - Testing: discover configured runners, coverage/integration/e2e layers, test naming, and representative test files.
>
> **Delivery and environment:**
> - Record feature-flag tooling, environment setup, required local services, deployment stages, and post-deploy checks only when evidenced.
> - Read environment variable names and documentation without printing secret values.
>
> Return a structured report with actual values, real script names, real folder paths, and file evidence. Mark unknown or unconfigured items explicitly instead of guessing.

## Step 3: Check MCP setup

If `.cursor/mcp.json` exists, review its server entries and note any that the repo needs (e.g. a GraphQL/schema server). If the repo would benefit from an MCP server it doesn't yet have, mention it as a one-line recommendation — don't configure it yourself.

## Step 3b: Check a11y test tooling (frontend archetypes only)

If the repo is React and `jest-axe` (or `vitest-axe` / `@axe-core/react`) is not in devDependencies, tell the user: without it, the kit's a11y assertions in `/ko-verify` and `/ko-ds-component` can never run automatically. Recommend adding the appropriate axe integration with the repo's declared package manager. Don't install it yourself — surface it as a one-line recommendation.

## Step 3c: Ask the user for the non-derivables (one batched round)

Some Delivery facts can't be read from the repo. Ask **once**, in a single batched round, only for what the Explore report didn't settle:

- Which sibling repos make up this product family, and their local checkout paths?
- Which CI/CD pipelines deploy this repo, and what are the nonProd / prod stage or environment names (for example Buildkite pipelines or GitHub Actions workflows)?
- Which dashboards/monitors do you watch after a deploy?

Anything left unanswered is written into `AGENTS.md` as `UNKNOWN — fill me` — **never guessed**.

## Step 4: Rewrite AGENTS.md

Using the Explore agent's report and the user's answers, rewrite `AGENTS.md` with actual repo-specific details:
- Replace every placeholder matching either dialect (`<!-- run /ko-onboard ... -->` / `<!-- /ko-onboard: ... -->`) with real values from the report or the user's answers — or `UNKNOWN — fill me`
- Multi-stack repos: the skeleton has no per-stack sections — create them from the Explore report (one Repo structure / Commands block per stack, a shared Conventions section)
- Remove sections that don't apply to this repo
- Add sections for patterns the template didn't cover
- Keep it concise — `AGENTS.md` is orientation; `.cursor/rules/` holds the enforceable rules

## Step 5: Report

Summarize the key differences between the template and the customized version.

## Step 6: Offer Knowledge Base Generation

1. Check if `.cursor/knowledge-base/` already exists — if yes, skip this step
2. Check if `.cursor/commands/ko-knowledge-gen.md` is installed — it is a manual-tier command and may not be:
   - **Installed** → ask the user: "Would you like me to generate a knowledge base for this repo? This creates detailed, topic-scoped docs in `.cursor/knowledge-base/` that help Cursor understand this codebase deeply. You can regenerate it anytime with `/ko-knowledge-gen`."
   - **Not installed** → ask instead: "This kit ships a `/ko-knowledge-gen` command that generates topic-scoped docs in `.cursor/knowledge-base/`. It is not installed by default — install it now with `ko-dev-kit install command ko-knowledge-gen` and generate the knowledge base?" Only offer once; if they decline, move on.
3. If the user accepts and the command needed installing: run the install command in the terminal first, then invoke `/ko-knowledge-gen`
4. If the user declines, continue without further nudging

## Important

- Do NOT change any files other than `AGENTS.md`, unless the user opts into knowledge base generation (Step 6)
- Do NOT add speculative information — only document what the Explore agent verified
- If a section from the template doesn't apply to this repo, remove it
- If the repo has patterns not in the template, add them
