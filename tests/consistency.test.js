// ko-dev-kit/tests/consistency.test.js
import { describe, it, expect } from 'vitest';
import fs from 'fs-extra';
import path from 'path';
import { ARCHETYPES } from '../src/detect.js';
import { ARCHETYPE_LABELS } from '../src/init.js';
import { ARCHETYPE_RESOURCES, getCommandEntries, MANUAL_INSTALL_COMMANDS } from '../src/scaffold.js';
import { parseFrontmatter } from '../src/scaffold-core/index.js';

const templateDir = path.resolve('templates');

function archetypesFor(dir, name) {
  return ARCHETYPE_RESOURCES[dir]?.[name] ?? ARCHETYPES;
}

describe('context budget', () => {
  // Every char in an alwaysApply rule is paid on EVERY message of EVERY session.
  // Community guidance (Cursor rules best practices): total alwaysApply ≤ ~2,000 tokens (~5,000 chars).
  it('alwaysApply rules stay within the per-turn budget', () => {
    const rulesDir = path.join(templateDir, 'rules');
    let total = 0;
    const alwaysOn = [];
    for (const f of fs.readdirSync(rulesDir).filter(f => f.endsWith('.mdc'))) {
      const content = fs.readFileSync(path.join(rulesDir, f), 'utf-8');
      if (/^alwaysApply:\s*true/m.test(content)) {
        total += content.length;
        alwaysOn.push(f);
      }
    }
    expect(alwaysOn, 'only coding-standards should be alwaysApply').toEqual(['coding-standards.mdc']);
    expect(total, `alwaysApply total ${total} chars exceeds 5,000-char budget`).toBeLessThanOrEqual(5000);
  });

  it('auto-installed command bodies stay within the per-invocation budget', () => {
    // Commands are injected whole when invoked — keep cores lean, detail lives in workflow-refs.
    const commandsDir = path.join(templateDir, 'commands');
    for (const f of fs.readdirSync(commandsDir).filter(f => f.endsWith('.md'))) {
      const name = f.replace(/\.md$/, '');
      if (MANUAL_INSTALL_COMMANDS.includes(name)) continue; // manual-tier is opt-in, exempt
      const size = fs.readFileSync(path.join(commandsDir, f), 'utf-8').length;
      expect(size, `${name} core body ${size} chars exceeds 9,000-char budget — move detail into skills/workflow-refs/references/`).toBeLessThanOrEqual(9000);
    }
  });

  it('every workflow-refs reference cited by a command exists', () => {
    const refsDir = path.join(templateDir, 'skills', 'workflow-refs', 'references');
    const cited = new Set();
    for (const f of fs.readdirSync(path.join(templateDir, 'commands')).filter(f => f.endsWith('.md'))) {
      const content = fs.readFileSync(path.join(templateDir, 'commands', f), 'utf-8');
      for (const m of content.matchAll(/workflow-refs\/references\/([\w.-]+\.md)/g)) cited.add(m[1]);
    }
    expect(cited.size, 'no workflow-refs citations found — pattern broken?').toBeGreaterThan(0);
    for (const ref of cited) {
      expect(fs.pathExistsSync(path.join(refsDir, ref)), `command cites missing reference ${ref}`).toBe(true);
    }
    // no orphans: every reference file is cited by at least one command
    for (const f of fs.readdirSync(refsDir).filter(f => f.endsWith('.md'))) {
      expect(cited.has(f), `orphan reference ${f} — no command cites it`).toBe(true);
    }
  });
});

describe('incremental review contract', () => {
  const refsDir = path.join(templateDir, 'skills', 'workflow-refs', 'references');
  const reviewCmd = fs.readFileSync(path.join(templateDir, 'commands', 'ko-review.md'), 'utf-8');
  const incRef = () => fs.readFileSync(path.join(refsDir, 'review-incremental-mode.md'), 'utf-8');

  it('ko-review documents --full and incremental-by-default', () => {
    expect(reviewCmd, '--full flag missing from args').toMatch(/--full/);
    expect(reviewCmd, 'no incremental-by-default language').toMatch(/incremental by default/);
  });

  it('ko-review cites review-incremental-mode.md and the reference exists', () => {
    expect(reviewCmd).toMatch(/review-incremental-mode\.md/);
    expect(fs.pathExistsSync(path.join(refsDir, 'review-incremental-mode.md')), 'missing reference file').toBe(true);
  });

  it('the incremental reference defines the footer contract and degradation', () => {
    const ref = incRef();
    expect(ref).toMatch(/reviewed-sha: <sha>/);
    expect(ref).toMatch(/mode: full\|incremental\|team\|guide/);
    expect(ref, 'no silent full-pass fallback documented').toMatch(/fall back to a full pass/);
  });

  it('the --team reference documents the review-file footer', () => {
    const team = fs.readFileSync(path.join(refsDir, 'review-team-mode.md'), 'utf-8');
    expect(team, 'footer format missing from team reference').toMatch(/reviewed-sha: <HEAD sha>/);
  });
});

