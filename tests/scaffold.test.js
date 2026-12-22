import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs-extra';
import path from 'path';
import os from 'os';
import { scaffoldProject, pruneProject } from '../src/scaffold.js';
import { writeManifest } from '../src/scaffold-core/index.js';

const templateDir = path.resolve('templates');
const MANIFEST = path.join('.cursor', '.ko-dev-kit-manifest.json');

describe('scaffoldProject', () => {
  let tmpDir;
  beforeEach(async () => { tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'devkit-scaffold-')); });
  afterEach(async () => { await fs.remove(tmpDir); });

  it('installs the union of resources for multiple archetypes', async () => {
    await scaffoldProject(tmpDir, ['nestjs-graphql', 'fe-nx'], templateDir);
    // rules from both archetypes + the shared baseline
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/nestjs-graphql.mdc'))).toBe(true);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/fe-nx.mdc'))).toBe(true);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/coding-standards.mdc'))).toBe(true);
    // archetype-gated commands from both sides
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/commands/ko-svc-lib.md'))).toBe(true);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/commands/ko-lib-package.md'))).toBe(true);
    // design-system resources stay out
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/commands/ko-ds-component.md'))).toBe(false);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/design-system.mdc'))).toBe(false);
    // skills from both archetypes
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/skills/nestjs-patterns/SKILL.md'))).toBe(true);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/skills/nx-monorepo/SKILL.md'))).toBe(true);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/skills/storybook/SKILL.md'))).toBe(false);
  });

  it('re-scaffold overwrites rules in place (no .kit-update)', async () => {
    await scaffoldProject(tmpDir, ['fe-nx'], templateDir);
    const RULES = ['.cursor/rules/coding-standards.mdc', '.cursor/rules/fe-nx.mdc', '.cursor/hooks/destructive-rules.json'];
    const manifest = await writeManifest(tmpDir, MANIFEST, { kitVersion: '0.0.0', archetypes: ['fe-nx'], files: RULES });
    const result = await scaffoldProject(tmpDir, ['fe-nx'], templateDir, { manifest });
    expect(result.updated).toContain('.cursor/rules/coding-standards.mdc');
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/coding-standards.mdc.kit-update'))).toBe(false);
  });

  it('overwrites a user-modified rule on re-scaffold', async () => {
    await scaffoldProject(tmpDir, ['fe-nx'], templateDir);
    const manifest = await writeManifest(tmpDir, MANIFEST, { kitVersion: '0.0.0', archetypes: ['fe-nx'], files: ['.cursor/rules/coding-standards.mdc'] });
    const rulePath = path.join(tmpDir, '.cursor/rules/coding-standards.mdc');
    await fs.appendFile(rulePath, '\n- our house rule\n');
    const result = await scaffoldProject(tmpDir, ['fe-nx'], templateDir, { manifest });
    expect(result.updated).toContain('.cursor/rules/coding-standards.mdc');
    expect(await fs.readFile(rulePath, 'utf-8')).not.toContain('our house rule');
    expect(await fs.pathExists(`${rulePath}.kit-update`)).toBe(false);
  });

  it('overwrites a pre-existing rule with no manifest entry', async () => {
    const rulePath = path.join(tmpDir, '.cursor/rules/coding-standards.mdc');
    await fs.outputFile(rulePath, 'hand-written rule\n');
    const result = await scaffoldProject(tmpDir, ['fe-nx'], templateDir, { manifest: null });
    expect(result.updated).toContain('.cursor/rules/coding-standards.mdc');
    expect(await fs.readFile(rulePath, 'utf-8')).not.toBe('hand-written rule\n');
  });

  it('prunes only resources matching none of the active archetypes', async () => {
    // simulate a repo that went from single archetype to multi
    await scaffoldProject(tmpDir, ['design-system'], templateDir);
    const result = await pruneProject(tmpDir, ['nestjs-graphql', 'fe-nx'], templateDir);
    expect(result.removed).toContain('.cursor/rules/design-system.mdc');
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/coding-standards.mdc'))).toBe(true);
  });

  it('installs hook scripts AND the hook policy data file', async () => {
    await scaffoldProject(tmpDir, ['fe-nx'], templateDir);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/hooks/safety-guard.cjs'))).toBe(true);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/hooks/grep-negative.cjs'))).toBe(true);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/hooks/destructive-rules.json'))).toBe(true);
  });

  it('hook policy JSON is kit-managed: overwritten on re-scaffold', async () => {
    await scaffoldProject(tmpDir, ['fe-nx'], templateDir);
    const POLICY = '.cursor/hooks/destructive-rules.json';
    const manifest = await writeManifest(tmpDir, MANIFEST, { kitVersion: '0.0.0', archetypes: ['fe-nx'], files: [POLICY] });
    const policyPath = path.join(tmpDir, POLICY);
    const policy = await fs.readJson(policyPath);
    policy.safeDeleteTargets.push('our-build-out');
    await fs.writeJson(policyPath, policy, { spaces: 2 });
    const result = await scaffoldProject(tmpDir, ['fe-nx'], templateDir, { manifest });
    expect(result.updated).toContain(POLICY);
    expect((await fs.readJson(policyPath)).safeDeleteTargets).not.toContain('our-build-out');
    expect(await fs.pathExists(`${policyPath}.kit-update`)).toBe(false);
  });

  it('never touches user content in .cursor/specs', async () => {
    const specPath = path.join(tmpDir, '.cursor', 'specs', 'my-design.md');
    await fs.outputFile(specPath, 'my design doc\n');
    const result = await scaffoldProject(tmpDir, ['fe-nx'], templateDir, { manifest: null });
    expect(await fs.readFile(specPath, 'utf-8')).toBe('my design doc\n');
    expect(await fs.readdir(path.dirname(specPath))).toEqual(['my-design.md']);
    expect([...result.created, ...result.updated]).not.toEqual(
      expect.arrayContaining([expect.stringContaining('specs')]),
    );
  });

  it('hook scripts (.cjs) stay kit-managed: overwritten on re-scaffold', async () => {
    await scaffoldProject(tmpDir, ['fe-nx'], templateDir);
    const GUARD = '.cursor/hooks/safety-guard.cjs';
    const manifest = await writeManifest(tmpDir, MANIFEST, { kitVersion: '0.0.0', archetypes: ['fe-nx'], files: [GUARD] });
    const guardPath = path.join(tmpDir, GUARD);
    await fs.appendFile(guardPath, '// local tweak\n');
    const result = await scaffoldProject(tmpDir, ['fe-nx'], templateDir, { manifest });
    expect(result.updated).toContain(GUARD);
    expect(await fs.readFile(guardPath, 'utf-8')).not.toContain('local tweak');
  });

  it('multi-archetype repos get the UNION of recommended mcp servers', async () => {
    await scaffoldProject(tmpDir, ['nestjs-graphql', 'react-app'], templateDir);
    const mcp = await fs.readJson(path.join(tmpDir, '.cursor', 'mcp.json'));
    // react-app contributes figma, nestjs-graphql contributes atlassian
    expect(Object.keys(mcp.mcpServers).sort()).toEqual(['atlassian', 'figma']);
    expect(mcp.mcpServers.atlassian.url).toBe('https://mcp.atlassian.com/v2/mcp');
  });

  it('mcp.json is user-protected (never overwritten)', async () => {
    await scaffoldProject(tmpDir, ['nestjs-graphql'], templateDir);
    const first = await fs.readJson(path.join(tmpDir, '.cursor', 'mcp.json'));
    expect(Object.keys(first.mcpServers)).toEqual(['atlassian']);
    first.mcpServers['my-own'] = { url: 'http://localhost:1234' };
    first.mcpServers.atlassian.url = 'https://mcp.atlassian.com/v1/sse';
    await fs.writeJson(path.join(tmpDir, '.cursor', 'mcp.json'), first);
    const result = await scaffoldProject(tmpDir, ['react-app'], templateDir);
    const after = await fs.readJson(path.join(tmpDir, '.cursor', 'mcp.json'));
    expect(after.mcpServers['my-own']).toBeDefined();
    expect(after.mcpServers.atlassian.url).toBe('https://mcp.atlassian.com/v1/sse');
    expect(result.skipped).toContain('.cursor/mcp.json');
  });

  it('hooks.json: existing install gains NEW kit wiring, user entries untouched', async () => {
    // a repo that scaffolded before grep-negative/context-usage existed
    await scaffoldProject(tmpDir, ['fe-nx'], templateDir);
    const cfgPath = path.join(tmpDir, '.cursor', 'hooks.json');
    const cfg = await fs.readJson(cfgPath);
    cfg.hooks.postToolUse = cfg.hooks.postToolUse.filter(
      (h) => !h.command.includes('grep-negative') && !h.command.includes('context-usage'),
    );
    cfg.hooks.beforeShellExecution.push({ command: 'node .cursor/hooks/my-own-guard.cjs' });
    await fs.writeJson(cfgPath, cfg, { spaces: 2 });

    const result = await scaffoldProject(tmpDir, ['fe-nx'], templateDir);
    const after = await fs.readJson(cfgPath);
    const post = after.hooks.postToolUse.map((h) => h.command);
    expect(post.some((c) => c.includes('grep-negative'))).toBe(true);
    expect(post.some((c) => c.includes('context-usage'))).toBe(true);
    expect(after.hooks.beforeShellExecution.some((h) => h.command.includes('my-own-guard'))).toBe(true);
    expect(result.updated).toContain('.cursor/hooks.json');
  });

  it('hooks.json: a changed kit matcher/timeout syncs on re-scaffold', async () => {
    await scaffoldProject(tmpDir, ['fe-nx'], templateDir);
    const cfgPath = path.join(tmpDir, '.cursor', 'hooks.json');
    const cfg = await fs.readJson(cfgPath);
    const entry = cfg.hooks.postToolUse.find((h) => h.command.includes('grep-negative'));
    entry.timeout = 99; // simulate drift from the template
    await fs.writeJson(cfgPath, cfg, { spaces: 2 });

    await scaffoldProject(tmpDir, ['fe-nx'], templateDir);
    const after = await fs.readJson(cfgPath);
    const synced = after.hooks.postToolUse.find((h) => h.command.includes('grep-negative'));
    const template = await fs.readJson(path.join(templateDir, 'settings', 'hooks.json'));
    const wanted = template.hooks.postToolUse.find((h) => h.command.includes('grep-negative'));
    expect(synced.timeout).toBe(wanted.timeout);
  });

  it('hooks.json: malformed existing file is left untouched (fail safe)', async () => {
    await fs.outputFile(path.join(tmpDir, '.cursor', 'hooks.json'), 'not json {');
    const result = await scaffoldProject(tmpDir, ['fe-nx'], templateDir);
    expect(await fs.readFile(path.join(tmpDir, '.cursor', 'hooks.json'), 'utf-8')).toBe('not json {');
    expect(result.skipped).toContain('.cursor/hooks.json');
  });

  it('hooks.json: byte-identical existing file reports no update', async () => {
    await scaffoldProject(tmpDir, ['fe-nx'], templateDir);
    const result = await scaffoldProject(tmpDir, ['fe-nx'], templateDir);
    expect(result.updated).not.toContain('.cursor/hooks.json');
  });

  it('multi-archetype repos get a minimal AGENTS.md skeleton, not an archetype template', async () => {
    await scaffoldProject(tmpDir, ['nestjs-graphql', 'react-app'], templateDir);
    const agents = await fs.readFile(path.join(tmpDir, 'AGENTS.md'), 'utf-8');
    expect(agents).toContain('multi-archetype repo');
    expect(agents).toContain('nestjs-graphql + react-app');
    expect(agents).toContain('.cursor/rules/react-app.mdc');
    expect(agents).toContain('/ko-onboard');
    // must NOT contain archetype-template content
    expect(agents).not.toContain('Project Type: NestJS');
  });

  it('single-archetype repos still get the archetype AGENTS.md template', async () => {
    await scaffoldProject(tmpDir, ['react-app'], templateDir);
    const agents = await fs.readFile(path.join(tmpDir, 'AGENTS.md'), 'utf-8');
    expect(agents).toContain('Project Type: Standalone React App');
  });

  it('never overwrites an existing AGENTS.md', async () => {
    await fs.writeFile(path.join(tmpDir, 'AGENTS.md'), 'hand-written\n');
    const result = await scaffoldProject(tmpDir, ['nestjs-graphql', 'react-app'], templateDir);
    expect(await fs.readFile(path.join(tmpDir, 'AGENTS.md'), 'utf-8')).toBe('hand-written\n');
    expect(result.skipped).toContain('AGENTS.md');
  });

  it('does not auto-install manual-tier commands, but they install on demand', async () => {
    const { installResource, MANUAL_INSTALL_COMMANDS } = await import('../src/scaffold.js');
    const result = await scaffoldProject(tmpDir, ['fe-nx'], templateDir);
    for (const cmd of MANUAL_INSTALL_COMMANDS) {
      expect(await fs.pathExists(path.join(tmpDir, '.cursor/commands', `${cmd}.md`)), `${cmd} should not auto-install`).toBe(false);
      expect(result.owned.some(f => f.includes(cmd)), `${cmd} should not be owned by the manifest`).toBe(false);
    }
    const install = await installResource(tmpDir, 'command', 'ko-release-verify', templateDir);
    expect(install.created).toContain('.cursor/commands/ko-release-verify.md');
  });

  it('installs the complete AI-DLC workflow for the common target', async () => {
    await scaffoldProject(tmpDir, ['common'], templateDir);
    for (const command of ['ko-feature', 'ko-spike', 'ko-implement', 'ko-bugfix', 'ko-test', 'ko-verify', 'ko-review', 'ko-pr-creation']) {
      expect(await fs.pathExists(path.join(tmpDir, '.cursor/commands', `${command}.md`)), command).toBe(true);
    }
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/common.mdc'))).toBe(true);
    expect(await fs.readFile(path.join(tmpDir, 'AGENTS.md'), 'utf-8')).toContain('Common project');
    expect(await fs.readFile(path.join(tmpDir, '.cursor/commands/ko-bugfix.md'), 'utf-8')).toContain('Detect Repository Context');
    expect(await fs.readFile(path.join(tmpDir, '.cursor/commands/ko-feature.md'), 'utf-8')).toContain('Detect Repository Context');
    expect(await fs.readFile(path.join(tmpDir, '.cursor/skills/workflow-refs/references/verify-archetype-tests.md'), 'utf-8')).toContain('## Common / other repositories');
    // Overlay misses fall back to the unchanged shared template.
    expect(await fs.readFile(path.join(tmpDir, '.cursor/commands/ko-review.md'), 'utf-8'))
      .toBe(await fs.readFile(path.join(templateDir, 'commands/ko-review.md'), 'utf-8'));
  });

  it('keeps existing archetype workflow content on main while common uses its own templates', async () => {
    await scaffoldProject(tmpDir, ['nestjs-graphql'], templateDir);
    const bugfix = await fs.readFile(path.join(tmpDir, '.cursor/commands/ko-bugfix.md'), 'utf-8');
    const feature = await fs.readFile(path.join(tmpDir, '.cursor/commands/ko-feature.md'), 'utf-8');
    const verifyRef = await fs.readFile(path.join(tmpDir, '.cursor/skills/workflow-refs/references/verify-archetype-tests.md'), 'utf-8');
    expect(bugfix).toContain('## Step 1: Detect Archetype & Load Context');
    expect(bugfix).not.toContain('Detect Repository Context');
    expect(feature).toContain('## Step 1: Detect Archetype');
    expect(feature).not.toContain('Detect Repository Context');
    expect(verifyRef).not.toContain('## Common / other repositories');
  });

  it('uses the common overlay when reinstalling a command for a common project', async () => {
    const { installResource } = await import('../src/scaffold.js');
    const result = await scaffoldProject(tmpDir, ['common'], templateDir);
    await writeManifest(tmpDir, MANIFEST, { kitVersion: '0.1.0', archetypes: ['common'], files: result.owned });
    const commandPath = path.join(tmpDir, '.cursor/commands/ko-bugfix.md');
    await fs.remove(commandPath);

    await installResource(tmpDir, 'command', 'ko-bugfix', templateDir);
    expect(await fs.readFile(commandPath, 'utf-8')).toContain('Detect Repository Context');

    await installResource(tmpDir, 'skill', 'workflow-refs', templateDir);
    expect(await fs.readFile(path.join(tmpDir, '.cursor/skills/workflow-refs/references/verify-archetype-tests.md'), 'utf-8'))
      .toContain('## Common / other repositories');
  });

  it('keeps design-system on the existing main command set', async () => {
    await scaffoldProject(tmpDir, ['design-system'], templateDir);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/commands/ko-ds-component.md'))).toBe(true);
    for (const command of ['ko-feature', 'ko-spike', 'ko-implement']) {
      expect(await fs.pathExists(path.join(tmpDir, '.cursor/commands', `${command}.md`)), command).toBe(false);
    }
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/common.mdc'))).toBe(false);
  });

  it('does not infer the common target from an empty engine target', async () => {
    await scaffoldProject(tmpDir, [], templateDir);
    expect(await fs.pathExists(path.join(tmpDir, 'AGENTS.md'))).toBe(false);
    expect(await fs.pathExists(path.join(tmpDir, '.cursor/rules/common.mdc'))).toBe(false);
    for (const command of ['ko-feature', 'ko-spike', 'ko-implement']) {
      expect(await fs.pathExists(path.join(tmpDir, '.cursor/commands', `${command}.md`)), command).toBe(false);
    }
  });
});
