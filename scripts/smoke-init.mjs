#!/usr/bin/env node
// Smoke test the real init interaction: confirm detected archetypes, or choose
// common / a future stack from the selection list when detection finds nothing.
import { execFileSync } from 'child_process';
import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = path.join(repoRoot, 'bin', 'cli.js');

const FIXTURES = [
  {
    name: 'fe-nx', expected: ['fe-nx'],
    files: { 'package.json': {}, 'nx.json': {} },
    expect: ['.cursor/rules/fe-nx.mdc', '.cursor/rules/coding-standards.mdc', '.cursor/commands/ko-lib-package.md', 'AGENTS.md'],
    reject: ['.cursor/commands/ko-svc-lib.md', '.cursor/commands/ko-ds-component.md', '.cursor/rules/nestjs-graphql.mdc'],
  },
  {
    name: 'nestjs-graphql', expected: ['nestjs-graphql'],
    files: { 'package.json': { dependencies: { '@nestjs/core': '^10.0.0' } }, 'nest-cli.json': {} },
    expect: ['.cursor/rules/nestjs-graphql.mdc', '.cursor/commands/ko-svc-lib.md', '.cursor/commands/ko-feature.md'],
    reject: ['.cursor/commands/ko-lib-package.md', '.cursor/rules/fe-nx.mdc'],
  },
  {
    name: 'design-system', expected: ['design-system'],
    files: {
      'package.json': { dependencies: { '@mui/material': '^6.0.0' }, devDependencies: { '@storybook/react': '^10.0.0' } },
      '.storybook/main.ts': 'export default {};\n',
    },
    expect: ['.cursor/rules/design-system.mdc', '.cursor/commands/ko-ds-component.md'],
    reject: ['.cursor/commands/ko-feature.md', '.cursor/commands/ko-spike.md', '.cursor/commands/ko-implement.md', '.cursor/commands/ko-svc-lib.md'],
  },
  {
    name: 'nextjs-app', expected: ['nextjs-app'],
    files: { 'package.json': { dependencies: { next: '^15.0.0', react: '^19.0.0' } } },
    expect: ['.cursor/rules/nextjs-app.mdc', '.cursor/commands/ko-feature.md', '.cursor/skills/nextjs-app-router/SKILL.md', '.cursor/agents/frontend-developer.md'],
    reject: ['.cursor/commands/ko-lib-package.md', '.cursor/rules/fe-nx.mdc', '.cursor/rules/react-app.mdc', '.cursor/skills/nx-monorepo/SKILL.md'],
  },
  {
    name: 'react-app', expected: ['react-app'],
    files: { 'package.json': { dependencies: { react: '^19.0.0', 'react-dom': '^19.0.0' } } },
    expect: ['.cursor/rules/react-app.mdc', '.cursor/commands/ko-spike.md', '.cursor/skills/ts-react-patterns/SKILL.md'],
    reject: ['.cursor/rules/nextjs-app.mdc', '.cursor/skills/nextjs-app-router/SKILL.md', '.cursor/commands/ko-svc-lib.md'],
  },
  {
    name: 'nestjs-graphql,react-app', expected: ['nestjs-graphql', 'react-app'],
    files: {
      'package.json': { dependencies: { '@nestjs/core': '^10.0.0' } },
      'nest-cli.json': {},
      'apps/web/package.json': { dependencies: { react: '^19.0.0', 'react-dom': '^19.0.0' } },
    },
    expect: ['.cursor/rules/nestjs-graphql.mdc', '.cursor/rules/react-app.mdc', '.cursor/commands/ko-svc-lib.md', '.cursor/agents/frontend-developer.md', '.cursor/agents/backend-developer.md'],
    reject: ['.cursor/rules/fe-nx.mdc', '.cursor/commands/ko-ds-component.md'],
  },
  {
    name: 'fe-nx,nestjs-graphql', expected: ['nestjs-graphql', 'fe-nx'],
    files: { 'package.json': { dependencies: { '@nestjs/core': '^10.0.0' } }, 'nest-cli.json': {}, 'nx.json': {} },
    expect: ['.cursor/rules/fe-nx.mdc', '.cursor/rules/nestjs-graphql.mdc', '.cursor/commands/ko-lib-package.md', '.cursor/commands/ko-svc-lib.md'],
    reject: ['.cursor/commands/ko-ds-component.md'],
  },
  {
    name: 'choose-common', choice: 5, expected: ['common'],
    files: { 'pyproject.toml': '[project]\nname = "common-fixture"\n' },
    expect: ['AGENTS.md', '.cursor/rules/common.mdc', '.cursor/commands/ko-feature.md', '.cursor/commands/ko-spike.md', '.cursor/commands/ko-implement.md'],
    reject: ['.cursor/rules/fe-nx.mdc', '.cursor/rules/nestjs-graphql.mdc', '.cursor/commands/ko-lib-package.md', '.cursor/commands/ko-svc-lib.md', '.cursor/commands/ko-ds-component.md'],
  },
  {
    name: 'choose-future-nestjs', choice: 1, expected: ['nestjs-graphql'],
    files: { 'README.md': '# Empty repository\n' },
    expect: ['AGENTS.md', '.cursor/rules/nestjs-graphql.mdc', '.cursor/commands/ko-svc-lib.md', '.cursor/commands/ko-feature.md'],
    reject: ['.cursor/rules/common.mdc', '.cursor/rules/fe-nx.mdc', '.cursor/commands/ko-ds-component.md'],
  },
];

