import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs-extra';
import path from 'path';
import os from 'os';
import prompts from 'prompts';
import { runInit } from '../src/init.js';
import { MANIFEST_REL_PATH } from '../src/scaffold.js';

vi.mock('prompts', () => ({ default: vi.fn() }));

const COMMON_COMMANDS = [
  'ko-onboard', 'ko-feature', 'ko-spike', 'ko-implement', 'ko-bugfix', 'ko-test',
  'ko-verify', 'ko-review', 'ko-fix-review', 'ko-pr-creation', 'ko-explain', 'ko-solution-design',
];
const ALL_CHOICES = ['fe-nx', 'nestjs-graphql', 'design-system', 'nextjs-app', 'react-app', 'common'];
const commandExists = (dir, command) => fs.pathExists(path.join(dir, '.cursor/commands', `${command}.md`));
const confirmDetected = () => prompts.mockResolvedValueOnce({ confirmed: true });

describe('runInit archetype selection', () => {
  let tmpDir;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'devkit-init-'));
    vi.spyOn(console, 'log').mockImplementation(() => {});
    prompts.mockReset();
    prompts.mockRejectedValue(new Error('unexpected prompt'));
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await fs.remove(tmpDir);
  });

  it('keeps the main confirmation flow for a detected archetype', async () => {
    await fs.outputJson(path.join(tmpDir, 'package.json'), {
      dependencies: { '@nestjs/core': '^11.0.0', '@nestjs/graphql': '^13.0.0' },
    });
    confirmDetected();

    await runInit(tmpDir);

    expect(prompts).toHaveBeenCalledTimes(1);
    expect(prompts.mock.calls[0][0]).toMatchObject({ type: 'confirm', name: 'confirmed', initial: true });
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/nestjs-graphql.mdc'))).toBe(true);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/common.mdc'))).toBe(false);
    for (const command of COMMON_COMMANDS) expect(await commandExists(tmpDir, command), command).toBe(true);
    expect((await fs.readJson(path.join(tmpDir, MANIFEST_REL_PATH))).archetypes).toEqual(['nestjs-graphql']);
  });

  it('preserves the main design-system command set after confirmation', async () => {
    await fs.outputJson(path.join(tmpDir, 'package.json'), {
      dependencies: { '@mui/material': '^6.0.0' },
      devDependencies: { '@storybook/react': '^10.0.0' },
    });
    await fs.ensureDir(path.join(tmpDir, '.storybook'));
    confirmDetected();

    await runInit(tmpDir);

    expect(prompts).toHaveBeenCalledTimes(1);
    expect(await commandExists(tmpDir, 'ko-ds-component')).toBe(true);
    for (const command of ['ko-feature', 'ko-spike', 'ko-implement']) {
      expect(await commandExists(tmpDir, command), `${command} must remain excluded`).toBe(false);
    }
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/common.mdc'))).toBe(false);
    expect((await fs.readJson(path.join(tmpDir, MANIFEST_REL_PATH))).archetypes).toEqual(['design-system']);
  });

  it('offers common alongside every existing archetype when detection finds nothing', async () => {
    await fs.outputFile(path.join(tmpDir, 'pyproject.toml'), '[project]\nname = "example"\n');
    prompts.mockResolvedValueOnce({ selected: ['common'] });

    await runInit(tmpDir);

    expect(prompts).toHaveBeenCalledTimes(1);
    const prompt = prompts.mock.calls[0][0];
    expect(prompt).toMatchObject({ type: 'multiselect', name: 'selected' });
    expect(prompt.choices.map(choice => choice.value)).toEqual(ALL_CHOICES);
    for (const command of COMMON_COMMANDS) expect(await commandExists(tmpDir, command), command).toBe(true);
    expect(await fs.readFile(path.join(tmpDir, 'AGENTS.md'), 'utf-8')).toContain('Common project');
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/common.mdc'))).toBe(true);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/nestjs-graphql.mdc'))).toBe(false);
    expect(await commandExists(tmpDir, 'ko-svc-lib')).toBe(false);
    expect((await fs.readJson(path.join(tmpDir, '.cursor/mcp.json'))).mcpServers).toEqual({});
    expect((await fs.readJson(path.join(tmpDir, MANIFEST_REL_PATH))).archetypes).toEqual(['common']);
  });

  it('lets the user choose a future stack in an unrecognized empty repository', async () => {
    await fs.outputFile(path.join(tmpDir, 'README.md'), '# Empty repository\n');
    prompts.mockResolvedValueOnce({ selected: ['nestjs-graphql'] });

    await runInit(tmpDir);

    expect(prompts).toHaveBeenCalledTimes(1);
    expect(prompts.mock.calls[0][0].type).toBe('multiselect');
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/nestjs-graphql.mdc'))).toBe(true);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/common.mdc'))).toBe(false);
    expect(await commandExists(tmpDir, 'ko-svc-lib')).toBe(true);
    expect(await fs.readFile(path.join(tmpDir, 'AGENTS.md'), 'utf-8')).toContain('NestJS');
    expect((await fs.readJson(path.join(tmpDir, MANIFEST_REL_PATH))).archetypes).toEqual(['nestjs-graphql']);
  });

  it('keeps main cancellation behavior when the user selects nothing', async () => {
    prompts.mockResolvedValueOnce({ selected: [] });

    await runInit(tmpDir);

    expect(prompts).toHaveBeenCalledTimes(1);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor'))).toBe(false);
    expect(await fs.pathExists(path.join(tmpDir, 'AGENTS.md'))).toBe(false);
  });

  it('allows a rejected detection to be replaced by the common choice', async () => {
    await fs.outputJson(path.join(tmpDir, 'package.json'), {
      dependencies: { '@nestjs/core': '^11.0.0' },
    });
    await fs.outputJson(path.join(tmpDir, 'nest-cli.json'), {});
    prompts.mockResolvedValueOnce({ confirmed: false });
    prompts.mockResolvedValueOnce({ selected: ['common'] });

    await runInit(tmpDir);

    expect(prompts).toHaveBeenCalledTimes(2);
    expect((await fs.readJson(path.join(tmpDir, MANIFEST_REL_PATH))).archetypes).toEqual(['common']);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/common.mdc'))).toBe(true);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/nestjs-graphql.mdc'))).toBe(false);
  });

  it('accepts common as an explicit non-interactive override', async () => {
    await runInit(tmpDir, { archetype: 'common' });

    expect(prompts).not.toHaveBeenCalled();
    expect(await fs.readFile(path.join(tmpDir, 'AGENTS.md'), 'utf-8')).toContain('Common project');
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/common.mdc'))).toBe(true);
    expect((await fs.readJson(path.join(tmpDir, MANIFEST_REL_PATH))).archetypes).toEqual(['common']);
  });

  it('keeps the main confirmation flow for a multi-archetype union', async () => {
    await fs.outputJson(path.join(tmpDir, 'package.json'), {
      dependencies: { '@nestjs/core': '^11.0.0' },
    });
    await fs.outputJson(path.join(tmpDir, 'nest-cli.json'), {});
    await fs.outputJson(path.join(tmpDir, 'nx.json'), {});
    confirmDetected();

    await runInit(tmpDir);

    expect(prompts).toHaveBeenCalledTimes(1);
    expect(prompts.mock.calls[0][0].type).toBe('confirm');
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/nestjs-graphql.mdc'))).toBe(true);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/fe-nx.mdc'))).toBe(true);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/common.mdc'))).toBe(false);
    expect(await commandExists(tmpDir, 'ko-svc-lib')).toBe(true);
    expect(await commandExists(tmpDir, 'ko-lib-package')).toBe(true);
    expect((await fs.readJson(path.join(tmpDir, MANIFEST_REL_PATH))).archetypes).toEqual(['nestjs-graphql', 'fe-nx']);
  });
});
