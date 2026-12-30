// Usage: node check-runtime.mjs /path/to/@deepseek-ai/dsh /path/to/profiles/web [deployment.yml]
// For a trusted, already installed Web package set, not arbitrary third-party profiles.
// No package install, no user settings, sessions, credentials, TLS identity or runtime logs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

const read = file => JSON.parse(readFileSync(file, 'utf8'));
const profileDir = home => join(home, '.dsh/profiles/web');
const cpu = 'sensevoice-local';
const vulkan = 'local-voice-input-compat-sensevoice-vulkan';

// Model the local-only registration on Linux without installing an engine or
// ever sending audio. This stand-in exits with failure if inadvertently run.
function provisionRegistration(home) {
  const dir = join(home, '.local/share/dsh-local-ai/voice');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const stub = '#!/bin/sh\nexit 1\n';
  writeFileSync(join(dir, 'recognize'), stub, { flag: 'wx', mode: 0o700 });
  const sha256 = createHash('sha256').update(stub).digest('hex');
  writeFileSync(join(dir, 'acceleration.json'), JSON.stringify({ enabled: true, sha256 }), { flag: 'wx', mode: 0o600 });
}

function check(cli, installed, overlay) {
  assert.equal(basename(installed), 'web');
  assert.equal(read(join(cli, 'package.json')).name, '@deepseek-ai/dsh');
  const parent = realpathSync(tmpdir());
  const home = mkdtempSync(join(parent, 'dsh-offline-'));
  try {
    const copy = profileDir(home);
    mkdirSync(copy, { recursive: true });
    // Rebase relative package symlinks to their actual targets in the checkout.
    copyFileSync(join(installed, 'package.json'), join(copy, 'package.json'));
    cpSync(join(installed, 'node_modules'), join(copy, 'node_modules'), { recursive: true });
    for (const name of Object.keys(read(join(copy, 'package.json')).dependencies)) {
      const manifest = join('node_modules', name, 'package.json');
      assert.equal(read(join(copy, manifest)).name, name);
      assert.deepEqual(readFileSync(join(copy, manifest)), readFileSync(join(installed, manifest)));
    }
    const env = {
      PATH: `${dirname(process.execPath)}:/usr/bin:/bin`, HOME: home, TMPDIR: home,
      XDG_CONFIG_HOME: join(home, '.config'), XDG_CACHE_HOME: join(home, '.cache'),
      XDG_DATA_HOME: join(home, 'data'), XDG_STATE_HOME: join(home, 'state'),
      DSH_HOME: join(home, '.dsh'), DSH_INSTALL_DIR: cli, DSH_TELEMETRY_DISABLED: '1',
      DSH_TELEMETRY_MODE: 'DISABLED', npm_config_offline: 'true', LANG: 'C.UTF-8',
      DSH_CHECK_HMR: process.env.DSH_CHECK_HMR === '1' ? '1' : '0',
    };
    const child = spawnSync(process.execPath, ['--expose-internals', import.meta.filename, '--isolated', ...(overlay ? [overlay] : [])], {
      cwd: home, env, timeout: 60_000, killSignal: 'SIGKILL', encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe', 'pipe'], maxBuffer: 4_000_000,
    });
    // Never echo raw logs (including startup links). Only emit our diagnostic channel.
    const result = child.output?.[3] ?? '';
    if (result) process.stdout.write(result);
    const skipped = /skipping profile bundle|disabling profile|startup failed/i.test(child.stderr ?? '');
    if (child.status !== 0 || !result.includes('PASS ') || skipped) {
      console.error('Web smoke check failed:', child.error?.code ?? child.signal ?? child.status, { skipped });
      process.exitCode = 1;
    }
  } finally {
    assert.equal(realpathSync(home), home);
    assert.equal(dirname(home), parent);
    assert.match(basename(home), /^dsh-offline-[a-zA-Z0-9]{6}$/);
    rmSync(home, { recursive: true, force: true, maxRetries: 3 });
  }
}

