import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs-extra';
import path from 'path';
import os from 'os';
import prompts from 'prompts';
import { runInit } from '../src/init.js';
import { MANIFEST_REL_PATH } from '../src/scaffold.js';

vi.mock('prompts', () => ({ default: vi.fn() }));

const COMMON_COMMANDS = [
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
  'ko-explain',
  'ko-solution-design',
];

const commandExists = (dir, command) => fs.pathExists(path.join(dir, '.cursor/commands', `${command}.md`));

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

  it('auto-detects an existing archetype without adding common resources', async () => {
    await fs.outputJson(path.join(tmpDir, 'package.json'), {
      dependencies: { '@nestjs/core': '^11.0.0', '@nestjs/graphql': '^13.0.0' },
    });

    await runInit(tmpDir);

    expect(prompts).not.toHaveBeenCalled();
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/nestjs-graphql.mdc'))).toBe(true);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/common.mdc'))).toBe(false);
    for (const command of COMMON_COMMANDS) {
      expect(await commandExists(tmpDir, command), command).toBe(true);
    }
    const manifest = await fs.readJson(path.join(tmpDir, MANIFEST_REL_PATH));
    expect(manifest.archetypes).toEqual(['nestjs-graphql']);
  });

  it('preserves the main design-system command set', async () => {
    await fs.outputJson(path.join(tmpDir, 'package.json'), {
      dependencies: { '@mui/material': '^6.0.0' },
      devDependencies: { '@storybook/react': '^10.0.0' },
    });
    await fs.ensureDir(path.join(tmpDir, '.storybook'));

    await runInit(tmpDir);

    expect(prompts).not.toHaveBeenCalled();
    expect(await commandExists(tmpDir, 'ko-ds-component')).toBe(true);
    for (const command of ['ko-feature', 'ko-spike', 'ko-implement']) {
      expect(await commandExists(tmpDir, command), `${command} must remain excluded from design-system`).toBe(false);
    }
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/common.mdc'))).toBe(false);
    const manifest = await fs.readJson(path.join(tmpDir, MANIFEST_REL_PATH));
    expect(manifest.archetypes).toEqual(['design-system']);
  });

  it('uses the common template only for an unrecognized repository', async () => {
    await fs.outputFile(path.join(tmpDir, 'pyproject.toml'), '[project]\nname = "example"\n');
    await fs.outputFile(path.join(tmpDir, 'README.md'), '# Example\n');

    await runInit(tmpDir);

    expect(prompts).not.toHaveBeenCalled();
    for (const command of COMMON_COMMANDS) {
      expect(await commandExists(tmpDir, command), command).toBe(true);
    }
    expect(await fs.readFile(path.join(tmpDir, 'AGENTS.md'), 'utf-8')).toContain('Common project');
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/common.mdc'))).toBe(true);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/nestjs-graphql.mdc'))).toBe(false);
    expect(await commandExists(tmpDir, 'ko-svc-lib')).toBe(false);
    expect(await commandExists(tmpDir, 'ko-ds-component')).toBe(false);
    expect((await fs.readJson(path.join(tmpDir, '.cursor/mcp.json'))).mcpServers).toEqual({});
    const manifest = await fs.readJson(path.join(tmpDir, MANIFEST_REL_PATH));
    expect(manifest.archetypes).toEqual(['common']);
  });

  it('accepts common as an explicit non-interactive override', async () => {
    await runInit(tmpDir, { archetype: 'common' });

    expect(prompts).not.toHaveBeenCalled();
    expect(await fs.readFile(path.join(tmpDir, 'AGENTS.md'), 'utf-8')).toContain('Common project');
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/common.mdc'))).toBe(true);
    const manifest = await fs.readJson(path.join(tmpDir, MANIFEST_REL_PATH));
    expect(manifest.archetypes).toEqual(['common']);
  });

  it('auto-installs the existing multi-archetype union without common', async () => {
    await fs.outputJson(path.join(tmpDir, 'package.json'), {
      dependencies: { '@nestjs/core': '^11.0.0' },
    });
    await fs.outputJson(path.join(tmpDir, 'nest-cli.json'), {});
    await fs.outputJson(path.join(tmpDir, 'nx.json'), {});

    await runInit(tmpDir);

    expect(prompts).not.toHaveBeenCalled();
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/nestjs-graphql.mdc'))).toBe(true);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/fe-nx.mdc'))).toBe(true);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/common.mdc'))).toBe(false);
    expect(await commandExists(tmpDir, 'ko-svc-lib')).toBe(true);
    expect(await commandExists(tmpDir, 'ko-lib-package')).toBe(true);
    const manifest = await fs.readJson(path.join(tmpDir, MANIFEST_REL_PATH));
    expect(manifest.archetypes).toEqual(['nestjs-graphql', 'fe-nx']);
  });
});
