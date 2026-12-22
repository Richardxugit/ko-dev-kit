# ko-dev-kit

A CLI that scaffolds **Cursor** configuration for FE/BE/design-system engineering repos. It
detects the repo's archetype and installs matching Cursor resources — slash commands, skills,
subagents, a rule, an `AGENTS.md`, a privacy hook, and MCP/CLI config — into the project's
`.cursor/` (plus a root `AGENTS.md`).

Covers five detectable engineering archetypes — `fe-nx`, `nestjs-graphql`, `design-system`, `nextjs-app`, `react-app` — plus a user-selectable `common` template. Behavior — detection, manifest tracking, pruning, exports — is driven by the scaffolding engine at
`src/scaffold-core/`.

Built for Kmart/Target AU monorepos; the common template also supports repositories using other languages and toolchains.

## Archetypes

| Archetype | Stack | Detected by |
|---|---|---|
| `fe-nx` | TypeScript + pnpm + **Nx** + Next.js 15 + styled-components + Apollo Client | `nx.json`, or an `@nx/*` / `@nrwl/*` dependency |
| `nestjs-graphql` | **NestJS** CLI monorepo + Apollo Federation + Lambda workers | `@nestjs/core` **plus** `nest-cli.json` or `@nestjs/graphql` |
| `design-system` | **Storybook 10 + MUI v6** multi-brand component library | `@mui/material` + a `@storybook/*` dependency **plus** a `.storybook/` dir |
| `nextjs-app` | Standalone **Next.js** app | `next` dependency or `next.config.*` (not an Nx workspace) |
| `react-app` | Standalone **React** app (Vite/CRA/SPA) | `react` dependency, no `next` / Nx / design-system signals |
| `common` | Stack-neutral AI-DLC workflow and repository-discovery template | Not auto-detected; available in the selection list and via explicit override |