// Only in the disposable child. Real listener inheritance is tested by the
// gateway repository. Outside the gateway, the Host owns its transaction guards.
async function checkHmrWrites(ctx, dir) {
  assert.equal(realpathSync(ctx.profileContext.dir), dir);
  assert.equal(realpathSync(ctx.profileContext.home), join(process.cwd(), '.dsh'));
  const id = 'local-remote-web-control';
  const row = () => ctx.configEditor.entries().find(entry => entry.options.id === id);
  assert.equal(row()?.options.name, '@local/dsh-remote-web-control');
  for (const enabled of [false, true]) {
    const result = await ctx.pluginManager.setPluginEnabled(`include:${id}`, enabled);
    assert.equal(result.application, 'applied');
    assert.equal(result.warnings?.length ?? 0, 0);
    assert.equal(result.changed, true);
    const current = (await ctx.pluginManager.listPlugins()).find(item => item.entryId === `include:${id}`);
    assert.equal(current.enabled, enabled);
    assert.equal(current.fiberPhase, enabled ? 'active' : null);
  }
  const before = structuredClone(row().options.config);
  const value = !(before.turnOffDisplay ?? true);
  await ctx.configEditor.edit(row(), current => ({ ...current, turnOffDisplay: value }));
  assert.equal(row().options.config.turnOffDisplay, value);
  await ctx.configEditor.edit(row(), () => before);
  assert.deepEqual(row().options.config, before);
}

async function checkLocalVoice(ctx) {
  const snapshot = ctx.speechToText.snapshot();
  assert.equal(snapshot.selection.providerId, vulkan);
  assert.deepEqual(snapshot.providers.map(p => [p.id, p.location]), [[vulkan, 'host-local']]);
  const audio = new Uint8Array(0);
  for (const providerId of ['deepseek-asr', cpu]) {
    assert.throws(() => ctx.speechToText.resolve({ providerId, audio }));
  }
  assert.equal(ctx.speechToText.resolve({ audio }).provider.info.id, vulkan);
}

