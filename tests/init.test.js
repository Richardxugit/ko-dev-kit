import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs-extra';
import path from 'path';
import os from 'os';
import prompts from 'prompts';
import { runInit } from '../src/init.js';
import { MANIFEST_REL_PATH } from '../src/scaffold.js';

vi.mock('prompts', () => ({ default: vi.fn() }));

const CORE_COMMANDS = [
  'ko-onboard',
  'ko-feature',
  'ko-spike',
  'ko-implement',
  'ko-bugfix',
  'ko-test',
  'ko-verify',
  'ko-review',
  'ko-fix-review',
  'ko-pr-creation',
];

describe('runInit automatic repository setup', () => {
  let tmpDir;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'devkit-init-'));
    vi.spyOn(console, 'log').mockImplementation(() => {});
    prompts.mockReset();
    prompts.mockRejectedValue(new Error('runInit must not prompt during automatic setup'));
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await fs.remove(tmpDir);
  });

  it('auto-detects one archetype and installs the complete AI-DLC core without prompting', async () => {
    await fs.outputJson(path.join(tmpDir, 'package.json'), {
      dependencies: { '@nestjs/core': '^11.0.0', '@nestjs/graphql': '^13.0.0' },
    });

    await runInit(tmpDir);

    expect(prompts).not.toHaveBeenCalled();
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/nestjs-graphql.mdc'))).toBe(true);
    for (const command of CORE_COMMANDS) {
      expect(await fs.pathExists(path.join(tmpDir, '.cursor/commands', `${command}.md`)), command).toBe(true);
    }
    const manifest = await fs.readJson(path.join(tmpDir, MANIFEST_REL_PATH));
    expect(manifest.archetypes).toEqual(['nestjs-graphql']);
  });

  it('installs the universal core for an unrecognized repository without prompting or cancelling', async () => {
    await fs.outputFile(path.join(tmpDir, 'pyproject.toml'), '[project]\nname = "example"\n');
    await fs.outputFile(path.join(tmpDir, 'README.md'), '# Example\n');

    await runInit(tmpDir);

    expect(prompts).not.toHaveBeenCalled();
    for (const command of CORE_COMMANDS) {
      expect(await fs.pathExists(path.join(tmpDir, '.cursor/commands', `${command}.md`)), command).toBe(true);
    }
    expect(await fs.pathExists(path.join(tmpDir, 'AGENTS.md'))).toBe(true);
    expect(await fs.readFile(path.join(tmpDir, 'AGENTS.md'), 'utf-8')).toContain('Universal project');
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/nestjs-graphql.mdc'))).toBe(false);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/commands/ko-svc-lib.md'))).toBe(false);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/commands/ko-ds-component.md'))).toBe(false);
    expect((await fs.readJson(path.join(tmpDir, '.cursor/mcp.json'))).mcpServers).toEqual({});
    const manifest = await fs.readJson(path.join(tmpDir, MANIFEST_REL_PATH));
    expect(manifest.archetypes).toEqual([]);
  });

  it('auto-installs the union for a multi-archetype repository without prompting', async () => {
    await fs.outputJson(path.join(tmpDir, 'package.json'), {
      dependencies: { '@nestjs/core': '^11.0.0' },
    });
    await fs.outputJson(path.join(tmpDir, 'nest-cli.json'), {});
    await fs.outputJson(path.join(tmpDir, 'nx.json'), {});

    await runInit(tmpDir);

    expect(prompts).not.toHaveBeenCalled();
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/nestjs-graphql.mdc'))).toBe(true);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/fe-nx.mdc'))).toBe(true);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/commands/ko-svc-lib.md'))).toBe(true);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/commands/ko-lib-package.md'))).toBe(true);
    const manifest = await fs.readJson(path.join(tmpDir, MANIFEST_REL_PATH));
    expect(manifest.archetypes).toEqual(['nestjs-graphql', 'fe-nx']);
  });
});
