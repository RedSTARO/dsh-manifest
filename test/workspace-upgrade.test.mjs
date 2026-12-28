// Real storage and session packages, but no real profile, model, network or task scheduler.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import test from 'node:test';

const read = path => JSON.parse(readFileSync(path, 'utf8'));
const name = /^dsh-workspace-migration-[A-Za-z0-9]{6}$/;

async function runFixture(mode) {
  const root = realpathSync(process.cwd());
  assert.match(basename(root), name);
  assert.equal(process.env.HOME, root);
  assert.equal(realpathSync(tmpdir()), root);
  const store = join(root, mode === 'rollback' ? 'backup' : 'live');
  assert.equal(process.env.DSH_HOME, store);
  assert.equal(realpathSync(store), store);
  const require = createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json'));
  const { Context } = require('@deepseek-ai/cordis');
  const ctx = new Context();
  const registryFile = join(store, 'storage/workspace.json');
  const mount = async (id, config = {}) => {
    const m = require('@deepseek-ai/dsh-' + id);
    await ctx.plugin(m.default ?? m, config);
  };
  const paths = [join(root, 'project-a'), join(root, 'project-b')];
  const identity = join(root, 'identity.json');
  const target = mode === 'migrate' || mode === 'restart';
  try {
    if (mode !== 'seed') assert.equal(read(registryFile).unit.version, mode === 'restart' ? 3 : 2);
    ctx.provide('profileContext', { name: 'test' });
    await mount('storage');
    await mount('storage-json', { root: join(store, 'storage') });
    await mount('storage-domain', { backend: 'json' });
    await mount('session-store');
    await mount('session-persistence-jsonl', { root: join(store, 'sessions'), compression: 'none' });
    for (const id of ['session-data-persisted', 'session-projection', 'workspace', 'agent', 'llm',
      'commands', 'system-prompt', 'tools', 'tool-registry-native', 'agent-loop']) await mount(id);
    const registry = ctx.workspaceRegistry;
    assert.equal(!!registry.environments, target);
    if (mode === 'seed') {
      for (const [index, cwd] of paths.entries()) {
        mkdirSync(cwd);
        const project = await registry.create(cwd, `Fixture ${index}`);
        for (const sessionId of index ? ['third'] : ['pinned', 'archived']) {
          const { agent } = await ctx.agents.create({ sessionId, meta: { cwd },
            agentOptions: { provider: 'offline', model: 'no-calls' } });
          await project.attachSession(agent.id);
          assert.ok(await ctx.sessions.flush(agent.session));
        }
      }
      await registry.pinSession('pinned');
      await registry.archiveSession('archived');
    }
    const projects = registry.list().map(w => ({
      id: w.id, title: w.title, sessionIds: [...w.sessionIds],
      directory: target ? registry.environments.mainDirectory(w.defaultEnvironmentId) : w.path,
    }));
    assert.equal(projects.length, 2);
    assert.deepEqual(projects.map(p => p.directory).sort(), paths);
    assert.deepEqual(projects.flatMap(p => p.sessionIds).sort(), ['archived', 'pinned', 'third']);
    assert.deepEqual([...registry.pinnedSessionIds], ['pinned']);
    assert.deepEqual([...registry.archivedSessionIds], ['archived']);
    if (mode === 'seed') writeFileSync(identity, JSON.stringify(projects), { flag: 'wx' });
    else assert.deepEqual(projects, read(identity));
    if (target) {
      for (const p of projects) for (const id of p.sessionIds) assert.equal(registry.resolveBySession(id)?.id, p.id);
      const envIds = registry.list().map(p => p.defaultEnvironmentId);
      assert.equal(new Set(envIds).size, 2);
      const environments = join(root, 'environment-ids.json');
      if (mode === 'migrate') writeFileSync(environments, JSON.stringify(envIds), { flag: 'wx' });
      else assert.deepEqual(envIds, read(environments), 'migration must not create extra environments on restart');
    }
    if (mode !== 'seed') {
      const { agent } = await ctx.agents.resume({ resumeSessionId: 'pinned' });
      assert.equal(agent.session.header.cwd, paths[0]);
      assert.equal(agent.session.id, 'pinned');
    }
    assert.equal(ctx.llm.listProviders().length, 0);
  } finally {
    await ctx.fiber.dispose();
  }
  assert.equal(read(registryFile).unit.version, target ? 3 : 2);
}

if (process.argv[2] === '--isolated-fixture') {
  await runFixture(process.argv[3]);
} else {
  const { DSH_OLD_CLI: old, DSH_NEW_CLI: next } = process.env;
  test('real DSH v2 → v3 workspace migration, restart and old-runtime restore from cold copy', {
    skip: (!old || !next) && 'Set DSH_OLD_CLI and DSH_NEW_CLI to two installed CLI package directories',
    timeout: 95_000,
  }, t => {
    const parent = realpathSync(tmpdir());
    const root = mkdtempSync(join(parent, 'dsh-workspace-migration-'));
    t.after(() => {
      assert.equal(realpathSync(root), root);
      assert.equal(dirname(root), parent);
      assert.match(basename(root), name);
      rmSync(root, { recursive: true, maxRetries: 3 });
    });
    mkdirSync(join(root, 'live'));
    function phase(mode, dir) {
      const cli = realpathSync(dir);
      const pkg = read(join(cli, 'package.json'));
      assert.equal(pkg.name, '@deepseek-ai/dsh');
      const child = spawnSync(process.execPath, [import.meta.filename, '--isolated-fixture', mode], {
        cwd: root, timeout: 20_000, killSignal: 'SIGKILL', encoding: 'utf8', env: {
          HOME: root, TMPDIR: root, TEMP: root, TMP: root, DSH_INSTALL_DIR: cli, DSH_TELEMETRY_DISABLED: '1',
          DSH_HOME: join(root, mode === 'rollback' ? 'backup' : 'live'),
        },
      });
      assert.ifError(child.error);
      assert.equal(child.status, 0, `${mode} failed: ${child.stderr.slice(-1600)}`);
      t.diagnostic(`${mode} passed (${pkg.version})`);
    }
    phase('seed', old);
    cpSync(join(root, 'live'), join(root, 'backup'), { recursive: true });
    phase('migrate', next);
    phase('restart', next);
    phase('rollback', old);
  });
}