describe('archetype consistency', () => {
  it('ARCHETYPE_LABELS keys match ARCHETYPES', () => {
    expect(new Set(Object.keys(ARCHETYPE_LABELS))).toEqual(new Set(ARCHETYPES));
  });

  it('ARCHETYPE_RESOURCES references only valid archetypes', () => {
    for (const group of Object.values(ARCHETYPE_RESOURCES)) {
      for (const archetypeList of Object.values(group)) {
        for (const archetype of archetypeList) {
          expect(ARCHETYPES).toContain(archetype);
        }
      }
    }
  });

  it('every restricted resource has a matching template on disk', () => {
    const commandNames = new Set(getCommandEntries(templateDir).map(e => e.name));
    for (const [dir, group] of Object.entries(ARCHETYPE_RESOURCES)) {
      for (const name of Object.keys(group)) {
        if (dir === 'commands') {
          expect(commandNames.has(name), `missing template for commands/${name}`).toBe(true);
          continue;
        }
        const asFile = path.join(templateDir, dir, `${name}.md`);
        const asMdc = path.join(templateDir, dir, `${name}.mdc`);
        const asDir = path.join(templateDir, dir, name);
        expect(fs.pathExistsSync(asFile) || fs.pathExistsSync(asMdc) || fs.pathExistsSync(asDir), `missing template for ${dir}/${name}`).toBe(true);
      }
    }
  });

  it('command templates have unique names', () => {
    const names = getCommandEntries(templateDir).map(e => e.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('every archetype has a rule and an AGENTS.md template', () => {
    for (const archetype of ARCHETYPES) {
      expect(fs.pathExistsSync(path.join(templateDir, 'rules', `${archetype}.mdc`))).toBe(true);
      expect(fs.pathExistsSync(path.join(templateDir, 'project-context', `${archetype}.md`))).toBe(true);
    }
  });
});

describe('universal repository workflow', () => {
  it('does not archetype-gate the core AI-DLC commands', () => {
    for (const command of ['ko-feature', 'ko-spike', 'ko-implement', 'ko-bugfix', 'ko-test', 'ko-verify', 'ko-review', 'ko-pr-creation']) {
      expect(ARCHETYPE_RESOURCES.commands[command], `${command} must be available without a stack pack`).toBeUndefined();
    }
  });

  it('onboards from native repository evidence instead of requiring Node.js', () => {
    const command = fs.readFileSync(path.join(templateDir, 'commands', 'ko-onboard.md'), 'utf-8');
    for (const evidence of ['pyproject.toml', 'go.mod', 'pom.xml', 'build.gradle', 'Cargo.toml', 'cdk.json']) {
      expect(command, `ko-onboard missing native evidence ${evidence}`).toContain(evidence);
    }
    expect(command).toContain('Do not assume Node.js');
  });

  it('verifies repo-owned gates for both Node and non-Node projects', () => {
    const command = fs.readFileSync(path.join(templateDir, 'commands', 'ko-verify.md'), 'utf-8');
    for (const evidence of ['AGENTS.md', 'CI configuration', 'pyproject.toml', 'go.mod', 'pom.xml', 'build.gradle', 'Cargo.toml']) {
      expect(command, `ko-verify missing capability source ${evidence}`).toContain(evidence);
    }
    expect(command).toContain('Never invent a command');
  });

  it('uses the current ko-services package manager in NestJS project resources', () => {
    for (const file of [
      'project-context/nestjs-graphql.md',
      'commands/ko-svc-nest-app.md',
      'commands/ko-svc-lambda.md',
      'commands/ko-svc-lib.md',
    ]) {
      const content = fs.readFileSync(path.join(templateDir, file), 'utf-8');
      expect(content, `${file} still contains stale yarn commands`).not.toMatch(/\byarn\b/i);
      expect(content, `${file} does not document pnpm`).toContain('pnpm');
    }
    const context = fs.readFileSync(path.join(templateDir, 'project-context', 'nestjs-graphql.md'), 'utf-8');
    expect(context).not.toContain('pnpm graphql:check');
    expect(context).toContain('pnpm graphql:dev:sync');
    const nestApp = fs.readFileSync(path.join(templateDir, 'commands', 'ko-svc-nest-app.md'), 'utf-8');
    expect(nestApp).toContain('pnpm exec nest build <service-name>');
    expect(nestApp).toContain("repository's configured Rover subgraph check");
  });

  it('degrades feature, implementation, and test workflows to repo evidence without a stack pack', () => {
    const feature = fs.readFileSync(path.join(templateDir, 'commands', 'ko-feature.md'), 'utf-8');
    expect(feature).toContain('No archetype rule is required');
    const implement = fs.readFileSync(path.join(templateDir, 'commands', 'ko-implement.md'), 'utf-8');
    expect(implement).toContain('repo-declared runtime');
    const test = fs.readFileSync(path.join(templateDir, 'commands', 'ko-test.md'), 'utf-8');
    expect(test).toContain("repo's existing test framework");
    const bugfix = fs.readFileSync(path.join(templateDir, 'commands', 'ko-bugfix.md'), 'utf-8');
    expect(bugfix).toContain('No archetype rule is required');
    expect(bugfix).toContain('When superpowers is unavailable');
  });

  it('provides a universal fallback in the verification test reference', () => {
    const reference = fs.readFileSync(path.join(templateDir, 'skills', 'workflow-refs', 'references', 'verify-archetype-tests.md'), 'utf-8');
    expect(reference).toContain('## Universal / other repositories');
    expect(reference).toContain('repo-configured native test command');
  });

  it('documents the full lifecycle in the design-system project context', () => {
    const context = fs.readFileSync(path.join(templateDir, 'project-context', 'design-system.md'), 'utf-8');
    for (const command of ['/ko-feature', '/ko-spike', '/ko-implement']) {
      expect(context).toContain(command);
    }
  });

  it('does not pin stale runtime versions in ko-services resources', () => {
    const context = fs.readFileSync(path.join(templateDir, 'project-context', 'nestjs-graphql.md'), 'utf-8');
    const lambda = fs.readFileSync(path.join(templateDir, 'commands', 'ko-svc-lambda.md'), 'utf-8');
    for (const content of [context, lambda]) {
      expect(content).not.toMatch(/Node(?:\.js)? 20|NestJS 10/);
    }
    expect(context).toContain('repo-declared Node.js runtime');
    expect(lambda).toContain('runtime and architecture declared by the worker config');
  });
});

describe('command frontmatter', () => {
  const commandEntries = getCommandEntries(templateDir).map(e => ({ ...e, label: `commands/${e.name}.md` }));

  it.each(commandEntries)('$label has valid frontmatter', ({ file, name }) => {
    const content = fs.readFileSync(file, 'utf-8');
    const { data } = parseFrontmatter(content);
    expect(data).not.toBeNull();
    expect(data.name).toBe(name);
    expect(typeof data.description).toBe('string');
    expect(data.description.trim().length).toBeGreaterThan(0);
  });

  it.each(commandEntries)('$label declares only dependencies that exist on disk', ({ file }) => {
    const content = fs.readFileSync(file, 'utf-8');
    const { data } = parseFrontmatter(content);
    for (const skill of [...(data.skills ?? []), ...(data['skills-optional'] ?? [])]) {
      expect(fs.pathExistsSync(path.join(templateDir, 'skills', skill, 'SKILL.md')), `${file}: missing skill "${skill}"`).toBe(true);
    }
    for (const agent of data.agents ?? []) {
      expect(fs.pathExistsSync(path.join(templateDir, 'agents', `${agent}.md`)), `${file}: missing agent "${agent}"`).toBe(true);
    }
    for (const rule of data.rules ?? []) {
      expect(fs.pathExistsSync(path.join(templateDir, 'rules', `${rule}.mdc`)), `${file}: missing rule "${rule}"`).toBe(true);
    }
  });

  it.each(commandEntries)('$label required deps are installed for every archetype the command targets', ({ file, name }) => {
    const content = fs.readFileSync(file, 'utf-8');
    const { data } = parseFrontmatter(content);
    const commandArchetypes = archetypesFor('commands', name);
    for (const skill of data.skills ?? []) {
      for (const a of commandArchetypes) {
        expect(archetypesFor('skills', skill), `${file}: skill "${skill}" not installed for "${a}"`).toContain(a);
      }
    }
    for (const agent of data.agents ?? []) {
      for (const a of commandArchetypes) {
        expect(archetypesFor('agents', agent), `${file}: agent "${agent}" not installed for "${a}"`).toContain(a);
      }
    }
  });
});

describe('repo-explorer recon contract', () => {
  const agentFile = path.join(templateDir, 'agents', 'repo-explorer.md');

  it('is a bounded read-only fast-model exploration role', () => {
    expect(fs.pathExistsSync(agentFile), 'repo-explorer agent is missing').toBe(true);
    const content = fs.readFileSync(agentFile, 'utf-8');
    const { data } = parseFrontmatter(content);
    expect(data).toMatchObject({ model: 'fast', readonly: true });
    for (const token of [
      'bounded read-only',
      'no edits',
      'commands with side effects',
      'network',
      'implementation',
      'verification',
      'review',
    ]) {
      expect(content, `repo-explorer lost read-only boundary "${token}"`).toContain(token);
    }
  });

  it('returns concise file evidence and reusable conventions without broad recon', () => {
    expect(fs.pathExistsSync(agentFile), 'repo-explorer agent is missing').toBe(true);
    const content = fs.readFileSync(agentFile, 'utf-8');
    for (const token of [
      '≤250 words/one page',
      'concise focused answer',
      'file:line',
      'not evidenced',
      'up to 2 existing peers',
      'focused target reads',
      'sibling implementations',
      'reusable concrete symbols/patterns',
      'No raw file dumps, code, architecture tours, or speculative recommendations',
      'Do not repeat broad recon in the main thread',
    ]) {
      expect(content, `repo-explorer lost output contract "${token}"`).toContain(token);
    }
  });

  it('ko-feature declares and dispatches one bounded repo-explorer with inline fallback', () => {
    const feature = fs.readFileSync(path.join(templateDir, 'commands', 'ko-feature.md'), 'utf-8');
    const { data } = parseFrontmatter(feature);
    expect(data.agents).toEqual(['repo-explorer']);
    const step = feature.slice(feature.indexOf('## Step 2b:'), feature.indexOf('## Step 2b-2:'));
    expect(step).toContain('Dispatch ONE `repo-explorer` recon subagent');
    expect(step).toContain('focused question');
    expect(step).toContain('*Fallback (no subagent capability):*');
    for (const token of ['≤250 words/one page', 'file:line', 'not evidenced', 'broad recon', 'main thread']) {
      expect(step, `ko-feature Step 2b lost boundary "${token}"`).toContain(token);
    }
  });
});

describe('review read discipline', () => {
  it('code-reviewer.md carries the read-discipline rules', () => {
    const content = fs.readFileSync(path.join(templateDir, 'agents', 'code-reviewer.md'), 'utf-8');
    expect(content).toContain('## Read discipline');
    expect(content).toContain('git show HEAD:<path>'); // read the version the diff was made against
    expect(content).toContain('Cache the MCP tool list'); // get_mcp_tools once per session
    expect(content).toContain('curl -sSfL'); // web_fetch fallback
  });

  it('review-specialist.md points at the shared read discipline', () => {
    const content = fs.readFileSync(path.join(templateDir, 'agents', 'review-specialist.md'), 'utf-8');
    expect(content).toContain('Read discipline');
    expect(content).toContain('code-reviewer.md');
  });

  it('repo-explorer.md verifies paths before reading', () => {
    const content = fs.readFileSync(path.join(templateDir, 'agents', 'repo-explorer.md'), 'utf-8');
    expect(content).toContain('Verify a path exists before reading');
  });
});

describe('review team cost hygiene', () => {
  it('review-specialist.md carries protocol only — playbooks moved to the reference', () => {
    const content = fs.readFileSync(path.join(templateDir, 'agents', 'review-specialist.md'), 'utf-8');
    expect(content).toContain('model: fast'); // pin survives the split
    expect(content).toContain('review-specialist-playbooks.md'); // pointer to the moved playbooks
    expect(content).not.toContain('### `compliance`'); // playbook sections left the agent file
    expect(content).not.toContain('### `tests`');
  });

  it('the playbooks reference holds all six dimensions', () => {
    const ref = fs.readFileSync(
      path.join(templateDir, 'skills', 'workflow-refs', 'references', 'review-specialist-playbooks.md'), 'utf-8');
    for (const dim of ['compliance', 'regression', 'frontend', 'backend', 'tests', 'simplicity']) {
      expect(ref, `playbooks reference lost dimension "${dim}"`).toContain(`## \`${dim}\``);
    }
  });

  it('team dispatch injects only the assigned dimension playbook', () => {
    const teamMode = fs.readFileSync(
      path.join(templateDir, 'skills', 'workflow-refs', 'references', 'review-team-mode.md'), 'utf-8');
    expect(teamMode).toContain('review-specialist-playbooks.md');
    expect(teamMode).toContain('never the whole file');
  });

  it('fix-review verifies lean instead of the full gate suite', () => {
    const fix = fs.readFileSync(path.join(templateDir, 'commands', 'ko-fix-review.md'), 'utf-8');
    expect(fix).toContain('--lean'); // affected scope, not all seven gates
    expect(fix).not.toContain('on the full change set');
  });

  it('team verdict keeps Nits out of chat', () => {
    const teamMode = fs.readFileSync(
      path.join(templateDir, 'skills', 'workflow-refs', 'references', 'review-team-mode.md'), 'utf-8');
    expect(teamMode).toContain('Nits stay in the file');
  });
});

describe('anti-overengineering rules', () => {
  it('coding-standards.mdc carries the Simplicity and Bug fixes sections', () => {
    const content = fs.readFileSync(path.join(templateDir, 'rules', 'coding-standards.mdc'), 'utf-8');
    for (const section of ['## Simplicity (hard rules)', '## Bug fixes (hard rules)']) {
      expect(content.includes(section), `coding-standards.mdc lost section "${section}"`).toBe(true);
    }
  });

  it('review-specialist is pinned to the fast model tier', () => {
    const content = fs.readFileSync(path.join(templateDir, 'agents', 'review-specialist.md'), 'utf-8');
    expect(content).toContain('model: fast');
  });

  it('spec style rules live in ko-feature.md (canonical home, not alwaysApply)', () => {
    const standards = fs.readFileSync(path.join(templateDir, 'rules', 'coding-standards.mdc'), 'utf-8');
    expect(standards).not.toContain('## Specs and docs'); // moved out of the every-turn rule
    const feature = fs.readFileSync(path.join(templateDir, 'commands', 'ko-feature.md'), 'utf-8');
    expect(feature).toContain('Spec style is enforced');
    expect(feature).toContain('Mermaid');
    expect(feature).toContain('Acceptance criteria'); // spec boundary (ACs only, no test enumeration)
  });

  it('coding-standards carries convention-following hard rules', () => {
    const standards = fs.readFileSync(path.join(templateDir, 'rules', 'coding-standards.mdc'), 'utf-8');
    expect(standards).toContain('declaration style'); // const-arrow vs function — never mix
    expect(standards).toContain('justify why the existing one'); // new pattern needs justification
    expect(standards).toContain('what each change is FOR'); // no orphan changes
    expect(standards).toContain('File names: short and clear'); // naming budget for files
  });

  it('no template carries caveman references (user-activated mode, not harness routing)', async () => {
    for (const file of await listFilesRecursive(templateDir)) {
      const content = fs.readFileSync(path.join(templateDir, file), 'utf-8');
      expect(/caveman/i.test(content), `${file} still references caveman`).toBe(false);
    }
  });

  it('ko-feature keeps the lean session-shape rules', () => {
    const feature = fs.readFileSync(path.join(templateDir, 'commands', 'ko-feature.md'), 'utf-8');
    expect(feature).toContain('recon subagent'); // Step 2b recon delegated
    expect(feature).toContain('Plan economy'); // plan size boundary
    expect(feature).toContain('--fast`'); // small-scope suggestion
  });

  it('ko-feature auto-selects profile by evidence, wired to its reference', () => {
    const feature = fs.readFileSync(path.join(templateDir, 'commands', 'ko-feature.md'), 'utf-8');
    expect(feature).toContain('feature-profile-selection.md');
    expect(feature).toContain('Explicit flags always win'); // user override survives
    const ref = fs.readFileSync(
      path.join(templateDir, 'skills', 'workflow-refs', 'references', 'feature-profile-selection.md'), 'utf-8');
    expect(ref).toContain('≤3 files'); // scope criterion
    expect(ref).toContain('design signals'); // ambiguity veto
    expect(ref).toContain('never silently switch'); // announce + override
    // model pairing: fast pairs with a cheap chat model, standard keeps the strong
    // one; subagent pins are never loosened to match the chat
    expect(ref).toContain('Model pairing');
    expect(ref).toContain('cheap chat model');
    expect(ref).toContain('Never loosen');
  });

  it('ko-feature wires --pair to its workflow-refs reference', () => {
    const feature = fs.readFileSync(path.join(templateDir, 'commands', 'ko-feature.md'), 'utf-8');
    expect(feature).toContain('--pair');
    expect(feature).toContain('workflow-refs/references/feature-pair-mode.md');
    const ref = fs.readFileSync(
      path.join(templateDir, 'skills', 'workflow-refs', 'references', 'feature-pair-mode.md'), 'utf-8');
    expect(ref).toContain('never subagent-driven'); // pairing forbids fan-out
    expect(ref).toContain('Checkpoint after EVERY task'); // the core cadence rule
  });

  it('review-specialist a11y fallback points at the shared checklist (no inline restatement)', () => {
    const playbooks = fs.readFileSync(
      path.join(templateDir, 'skills', 'workflow-refs', 'references', 'review-specialist-playbooks.md'), 'utf-8');
    expect(playbooks).toContain('workflow-refs/references/verify-a11y-checklist.md');
    expect(playbooks).not.toContain('prefers-reduced-motion'); // detail lives in the checklist
  });

  it('ko-fix-review exists and is referenced as the review follow-up', () => {
    const cmd = fs.readFileSync(path.join(templateDir, 'commands', 'ko-fix-review.md'), 'utf-8');
    expect(cmd).toContain('[bugbot]');
    expect(cmd).toContain('[human]');
    const review = fs.readFileSync(path.join(templateDir, 'commands', 'ko-review.md'), 'utf-8');
    expect(review).toContain('/ko-fix-review');
  });

  it('ko-review integrates BugBot evidence', () => {
    const content = fs.readFileSync(path.join(templateDir, 'commands', 'ko-review.md'), 'utf-8');
    expect(content).toContain('BugBot');
  });

  it('ko-review wires --guide to its workflow-refs reference', () => {
    const cmd = fs.readFileSync(path.join(templateDir, 'commands', 'ko-review.md'), 'utf-8');
    expect(cmd).toContain('--guide');
    expect(cmd).toContain('workflow-refs/references/review-guide-mode.md');
    const ref = fs.readFileSync(
      path.join(templateDir, 'skills', 'workflow-refs', 'references', 'review-guide-mode.md'), 'utf-8');
    expect(ref).toContain('never fan out sub-agents'); // guiding is a single co-pilot
    expect(ref).toContain('Your call'); // every station hands the user one question
    expect(ref).toContain('flag'); // user findings are first-class
  });

  it('ko-explain: context inference before asking, no flag surface, default tier', () => {
    const cmd = fs.readFileSync(path.join(templateDir, 'commands', 'ko-explain.md'), 'utf-8');
    // target resolution order: args -> session context -> ask
    expect(cmd).toContain('Session context');
    expect(cmd.indexOf('Explicit args')).toBeLessThan(cmd.indexOf('Session context'));
    expect(cmd.indexOf('Session context')).toBeLessThan(cmd.indexOf('ASK before spending'));
    // no flags — the input alone determines the mode
    expect(cmd).not.toMatch(/\[--[a-z]/);
    // default tier: auto-installed, not SDLC periphery
    expect(MANUAL_INSTALL_COMMANDS).not.toContain('ko-explain');
    // mermaid is the visual contract, file:line the evidence contract
    expect(cmd).toContain('mermaid');
    expect(cmd).toContain('file:line');
    // plain-language contract: no filler, every file's job stated, big picture first
    expect(cmd).toContain('Plain language');
    expect(cmd).toContain('Every file gets its job stated');
    expect(cmd).toContain('big picture comes first');
    // oversized material is split into user-paced parts, not dumped
    expect(cmd).toContain('Split, don\'t bloat');
    expect(cmd).toContain('ask before each next part');
  });

  it('review-specialist has a simplicity playbook', () => {
    const content = fs.readFileSync(
      path.join(templateDir, 'skills', 'workflow-refs', 'references', 'review-specialist-playbooks.md'), 'utf-8');
    expect(content).toContain('## `simplicity`');
  });

  it('spec AC contract: feature cites it, review traces per AC id', () => {
    const feature = fs.readFileSync(path.join(templateDir, 'commands', 'ko-feature.md'), 'utf-8');
    expect(feature).toContain('spec-ac-contract.md');
    const contract = fs.readFileSync(
      path.join(templateDir, 'skills', 'workflow-refs', 'references', 'spec-ac-contract.md'), 'utf-8');
    expect(contract).toContain('## Acceptance Criteria'); // the fixed heading anchor
    expect(contract).toContain('AC-n'); // stable ids
    expect(contract).toContain('never deleted'); // ids are struck through, not removed
    const reviewers = [path.join('agents', 'code-reviewer.md'), path.join('skills', 'workflow-refs', 'references', 'review-specialist-playbooks.md')];
    for (const file of reviewers) {
      const content = fs.readFileSync(path.join(templateDir, file), 'utf-8');
      expect(content, `${file} traces per AC id`).toContain('per AC');
      expect(content, `${file} treats a silently omitted AC as Blocking`).toContain('silently omitted AC is **Blocking**');
    }
  });
});

describe('ko-solution-design command contract', () => {
  const commandPath = path.join(templateDir, 'commands', 'ko-solution-design.md');
  const command = fs.pathExistsSync(commandPath) ? fs.readFileSync(commandPath, 'utf-8') : '';
  const refsDir = path.join(templateDir, 'skills', 'workflow-refs', 'references');
  const readRef = (name) => {
    const file = path.join(refsDir, name);
    return fs.pathExistsSync(file) ? fs.readFileSync(file, 'utf-8') : '';
  };
  const workflow = readRef('solution-design-workflow.md');
  const output = readRef('solution-design-output.md');
  const followups = readRef('solution-design-followups.md');

  it('ships a universal four-intent command with no flags', () => {
    expect(fs.pathExistsSync(commandPath), 'ko-solution-design.md is missing').toBe(true);
    const { data } = parseFrontmatter(command);
    expect(data?.name).toBe('ko-solution-design');
    expect(data?.description).toMatch(/solution design|architecture/i);
    expect(data?.agents).toEqual(['repo-explorer']);
    for (const intent of ['<requirement>', 'revise <slug>', 'tickets <slug>', 'confluence <slug>']) {
      expect(command, `missing positional intent ${intent}`).toContain(intent);
    }
    expect(command).not.toMatch(/\[--[a-z]/);
    expect(MANUAL_INSTALL_COMMANDS).not.toContain('ko-solution-design');
    expect(ARCHETYPE_RESOURCES.commands['ko-solution-design']).toBeUndefined();
  });

  it('initial design stops at DRAFT without implementation or follow-up side effects', () => {
    for (const token of ['DRAFT', 'only', 'Do not generate `tickets.md`', 'Do not publish to Confluence', 'production code', 'deploy', 'Jira issues', 'never automatically chains']) {
      expect(command, `missing initial-boundary token ${token}`).toContain(token);
    }
  });

  it('grounds requirements and Reuse/Adapt/New recommendations in repository evidence', () => {
    for (const token of ['file:line', 'not evidenced', 'Reuse', 'Adapt', 'New', 'simplest', '2–3 options', 'unverified', 'Serverless Framework', 'non-AWS', '10 targeted source files', 'named design decision', 'partial evidence', 'Stop expanding']) {
      expect(workflow, `missing workflow contract ${token}`).toContain(token);
    }
    expect(workflow).toContain('repo-explorer');
  });

  it('defines durable artifacts, diagrams, and bounded large-design splitting', () => {
    for (const token of ['README.md', 'design.md', 'parts/', 'review.md', 'tickets.md', 'context.mmd', 'sequenceDiagram', 'aws.mmd', 'aws.drawio', 'aws-architecture-diagram.md', 'Mermaid', 'renderer', '250 lines', 'user-paced']) {
      expect(output, `missing output contract ${token}`).toContain(token);
    }
  });

  it('supports low-token fresh-session revision without losing review history', () => {
    for (const token of ['fresh session', 'README.md', 'review.md', 'affected artifacts', 'increments the design revision', 'stale', 'does not eagerly load']) {
      expect(followups, `missing revision contract ${token}`).toContain(token);
    }
  });

  it('generates local vertical-slice tickets only on explicit intent', () => {
    for (const token of ['tickets.md', 'vertical slices', 'AC-n', 'source design revision', 'does not create Jira', 'assignees', 'estimates']) {
      expect(followups, `missing ticket contract ${token}`).toContain(token);
    }
  });

  it('guards Confluence writes, attachments, and partial recovery', () => {
    for (const token of ['official Atlassian MCP', 'getContentFormatGuide', 'snapshotToken', 'preview', 'confirmation', 'createConfluenceAttachment', 'generated diagram files', 'arbitrary local files', 'remote content changed', 'page ID', 'README.md']) {
      expect(followups, `missing Confluence contract ${token}`).toContain(token);
    }
  });

  it('cites all progressive-disclosure references and documents the lifecycle', () => {
    for (const name of ['solution-design-workflow.md', 'solution-design-output.md', 'solution-design-followups.md', 'aws-architecture-diagram.md']) {
      expect(command, `command does not cite ${name}`).toContain(`.cursor/skills/workflow-refs/references/${name}`);
      expect(fs.pathExistsSync(path.join(refsDir, name)), `${name} is missing`).toBe(true);
    }
    const readme = fs.readFileSync(path.resolve('README.md'), 'utf-8');
    for (const token of ['/ko-solution-design', 'DRAFT', 'revise', 'tickets', 'confluence']) {
      expect(readme, `README lost ${token}`).toContain(token);
    }
  });

  it('ships the AWS4 diagram playbook with verified icon catalogs and templates', () => {
    const awsRef = readRef('aws-architecture-diagram.md');
    for (const token of ['aws.drawio', 'resourceIcon', 'resIcon', 'strokeColor=#ffffff', 'strokeColor=none', 'aws-diagram/icons/', 'elasticsearch_service', 'never guess', 'aws-diagram/templates/', 'renderer']) {
      expect(awsRef, `aws diagram playbook missing ${token}`).toContain(token);
    }
    const iconsDir = path.join(refsDir, 'aws-diagram', 'icons');
    expect(fs.pathExistsSync(iconsDir), 'icon catalog directory missing').toBe(true);
    const icons = fs.readdirSync(iconsDir).filter((f) => f.endsWith('.md'));
    expect(icons.length, 'expected 9 icon catalog files').toBe(9);
    for (const f of icons) {
      const body = fs.readFileSync(path.join(iconsDir, f), 'utf-8');
      expect(body, `${f} empty`).toMatch(/Service-level|Resource-level/);
    }
    const tmplDir = path.join(refsDir, 'aws-diagram', 'templates');
    for (const t of ['serverless-rest-api.drawio', 'three-tier-web-app.drawio', 'event-driven-processing.drawio']) {
      const body = fs.pathExistsSync(path.join(tmplDir, t)) ? fs.readFileSync(path.join(tmplDir, t), 'utf-8') : '';
      expect(body, `template ${t} missing or empty`).toContain('<mxfile');
    }
  });
});

describe('ko-pr-creation command contract', () => {
  const commandPath = path.join(templateDir, 'commands', 'ko-pr-creation.md');
  const command = fs.pathExistsSync(commandPath) ? fs.readFileSync(commandPath, 'utf-8') : '';

  it('ships the renamed command with creation-focused frontmatter', () => {
    expect(fs.pathExistsSync(commandPath), 'ko-pr-creation.md is missing').toBe(true);
    expect(fs.pathExistsSync(path.join(templateDir, 'commands', 'ko-pr-desc.md')), 'old command still ships').toBe(false);
    const { data } = parseFrontmatter(command);
    expect(data?.name).toBe('ko-pr-creation');
    expect(data?.description).toMatch(/create/i);
    expect(data?.description).toMatch(/pull request|\bPR\b/i);
  });

  it('protects default branches and detached HEAD with an explicit branch choice', () => {
    for (const token of ['main', 'master', 'detached HEAD', 'branch in place', 'new worktree + branch', 'Propose a branch name', 'ticket cannot be inferred', 'Never overwrite']) {
      expect(command, `missing branch-safety contract: ${token}`).toContain(token);
    }
    expect(command).toMatch(/main, master, and detached HEAD[^\n]*(?:no|cannot)[^\n]*commit[^\n]*push[^\n]*PR/i);
    expect(command).toMatch(/ordinary checkout[^\n]*worktree (?:is )?optional/i);
    expect(command).toMatch(/branch in place[^\n]*(?:retains|preserves)[^\n]*dirty changes/i);
  });

  it('requires a verified, recoverable dirty-worktree transfer', () => {
    for (const token of ['record status/diff', '--include-untracked', 'exact stash', 'apply', '--index', 'compare', 'clean, matching transfer', 'drop', 'conflict or mismatch', 'recovery state', 'Run all later steps']) {
      expect(command, `missing dirty-transfer contract: ${token}`).toContain(token);
    }
  });

  it('preflights all change kinds, existing commits, gh, and the remote', () => {
    for (const token of ['staged', 'unstaged', 'untracked', 'existing commits', 'gh auth status', 'suitable remote', 'local preview/manual']) {
      expect(command, `missing preflight contract: ${token}`).toContain(token);
    }
    expect(command).toMatch(/without (?:them|authenticated gh|a suitable remote)[^\n]*no (?:partial )?commits?[^\n]*push/i);
    expect(command).not.toMatch(/no branch setup/i); // local branch/worktree setup remains available in manual mode
    expect(command).toMatch(/clean (?:working )?tree[^\n]*(?:push|create)/i);
  });

  it('stops for an existing PR or an empty PR diff', () => {
    expect(command).toMatch(/existing PR[^\n]*print (?:its )?URL[^\n]*stop/i);
    expect(command).toMatch(/no (?:PR )?diff[^\n]*stop[^\n]*empty PR/i);
    expect(command).toContain('duplicate');
  });

  it('previews the exact plan and asks once before any side effects', () => {
    for (const token of ['current/base branches', 'changed files', 'existing commits', 'commit plan', '**PR Title**', '**PR Body**', 'remote push target', 'PR base', 'Ask ONCE', 'manual']) {
      expect(command, `missing preview contract: ${token}`).toContain(token);
    }
    expect(command).toMatch(/manual[^\n]*no commit, push, or PR/i);
    expect(command).toMatch(/tree (?:or HEAD )?changes after preview[^\n]*stop[^\n]*re-preview/i);
  });

  it('allocates only uncommitted changes into explainable logical commits', () => {
    for (const token of ['Existing commits are never rewritten', 'only uncommitted changes', 'independently explainable logical change', 'not by file count, extension, or directory', 'Implementation and its tests', 'unrelated features, fixes, refactors, docs, and chores', 'exact file list', 'grouping reason', 'type/scope/ticket', 'update files', 'fix stuff', 'wip']) {
      expect(command, `missing commit-quality contract: ${token}`).toContain(token);
    }
  });

  it('requires explicit verified staging and normal pre-commit hooks', () => {
    for (const token of ['Stage explicit paths', 'git add -A', 'verify the staged paths', 'same-file hunks', 'cannot be split reliably', 'Never amend or rebase', 'pre-commit hooks', '--no-verify']) {
      expect(command, `missing staging/hook contract: ${token}`).toContain(token);
    }
    expect(command).toMatch(/hook failure[^\n]*stop[^\n]*before push\/PR[^\n]*commits already created/i);
  });

  it('pushes without force and creates only the approved PR', () => {
    for (const token of ['without force', 'non-fast-forward', 'gh pr create', 'approved title/body/base', 'returned URL', 'original error', 'no blind retry']) {
      expect(command, `missing push/PR contract: ${token}`).toContain(token);
    }
    expect(command).toMatch(/PR creation fails after commit\/push[^\n]*exact completed state/i);
  });

  it('keeps the remote-tracking diff base separate from the GitHub PR base', () => {
    for (const token of ['<diff-base>', '<pr-base>', 'repository branch name', 'never pass `origin/...`', 'git diff <diff-base>...HEAD --stat', 'git log <diff-base>...HEAD --oneline', 'gh pr create --base <pr-base>']) {
      expect(command, `missing distinct-base contract: ${token}`).toContain(token);
    }
    expect(command).not.toContain('gh pr create --base <base>');
    expect(command).not.toContain('gh pr create --base <diff-base>');
  });

  it('preserves title derivation, templates, diff context, Jira, and QA chaining', () => {
    for (const token of ['72 characters', 'ticket pattern', 'title content', 'sentence case', 'commit messages', '.github/pull_request_template.md', '.github/PULL_REQUEST_TEMPLATE/*.md', 'docs/pull_request_template.md', 'If no local template and `gh` is authenticated', 'read-only', 'gh api', 'first match wins', '<<...>>', 'git diff <diff-base>...HEAD --stat', 'git log <diff-base>...HEAD --oneline', 'Jira link', '.cursor/specs/qa-reports/*.md', 'Summary', 'What can break']) {
      expect(command, `lost preserved PR-content behavior: ${token}`).toContain(token);
    }
  });

  it('keeps execution scope narrow and does not wire ko-feature to PR creation', () => {
    expect(command).toMatch(/out of scope[^\n]*merge[^\n]*comments\/reviews[^\n]*editing existing PR/i);
    const feature = fs.readFileSync(path.join(templateDir, 'commands', 'ko-feature.md'), 'utf-8');
    expect(feature).not.toContain('/ko-pr-creation');
  });

  it('documents ordinary-checkout commits without the old worktree-only rule', () => {
    const standards = fs.readFileSync(path.join(templateDir, 'rules', 'coding-standards.mdc'), 'utf-8');
    const readme = fs.readFileSync(path.resolve('README.md'), 'utf-8');
    for (const content of [standards, readme]) {
      expect(content).not.toMatch(/Only commit when (?:working )?in a git worktree/i);
      expect(content).toMatch(/non-main\/master branch[^\n]*ordinary checkout/i);
      expect(content).toMatch(/worktree (?:is )?optional/i);
    }
    expect(readme).not.toMatch(/ko-pr-creation<br\/>[^"\n]*merge/i); // merge is outside the command boundary
  });
});

describe('cross-kit reference lint', () => {
  // Commands/rules referenced in templates but shipped by OTHER kits.
  // Each must be guarded in the text ("if installed", "ko-product-kit", ...).
  const EXTERNAL_COMMANDS = new Set(['ko-slice', 'ko-groom', 'ko-e2e-test', 'ko-e2e-heal']);
  const EXTERNAL_RULES = new Set(['e2e-playwright']);

  const templateFiles = fs.readdirSync(path.join(templateDir, 'commands'))
    .filter(f => f.endsWith('.md'))
    .map(f => path.join(templateDir, 'commands', f));
  // include skills + rules bodies
  for (const dir of ['skills', 'rules', 'agents']) {
    const base = path.join(templateDir, dir);
    for (const f of fs.readdirSync(base, { recursive: true })) {
      const full = path.join(base, String(f));
      if (/\.(md|mdc)$/.test(String(f)) && fs.statSync(full).isFile()) templateFiles.push(full);
    }
  }

  const shippedCommands = new Set(getCommandEntries(templateDir).map(e => e.name));
  const shippedRules = new Set(fs.readdirSync(path.join(templateDir, 'rules')).map(f => f.replace(/\.mdc$/, '')));

  it('every /ko-* reference is shipped by this kit or a known external', () => {
    for (const file of templateFiles) {
      const content = fs.readFileSync(file, 'utf-8');
      const refs = content.match(/(?<![\w/@-])\/(ko-[a-z][a-z0-9-]*)/g) ?? [];
      for (const ref of refs) {
        const name = ref.slice(1);
        const ok = shippedCommands.has(name) || EXTERNAL_COMMANDS.has(name);
        expect(ok, `${path.relative(templateDir, file)} references unknown command ${ref} — ship it, or whitelist + guard it as external`).toBe(true);
      }
    }
  });

  it('every *.mdc reference is shipped by this kit or a known external', () => {
    for (const file of templateFiles) {
      const content = fs.readFileSync(file, 'utf-8');
      const refs = content.match(/(?<![\w/@-])([a-z0-9][a-z0-9-]*)\.mdc/g) ?? [];
      for (const ref of refs) {
        const name = ref.replace(/\.mdc$/, '');
        const ok = shippedRules.has(name) || EXTERNAL_RULES.has(name);
        expect(ok, `${path.relative(templateDir, file)} references unknown rule ${ref}`).toBe(true);
      }
    }
  });

  it('manual-tier command references are guarded as conditional', () => {
    // Commands not auto-installed by init must never be referenced unconditionally —
    // same failure mode as the ko-onboard → ko-knowledge-gen bug.
    const GUARD = /if (it is )?installed|when installed|manual[- ]tier|install command|not installed|not this kit/i;
    for (const file of templateFiles) {
      if (file.endsWith(`${path.sep}ko-onboard.md`)) continue; // onboard carries the canonical guarded wording
      const lines = fs.readFileSync(file, 'utf-8').split('\n');
      lines.forEach((line, i) => {
        for (const cmd of MANUAL_INSTALL_COMMANDS) {
          if (file.endsWith(`${path.sep}${cmd}.md`)) continue; // a command may reference itself freely
          if (!new RegExp(`(?<![\\w/@-])/${cmd}(?![a-z0-9-])`).test(line)) continue;
          const guarded = GUARD.test(line) || GUARD.test(lines.slice(Math.max(0, i - 3), i + 1).join(' '));
          expect(guarded, `${path.relative(templateDir, file)}:${i + 1} references manual-tier "/${cmd}" without an install guard`).toBe(true);
        }
      });
    }
  });

  it('external references are guarded as conditional in the text', () => {
    const GUARD = /if installed|when installed|ko-product-kit|ko-qa-kit|not this kit/i;
    for (const file of templateFiles) {
      const content = fs.readFileSync(file, 'utf-8');
      const fileLevelGuard = GUARD.test(content); // file declares conditionality once (e.g. format spec of an external pipeline)
      const lines = content.split('\n');
      lines.forEach((line, i) => {
        for (const ext of [...EXTERNAL_COMMANDS]) {
          const re = new RegExp(`(?<![\\w/@-])/${ext}(?![a-z0-9-])`);
          if (!re.test(line)) continue;
          // allow format-spec examples (tables/bolt logs) — the section header carries the guard
          const section = lines.slice(0, i + 1).reverse().find(l => l.startsWith('#')) ?? '';
          const guarded = fileLevelGuard || GUARD.test(line) || GUARD.test(section) || GUARD.test(lines.slice(Math.max(0, i - 3), i + 1).join(' '));
          expect(guarded, `${path.relative(templateDir, file)}:${i + 1} references external "/${ext}" without an "if installed" guard`).toBe(true);
        }
        // rules: only the explicit `.mdc` form needs a guard (bare archetype names in
        // skip-logic like "Skip for nestjs-graphql, e2e-playwright" are harmless)
        for (const ext of [...EXTERNAL_RULES]) {
          if (!line.includes(`${ext}.mdc`)) continue;
          const guarded = fileLevelGuard || GUARD.test(line) || GUARD.test(lines.slice(Math.max(0, i - 3), i + 1).join(' '));
          expect(guarded, `${path.relative(templateDir, file)}:${i + 1} references external "${ext}.mdc" without an "if installed" guard`).toBe(true);
        }
      });
    }
  });
});

describe('kit-wide staleness lint (dev-kit slice)', () => {
  const BANNED = [
    { name: 'ko-inception (removed command)', re: /ko-inception/ },
    { name: 'ko-pr-desc (renamed)', re: /ko-pr-desc/ },
    { name: 'ko-lib-component (never existed)', re: /ko-lib-component/ },
    { name: 'ko-release without -verify (renamed)', re: /ko-release(?!-verify)/ },
  ];
  const REQUIRED = [
    { file: 'commands/ko-session-metrics.md', token: 'report.mjs' },
    { file: 'commands/ko-release-verify.md', token: 'Preflight' },
    { file: 'commands/ko-release-verify.md', token: 'read-only' },
    { file: 'commands/ko-pr-creation.md', token: 'Preflight' },
    { file: 'commands/ko-pr-creation.md', token: 'title content' }, // ticket + slug, never ticket-only when a slug exists
    { file: 'skills/workflow-refs/references/feature-input-fetching.md', token: 'Atlassian MCP' },
    { file: 'commands/ko-bugfix.md', token: 'Atlassian MCP' },
    { file: 'commands/ko-ds-component.md', token: 'Atlassian MCP' },
    { file: 'commands/ko-svc-lambda.md', token: '[REUSE]' },
    { file: 'commands/ko-svc-nest-app.md', token: '[ADAPT]' },
    { file: 'commands/ko-svc-lib.md', token: '[REUSE]' },
    { file: 'commands/ko-test.md', token: '[REUSE' },
    { file: 'agents/frontend-developer.md', token: 'real command output' },
    { file: 'agents/backend-developer.md', token: 'real command output' },
    { file: 'agents/design-system-engineer.md', token: 'real command output' },
    { file: 'agents/frontend-developer.md', token: 'NOT FIXED' },
    { file: 'agents/backend-developer.md', token: 'NOT FIXED' },
    { file: 'agents/design-system-engineer.md', token: 'NOT FIXED' },
    { file: 'agents/code-reviewer.md', token: 'diff hunk' },
    { file: 'agents/code-reviewer.md', token: 'business logic' },
    { file: 'agents/code-reviewer.md', token: 'Mock discipline' },
    { file: 'agents/code-reviewer.md', token: 'Regression' },
    { file: 'agents/review-specialist.md', token: 'diff hunk' },
    { file: 'agents/review-specialist.md', token: 'do not rewrite' },
    { file: 'skills/workflow-refs/references/review-specialist-playbooks.md', token: 'Mock discipline' },
    { file: 'skills/workflow-refs/references/review-specialist-playbooks.md', token: 'Convention fidelity' },
    { file: 'commands/ko-review.md', token: 'regression' },
    { file: 'commands/ko-review.md', token: 'simplicity' },
    { file: 'commands/ko-review.md', token: '--team' },
  ];

  it.each(REQUIRED)('$file carries its pattern token "$token"', ({ file, token }) => {
    const content = fs.readFileSync(path.join(templateDir, file), 'utf-8');
    expect(content.includes(token), `${file} lost required token "${token}"`).toBe(true);
  });

  it('templates/ and README reference no removed commands', async () => {
    const files = [...(await listFilesRecursive(templateDir)).map(rel => path.join(templateDir, rel)), path.resolve('README.md')];
    for (const file of files) {
      const content = await fs.readFile(file, 'utf-8');
      for (const { name, re } of BANNED) {
        expect(re.test(content), `${path.relative('.', file)} references ${name}`).toBe(false);
      }
    }
  });
});

async function listFilesRecursive(dir, base = dir) {
  const out = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await listFilesRecursive(full, base));
    else out.push(path.relative(base, full));
  }
  return out.sort();
}