A repo can match **multiple archetypes** — an FE+BE monorepo with both `nx.json` and
`nest-cli.json` gets `fe-nx` + `nestjs-graphql`; a React + Nest full-stack repo gets
`react-app` + `nestjs-graphql`. `init` installs the union of their resources. For multi-archetype repos,
`AGENTS.md` is written as a minimal skeleton (no single archetype template can describe the
repo) — `/ko-onboard` explores the real repo and generates the actual content for every stack. `nextjs-app` and
`react-app` never fire inside an Nx workspace (that is `fe-nx`'s job). Every detection prints
its evidence.

## Install

Requires Node ≥ 20.

```bash
git clone <this-repo-url> ko-dev-kit
cd ko-dev-kit && pnpm install && pnpm link --global
```

## Usage

Run inside a repo:

```bash
ko-dev-kit init                              # detect archetype, scaffold .cursor/ + AGENTS.md, prune mismatches
ko-dev-kit init --archetype nestjs-graphql    # non-interactive (CI/scripts)
ko-dev-kit init --archetype nestjs-graphql,fe-nx # multi-archetype monorepo
ko-dev-kit prune                              # remove resources that don't match the archetype
ko-dev-kit install <type> <name> [-g]         # install one resource (skill|agent|command|rule|hook)
ko-dev-kit uninstall <type> <name> [-g]       # remove one installed resource (kept if another kit still needs it)
ko-dev-kit list                               # list available resources
ko-dev-kit export <command-name> [-o dir] [--plugin]   # export a command + dependencies as a portable bundle
ko-dev-kit export-plugin [-n name] [-c cmd,cmd] [-d desc]   # mint a custom Cursor plugin from chosen commands
```

`init` retains the existing interaction. Detected archetypes are shown for confirmation. If none is detected — or the detection is rejected — the selection list contains all five existing archetypes plus `common`. Nothing is auto-selected in this fallback list: choose the stack you intend to use, choose `common`, or submit no selection to cancel. This lets a new, empty repository select its future stack before any stack manifests exist.

The common option uses stack-neutral command and verification templates under `templates/overlays/common/`. Existing archetypes continue to use the unchanged shared templates.

`init` records what it installed in `.cursor/.ko-dev-kit-manifest.json` (kit version, archetype,
file hashes). Re-running `init` uses it to remove files an older kit version shipped that the
current one no longer does — unmodified files only; anything you've edited is kept and reported.
If another installed kit still claims a shared file, it's kept regardless.

Then open the repo in **Cursor**. After scaffolding, run `/ko-onboard` in Cursor to fill the
`AGENTS.md` placeholders with the repo's real commands and conventions.

### Example workflow

```bash
cd ~/repos/ko-services
ko-dev-kit init
# → Detected: nestjs-graphql
# → Created 20 files, skipped 0 (first run)
# → Open in Cursor, run /ko-onboard
```

### Manual install (add individual resources)

```bash
# Add a command that wasn't auto-installed (e.g. ko-feature in a design-system repo)
ko-dev-kit install command ko-feature

# Add a skill to any repo
ko-dev-kit install skill nx-monorepo

# Install globally (available in ALL repos via ~/.cursor/)
ko-dev-kit install command ko-new-command -g

# Remove a resource you no longer want
ko-dev-kit uninstall skill wcag-2.2-aa
```

The `install` command ignores archetype restrictions — it copies any template directly.
`uninstall` checks whether another installed kit still needs the file before removing it.

### Export (share commands without the kit)

```bash
# Bundle a command + all its dependencies into a portable folder
ko-dev-kit export ko-ds-component

# Custom output directory
ko-dev-kit export ko-svc-lambda -o ~/shared-commands

# As an installable single-command Cursor plugin (adds .cursor-plugin/plugin.json)
ko-dev-kit export ko-svc-nest-app --plugin
```

Produces a self-contained folder the recipient copies into their `.cursor/` (or, with
`--plugin`, drops into `~/.cursor/plugins/local/`). No Node, no CLI required on their end.
Dependencies come from the command's frontmatter keys (`skills`/`agents`/`rules`/`skills-optional`)
plus body citations like `.cursor/skills/<name>/…`; the manifest follows the marketplace shape
(displayName/author/license/category/folder pointers) and ships a LICENSE (`--author`, `--license`).

### Mint a custom plugin

```bash
# Interactive — asks for a plugin name, then a flat, space-select list of every command
ko-dev-kit export-plugin

# Non-interactive
ko-dev-kit export-plugin -n backend-starter -c ko-svc-nest-app,ko-svc-lib -d "NestJS scaffolding helpers" \
  --author "Jane Doe <jane@corp.com>" --category developer-tools --keywords nestjs,scaffolding
```

The result in `exported/<name>/` is **marketplace-ready** — the commands, the union of their
skill/agent/rule dependencies (including skills only cited in command bodies), the kit hooks
(`hooks/` + `hooks.json` with plugin-relative paths, opt out with `--no-hooks`), an auto-generated
`mcp.json` (union of the MCP servers for the archetypes that own the selected commands; shared
commands contribute atlassian), a `.cursor-plugin/plugin.json` manifest, a LICENSE, and a README.
Project-scope references to bundled skills (`.cursor/skills/…`) are rewritten to plugin-relative
paths on export. Use it directly (`~/.cursor/plugins/local/<name>`) or push it to any Git repo
and import it via **Cursor Dashboard → Plugins → Add Marketplace**.

## What gets installed

| Resource | Lands at | Ownership |
|---|---|---|
| Slash commands | `.cursor/commands/*.md` (`/ko-*`) | kit-managed (overwritten on `init`) |
| Skills | `.cursor/skills/<name>/SKILL.md` (+ `references/`) | kit-managed |
| Subagents | `.cursor/agents/*.md` | kit-managed |
| Rules | `.cursor/rules/*.mdc` | kit-managed |
| Project context | root `AGENTS.md` | user-protected |
| Hooks | `.cursor/hooks/*.cjs` + `destructive-rules.json` + `.cursor/hooks.json` | scripts and policy JSON kit-managed; `hooks.json` merged (see below) |
| MCP servers | `.cursor/mcp.json` | user-protected |
| CLI permissions | `.cursor/cli.json` | user-protected |

"User-protected" files are created once and never overwritten — edit them freely. Re-running
`init` overwrites every kit-managed file (commands, skills, agents, rules, hook scripts and
policy JSON) with the template version; any local edits to those files are replaced. Keep
project-specific content in `.cursor/specs/` (or user-protected files) instead of editing
kit-managed files in place. Pass `--no-overwrite` to skip existing files entirely.

## Resource matrix

**Shared (`fe-nx`, `nestjs-graphql`, `design-system` — every archetype in this kit):**
- rule: `coding-standards.mdc` (always applied)
- commands: `ko-onboard`, `ko-bugfix`, `ko-test`, `ko-review`, `ko-verify`, `ko-solution-design`
- commands (all except design-system): `ko-feature`, `ko-spike`, `ko-implement`
- agents: `code-reviewer`, `review-specialist`
- hooks: `privacy-block`, `safety-guard` (+ `destructive-rules.json` policy), `grep-negative`, `context-usage`, `session-ledger`; settings: `cli.json` (`.cursor/mcp.json` is generated per archetype set — union of recommended servers)

| Archetype | rule | skills | commands | agent |
|---|---|---|---|---|
| `fe-nx` | `fe-nx.mdc` | `nx-monorepo`, `ts-react-patterns`, `nextjs-app-router`, `nextjs-pages-router`, `wcag-2.2-aa` | `ko-lib-package` | `frontend-developer` |
| `nestjs-graphql` | `nestjs-graphql.mdc` | `nestjs-patterns`, `graphql-apollo`, `apollo-federation`, `serverless-nestjs` | `ko-svc-lambda`, `ko-svc-nest-app`, `ko-svc-lib` | `backend-developer` |
| `design-system` | `design-system.mdc` | `storybook`, `mui-theming`, `component-api-design`, `multi-brand-theming`, `wcag-2.2-aa` | `ko-ds-component` | `design-system-engineer` |
| `nextjs-app` | `nextjs-app.mdc` | `ts-react-patterns`, `nextjs-app-router`, `nextjs-pages-router`, `wcag-2.2-aa` | — | `frontend-developer` |
| `react-app` | `react-app.mdc` | `ts-react-patterns`, `wcag-2.2-aa` | — | `frontend-developer` |
| `common` | `common.mdc` | shared workflow references with common-specific verification guidance | shared commands, including `ko-feature`, `ko-spike`, `ko-implement` | — |

## Lifecycle

Every change flows the same loop — `/ko-feature` or `/ko-bugfix` is the entry, and
verify + review run on **every** pass, not just big features:

```mermaid
flowchart LR
    A["/ko-feature<br/>brainstorm → spec → plan"] --> B["/ko-implement<br/>TDD per task"]
    C["/ko-bugfix<br/>reproduce → root cause → fix"] --> B
    S["/ko-spike<br/>timeboxed experiment"] -.->|go| A
    B --> D["/ko-verify<br/>build/lint/type/test + QA report"]
    D --> E["/ko-review [--team]<br/>severity-ranked findings"]
    E -->|findings file| G["/ko-fix-review<br/>(fresh session)"]
    G --> B
    E -->|ship| F["/ko-pr-creation<br/>commit → push → PR"]
    F --> H["BugBot (if enabled) → merge"]
```

`/ko-implement` runs tests per task (TDD); `/ko-verify` is the gate before review;
`/ko-review` is the gate before PR. On the PR itself, Cursor's BugBot adds an automated
bug pass on top — `/ko-review` reads its comments and dedupes against them.

`/ko-solution-design` is an architecture-first alternative entry point, not an automatic stage in this loop. Its initial run stops at a DRAFT design. Only the explicit `revise`, `tickets`, and `confluence` intents perform those follow-ups; it never implements, deploys, or creates Jira issues.

## Commands reference

### Shared commands (`fe-nx` / `nestjs-graphql` / `design-system`)
| Command | Purpose |
|---------|---------|
| `/ko-onboard` | Explore repo, fill AGENTS.md placeholders with real values |
| `/ko-bugfix` | Systematic debugging (reproduce → locate → fix → verify) |
| `/ko-test` | Generate appropriate tests for a target file |
| `/ko-review [--team] [--guide]` | Review a change set — single pass by default; `--team` dispatches specialist reviewers (compliance, regression, simplicity, frontend, backend, tests) with a consolidated verdict; `--guide` walks you through the diff station by station with you holding the verdict |
| `/ko-fix-review` | Address review feedback — syncs kit findings + human + BugBot comments into one file, fixes each with regression tests. Run in a fresh session |
| `/ko-verify` | Run build/lint/tests and confirm they pass |
| `/ko-pr-creation` | Preview logical commits, push safely, and create a PR with generated title/body |
| `/ko-explain` | Explain a feature/flow/API or a finished change (PR/branch/range) — visual chat answer with mermaid diagrams + file:line citations; target inferred from args or session context, asks when both are absent |
| `/ko-solution-design <requirement>` | Evidence-grounded full-stack architecture with Reuse/Adapt/New analysis, Mermaid/AWS views, and large-design splitting. Initial run writes only a DRAFT. Explicit follow-ups: `revise <slug>` applies feedback in any session, `tickets <slug>` writes local Jira-ready Markdown, and `confluence <slug>` previews then publishes through Atlassian MCP |

### Shared commands (`fe-nx` / `nestjs-graphql` only)
| Command | Purpose |
|---------|---------|
| `/ko-feature [--fast] [--pair]` | End-to-end feature workflow (clarify → design → implement → verify); claims a matching unit of work. `--fast` trades depth for speed (auto-selected when scope is small and requirements are anchored — override with a flag); `--pair` runs execution as a step-by-step pair loop — the human approves each task and can take over anytime |
| `/ko-spike` | Timeboxed throwaway experiment → findings doc + go/no-go decision; never merges |
| `/ko-implement` | Resume/execute a plan from `.cursor/specs/` with checkpoints; picks up in-progress unit stories |

### Manual-install only (SDLC periphery — install when needed)
| Command | Purpose | Install |
|---------|---------|---------|
| `/ko-release-verify` | Jira tickets → PRs → Buildkite deploy state → release runbook (never deploys) | `ko-dev-kit install command ko-release-verify` |
| `/ko-knowledge-gen` | Generate knowledge base — full repo or focused topic | `ko-dev-kit install command ko-knowledge-gen` |
| `/ko-new-command` | Create a new custom `/ko-*` command from plain-English description | `ko-dev-kit install command ko-new-command` |
| `/ko-session-metrics` | What sessions actually cost — turns, tokens, peak context, tool usage; aggregate percentiles calibrate the `context-usage` hook | `ko-dev-kit install command ko-session-metrics` |

### fe-nx commands
| Command | Purpose |
|---------|---------|
| `/ko-lib-package` | Scaffold a new shared package in `packages/` with all config files |

### nestjs-graphql commands
| Command | Purpose |
|---------|---------|
| `/ko-svc-lambda` | Scaffold Lambda worker with `wrapLambda()` pattern |
| `/ko-svc-nest-app` | Scaffold new NestJS app (Apollo Federation subgraph) |
| `/ko-svc-lib` | Scaffold new shared library in `libs/` |

### design-system commands
| Command | Purpose |
|---------|---------|
| `/ko-ds-component` | Scaffold MUI v6 component with 6-file structure. Two profiles: standard (design ready) and discovery (brainstorm API first) |

Note: design-system excludes `/ko-feature`, `/ko-spike`, `/ko-implement` — component work is self-contained via `/ko-ds-component`.

## Agent models

Every agent in `templates/agents/` declares a `model:` in its frontmatter
([Cursor subagent docs](https://cursor.com/docs/subagents)):

- `inherit` (default) — uses whatever model the parent chat runs
- `fast` — Cursor's cheap/fast tier
- a specific model ID — exactly what the Cursor model picker shows (e.g. `composer-2`)

The kit pins `review-specialist` to `fast` because `/ko-review --team` fans out 4-6
specialists per run — quality-critical agents (developers, `code-reviewer`) stay on
`inherit`. To change any agent's cost, edit that agent's `model:` line.

## Commit conventions

The kit teaches AI agents to follow repo-specific commit rules configured in each archetype's `.mdc` rule:

- **fe-nx**: `type: KO-1234 short message` (ticket inside subject)
- **nestjs-graphql**: `type(scope): KOSM-1234: short message` (Conventional + Jira + scope)
- **design-system**: Conventional Commits: `feat(button): add hover state`

Common rules:
1. **A non-main/master branch may commit in an ordinary checkout; a worktree is optional.** Never commit directly on `main`/`master`.
2. **Under 10 words.** Keep commit messages concise.
3. **Validate against Husky.** Check pre-commit hooks before committing.

## Repos with existing `.cursor/` config

If a repo already has `.cursor/rules/` or `.cursor/skills/`, the kit's `copyIfNotExists` behavior
ensures existing files are never overwritten. Kit-installed rules use distinct filenames
(`coding-standards.mdc`, `fe-nx.mdc`, `nestjs-graphql.mdc`, `design-system.mdc`) that coexist
with your existing rules.

## Cursor notes

- **Skills and subagents** are recent Cursor features. Use a current Cursor build; on older
  versions, commands and rules still work.
- **Rules** apply automatically: `coding-standards.mdc` is always on; the archetype rule attaches
  by its `globs`. `AGENTS.md` is loaded by Cursor as project context.
- **Hooks**: `privacy-block` denies reads/shell/MCP/Tab reads touching secret-grade files
  (`.env.secret`, keys, certs, credential stores); plain `.env` files hold dev-environment
  values only and are readable;
  `safety-guard` guards destructive shell commands — **what** it blocks is policy and lives in
  `.cursor/hooks/destructive-rules.json` (merge-protected, team-editable, no JS required): `deny`
  rules hard-block with the safe alternative named (force push without lease, `reset --hard`,
  `clean -f`, `checkout --`, broad `rm -rf`, local publish, sudo deletes, raw-device writes,
  `chmod 777`, `curl|sh`, history rewrites), `ask` rules prompt instead (`--force-with-lease`).
  `rm -rf` is exempt when every target's basename is in `safeDeleteTargets` (node_modules, dist,
  coverage, …) — a guard that false-positives routine work gets switched off.
  `grep-negative` runs on `postToolUse` (matcher `Grep`): when a case-sensitive search returns
  nothing, it reminds the agent that the literal being absent is not the concept being absent —
  re-run case-insensitively with codebase variants before asserting absence.
  `context-usage` pairs `afterAgentResponse` (records each turn's real token count) with
  `postToolUse` (warns): two levels on the way to the context window — 50% suggests deciding at
  the next phase boundary, 75% says Cursor's auto-summarize is close and to wrap up cleanly.
  Re-arms after context drops; `KO_CONTEXT_WINDOW` / `KO_CONTEXT_WARN` / `KO_CONTEXT_HANDOFF`
  override, `KO_CONTEXT_BUDGET=off` disables.
  `session-ledger` appends a metadata-only event stream (timestamps, token counts, model, tool
  names — never message content) to a tmpdir ledger; `/ko-session-metrics` (manual-tier) turns it
  into per-session reports and aggregate peak-context percentiles for calibrating `context-usage`.
  `edit-lint` runs on `postToolUse` (matcher `Write`): after the agent edits a
  TS/JS file it lints just that file with the project's own eslint and feeds errors back as
  `additional_context` — per-file cooldown, errors only, silent when the project has no eslint.
  `hooks.json` is **merged** on re-init: kit-owned entries sync to the template (new wiring and
  matcher/timeout fixes reach existing installs automatically), your own entries are kept
  verbatim, and an unparseable file is left untouched. To disable a kit wiring, delete the
  entry — note a re-init re-adds it, so prefer the hook's env kill-switch where one exists.

## Develop

```bash
pnpm install
pnpm test          # vitest: detection, consistency
pnpm test:watch
pnpm dup-check     # description-overlap audit: no two resources compete for the same request
```

Templates live in `templates/`. Add a resource there and, if it's archetype-specific, register it
in `ARCHETYPE_RESOURCES` in `src/scaffold.js` (otherwise it's treated as shared across all 3
archetypes). `tests/consistency.test.js` validates archetype labels/refs, template existence,
command frontmatter schema, and declared-dependency existence/compatibility. New resource
descriptions must keep `pnpm dup-check --strict` green — an intentional overlap goes in the
script's ACCEPTED_PAIRS with a reason.

## Project structure

```
ko-dev-kit/
├── bin/cli.js           # CLI entry point (init, prune, install, uninstall, export, list)
├── src/
│   ├── detect.js        # Archetype detection logic (fe-nx, nestjs-graphql, design-system)
│   ├── init.js           # init/prune command orchestration
│   ├── scaffold.js       # ARCHETYPE_RESOURCES map + thin wrapper over scaffold-core's engine
│   └── scaffold-core/    # Generic scaffolding engine: frontmatter, manifest, engine, export
├── templates/
│   ├── agents/           # Subagent definitions (5 agents)
│   ├── project-context/  # AGENTS.md templates per archetype (3 files)
│   ├── commands/         # Slash command definitions (19 commands)
│   ├── hooks/            # Hook scripts (.cjs) + hook policy data (destructive-rules.json)
│   ├── rules/            # .mdc rule files (4 rules)
│   ├── settings/         # CLI permissions + MCP config
│   └── skills/           # Skill definitions (16 skills)
├── tests/                # Vitest: detect, consistency
├── package.json
└── README.md
```
