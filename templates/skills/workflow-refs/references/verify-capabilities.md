# ko-verify reference: capability matrix

Build gates from the first available source of verified commands: `.cursor/env-recipe.md`, `AGENTS.md` and contributor docs, CI configuration, then native manifests and task files.

For Node repositories, use the declared package manager and, in Nx, configured affected/target mechanisms. For other repositories, use exact native commands. Never substitute a preferred tool or invent a command.

| Capability | Detect via | If absent |
|------------|-----------|-----------|
| Repo-declared quality gates | Verified commands in env recipe, AGENTS.md, or CI configuration | N/A — not configured |
| Lint | Configured script/target or native lint configuration | N/A — not configured |
| Type check | Configured script/target or CI command | N/A |
| Build | Configured script/target or native build command | N/A |
| Unit / integration tests | Configured native test runner and commands | N/A (repo-health: no test runner) |
| axe a11y | `jest-axe` / `vitest-axe` / `@axe-core/*` when the changed surface is UI | N/A (repo-health: add the appropriate integration) |
| Storybook | `.storybook/` or `@storybook/*` | N/A |
| Playwright / browser e2e | Configured browser runner and test command | N/A (e2e gate skipped) |

`N/A` is not `FAIL`. A gate with no backing tooling is reported as `N/A — not configured`, listed under **Repo Health** with suggested setup, and never blocks the feature recommendation. Only configured-and-failing gates block.