async function probe(overlay) {
  const report = text => writeFileSync(3, text + '\n');
  const home = process.cwd();
  assert.match(basename(home), /^dsh-offline-[a-zA-Z0-9]{6}$/);
  assert.equal(process.env.HOME, home);
  assert.equal(process.env.DSH_HOME, join(home, '.dsh'));
  assert.ok(!existsSync(join(home, '.dsh/.credentials.yaml')));
  const dir = profileDir(home);
  const require = createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json'));
  const boot = require('@deepseek-ai/dsh-app-boot');
  const { INSTALL_ANCHOR, runProfile } = require('@deepseek-ai/dsh/profile-boot');
  const version = boot.getDshRuntimeVersion();
  let stage = 'composition', app, ok = false;
  try {
    const profile = boot.loadProfileDirectory('dsh', dir, INSTALL_ANCHOR, { userLayer: false });
    const cfg = read(join(dir, 'package.json'));
    for (const item of profile.skippedBundles) report(`skipped: ${item.packageName}`);
    assert.equal(profile.skippedBundles.length, 0);
    assert.deepEqual(profile.layers.map(l => l.packageName), cfg.dsh.profile.bundles);
    const external = profile.layers.filter(l => Object.hasOwn(cfg.dependencies, l.packageName));
    const entries = boot.composeEntries(profile.layers.map(l => l.patches));
    const speech = entries.find(e => e.id === 'speech-to-text')?.config;
    assert.equal(speech?.defaultProvider, vulkan);
    assert.deepEqual(speech.autoOrder, [vulkan]);
    assert.equal(entries.find(e => e.id === 'local-voice')?.name, '@local/dsh-local-voice');
    for (const id of ['speech-to-text-sensevoice', 'speech-to-text-deepseek']) {
      assert.equal(entries.find(e => e.id === id)?.disabled, true);
    }
    provisionRegistration(home);
    const rows = external.flatMap(l => l.patches.flatMap(p => p.insert ?? []));
    const clients = external.filter(l => read(join(l.packageDir, 'package.json')).dsh?.client).map(l => l.packageName);
    // Do not launch npx, network connectors or a browser. No persistent account is present.
    const fixture = join(home, 'fixture.yml');
    const block = rows.filter(row => row.name === '@deepseek-ai/dsh-mcp-client').map(row => row.id);
    writeFileSync(fixture, JSON.stringify([
      { id: 'web-runtime', config: { openBrowser: false, printUrl: false, surfaceContext: true } },
      ...block.map(id => ({ id, disabled: true })),
    ]));
    stage = 'boot';
    app = await runProfile({ profile: 'web', environment: boot.loadLayeredEnv('dsh'),
      patchFiles: [...(overlay ? [overlay] : []), fixture],
      args: ['--no-open', '--host', '127.0.0.1', '--port', '0'],
    });
    const { ctx } = app;
    stage = 'initial load and HMR';
    // The 0.3 launcher predates profileContext.runtimeVersion.
    assert.equal(ctx.profileContext.runtimeVersion ?? require('./package.json').version, version);
    assert.equal(ctx.profileContext.home, process.env.DSH_HOME);
    await checkLocalVoice(ctx);
    const checkWrites = process.env.DSH_CHECK_HMR === '1';
    const reload = await ctx.hmr.runExclusive(() => ctx.hmr.reconcileProfile());
    await ctx.loader.await();
    assert.equal(reload.pending.length, 0);
    assert.equal(reload.warnings.length, 0);
    assert.equal(reload.restartReason, undefined);
    if (checkWrites) {
      stage = 'post-reload Plugin Manager and Config Editor';
      await checkHmrWrites(ctx, dir);
      await ctx.loader.await();
    }
    stage = 'inventory';
    const inventory = await ctx.pluginManager.listPlugins();
    const active = row => row.enabled && row.fiberPhase === 'active';
    const missing = rows.filter(row => !inventory.some(item => item.entryId === `include:${row.id}` &&
      item.moduleName === row.name && (block.includes(row.id) ? !item.enabled : active(item))));
    const inactive = inventory.filter(row => row.enabled && !active(row));
    for (const row of missing) report(`missing: ${row.id}`);
    for (const row of inactive) report(`inactive: ${row.entryId} (${row.fiberPhase})`);
    assert.equal(missing.length + inactive.length, 0);
    stage = 'client modules';
    const graph = ctx.clientModules.graph();
    const notServed = clients.filter(id => !graph.entries.some(row => row.id === id) || !ctx.clientModules.clientPath(id));
    for (const id of notServed) report(`missing client: ${id}`);
    assert.equal(notServed.length, 0);
    stage = 'local speech';
    await checkLocalVoice(ctx);
    assert.ok(inventory.some(r => r.patchId === 'speech-to-text-sensevoice' && !r.enabled));
    assert.ok(inventory.some(r => r.patchId === 'speech-to-text-deepseek' && !r.enabled));
    stage = 'web services';
    const origin = new URL(ctx.webServer.getOrigin());
    assert.equal(origin.hostname, '127.0.0.1');
    assert.ok(Number(origin.port) > 0);
    const api = ctx.connection.createSharedFetchHandler('/api');
    for (const operation of [api.requestBodyMode, api.fetch, ctx.connection.createPeer,
      ctx.webServer.readResource, ctx.typertGateway.wireStream.open, ctx.typertGateway.wireStream.failure,
      ctx.clientModules.onGraphChanged, ctx.clientModules.onRebuilt]) assert.equal(typeof operation, 'function');
    for (const key of ['credentials', 'workspaceRegistry', 'schedule', 'webServer', 'typertGateway', 'clientModules']) {
      stage = `web service: ${key}`;
      assert.ok(ctx.get(key));
    }
    const providers = ctx.llm.listProviders();
    assert.ok(providers.length > 0);
    const res = await fetch(origin, { redirect: 'manual', signal: AbortSignal.timeout(4000) });
    await res.body?.cancel();
    assert.equal(res.status, 401, 'Web must require login on a fresh profile');
    report(`PASS DSH ${version}: ${profile.layers.length} bundles, ${inventory.filter(active).length} active entries, ` +
      `${rows.length - block.length} external hosts, ${clients.length} external Web modules, ${block.length} MCP entries off for test, ` +
      `HMR clean${checkWrites ? ' (toggle and config writes)' : ''}, local GPU registration fixture only, loopback ${res.status}.`);
    ok = true;
  } catch (error) {
    const code = String(error.code ?? error.name).replace(/[^A-Za-z_0-9]/g, '').slice(0, 60);
    const sites = String(error.stack).match(/(?:[a-z0-9-]+\.)?[cm]?js:\d+:\d+/g) ?? [];
    report(`FAIL ${version} at ${stage}: ${code}, ${sites.slice(0, 3).join(' ')}`);
    process.exitCode = 1;
  } finally {
    if (app) await app.shutdown.shutdown(ok ? 0 : 1);
  }
}

const [cli, profile, extra] = process.argv.slice(2);
if (cli === '--isolated') await probe(profile);
else if (cli && profile) check(realpathSync(cli), realpathSync(profile), extra && realpathSync(extra));
else throw new Error('Expected CLI package directory and a trusted installed Web profile directory.');