const MANUAL = ['ko-new-command', 'ko-knowledge-gen', 'ko-release-verify', 'ko-session-metrics'];
const ALWAYS = [
  '.cursor/commands/ko-bugfix.md', '.cursor/commands/ko-test.md', '.cursor/commands/ko-verify.md',
  '.cursor/commands/ko-review.md', '.cursor/commands/ko-pr-creation.md', '.cursor/commands/ko-solution-design.md',
  '.cursor/agents/repo-explorer.md', '.cursor/skills/workflow-refs/SKILL.md',
  '.cursor/skills/workflow-refs/references/verify-baseline.md',
  '.cursor/skills/workflow-refs/references/solution-design-workflow.md',
  '.cursor/skills/workflow-refs/references/solution-design-output.md',
  '.cursor/skills/workflow-refs/references/solution-design-followups.md',
  '.cursor/skills/workflow-refs/references/aws-architecture-diagram.md',
  '.cursor/skills/session-metrics/scripts/report.mjs',
];

let failures = 0;
for (const fixture of FIXTURES) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), `ko-smoke-${fixture.name.replace(/[^a-z0-9]+/gi, '-')}-`));
  const failuresBefore = failures;
  try {
    for (const [rel, content] of Object.entries(fixture.files)) {
      const abs = path.join(dir, rel);
      await fs.ensureDir(path.dirname(abs));
      if (typeof content === 'string') await fs.writeFile(abs, content);
      else await fs.writeJson(abs, content);
    }
    const input = fixture.choice === undefined ? '\n' : `${'\x1b[B'.repeat(fixture.choice)} \n`;
    const output = execFileSync('node', [cli, 'init'], {
      cwd: dir, input, encoding: 'utf-8', timeout: 15000, stdio: ['pipe', 'pipe', 'pipe'],
    });
    const expectedPrompt = fixture.choice === undefined ? 'Use ' : 'Select project archetypes';
    if (!output.includes(expectedPrompt) || output.includes('Cancelled')) {
      failures++;
      console.error(`  ✗ ${fixture.name}: missing expected prompt (${expectedPrompt}) or cancelled`);
    }
    const commonExcluded = fixture.expected.includes('common') ? [] : ['!.cursor/rules/common.mdc'];
    for (const rel of [...fixture.expect, ...ALWAYS, ...fixture.reject.map(r => `!${r}`), ...commonExcluded, ...MANUAL.map(m => `!.cursor/commands/${m}.md`)]) {
      const negated = rel.startsWith('!');
      const target = negated ? rel.slice(1) : rel;
      const exists = await fs.pathExists(path.join(dir, target));
      if (negated ? exists : !exists) {
        failures++;
        console.error(`  ✗ ${fixture.name}: ${negated ? 'unexpected' : 'missing'} ${target}`);
      }
    }
    const hooks = await fs.readJson(path.join(dir, '.cursor/hooks.json'));
    const ledgerWired = hooks.hooks?.beforeSubmitPrompt?.some(entry => entry.command === 'node .cursor/hooks/session-ledger.cjs');
    if (!ledgerWired) {
      failures++;
      console.error(`  ✗ ${fixture.name}: session ledger hook is not wired`);
    }
    const manifest = await fs.readJson(path.join(dir, '.cursor/.ko-dev-kit-manifest.json'));
    if (JSON.stringify(manifest.archetypes) !== JSON.stringify(fixture.expected)) {
      failures++;
      console.error(`  ✗ ${fixture.name}: unexpected manifest ${JSON.stringify(manifest.archetypes)}`);
    }
    const bugfix = await fs.readFile(path.join(dir, '.cursor/commands/ko-bugfix.md'), 'utf-8');
    const expectedContext = fixture.expected.includes('common') ? 'Detect Repository Context' : 'Detect Archetype & Load Context';
    if (!bugfix.includes(expectedContext)) {
      failures++;
      console.error(`  ✗ ${fixture.name}: wrong workflow template (${expectedContext} missing)`);
    }
    if (fixture.expected.includes('common')) {
      const mcp = await fs.readJson(path.join(dir, '.cursor/mcp.json'));
      if (Object.keys(mcp.mcpServers ?? {}).length !== 0) {
        failures++;
        console.error(`  ✗ ${fixture.name}: stack-specific MCP servers were installed`);
      }
    }
    if (failures === failuresBefore) console.log(`  ✓ ${fixture.name}`);
    else console.error(`  ✗ ${fixture.name}: ${failures - failuresBefore} assertion(s) failed`);
  } finally {
    await fs.remove(dir);
  }
}

if (failures > 0) {
  console.error(`\nsmoke-init: ${failures} assertion(s) failed`);
  process.exit(1);
}
console.log('\nsmoke-init: all fixtures passed');
