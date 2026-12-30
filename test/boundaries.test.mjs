import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempDisposableSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { checkBoundaries } from '../scripts/check-boundaries.mjs';

// All fixtures are synthetic. Neither this suite nor the scanner loads a bundle.
function fixture(t) {
  const temp = mkdtempDisposableSync(join(tmpdir(), 'dsh-boundaries-'));
  t.after(() => temp.remove());
  const path = file => join(temp.path, file);
  function put(file, value) {
    mkdirSync(dirname(path(file)), { recursive: true });
    writeFileSync(path(file), typeof value === 'string' ? value : JSON.stringify(value));
  }
  put('default.xml', `<manifest>
    <project name="alpha" groups="plugins,host"/>
    <project groups='host, plugins' name='dsh-remote-web-control' path='nested'/>
    <project name="dsh-plugin-subscriptions" groups="plugins" />
    <!-- <project name="absent" groups="plugins"/> -->
    <project name="other" groups="android,not-plugins"/>
  </manifest>`);
  const patch = name => `- insert:\n    - id: local-${name}\n      name: '@local/${name}'\n`;
  function bundle(dir, name) {
    const pkg = {
      name, type: 'module', exports: { '.': { default: './index.js' } },
      files: ['index.js', 'cordis.patch.yml'], dsh: { bundle: { patch: './cordis.patch.yml' } },
    };
    put(`${dir}/package.json`, pkg);
    put(`${dir}/cordis.patch.yml`, name.startsWith('@local/') ? patch(name.slice(7)) :
      `- insert:\n    - id: llm-subscriptions\n      name: ${name}\n`);
    put(`${dir}/index.js`, `throw Error('Must never run');`);
    return pkg;
  }
  const pkg = bundle('alpha', '@local/a');
  put('nested/package.json', { name: 'delivery', dependencies: { '@local/web': 'link:./plugin' } });
  bundle('nested/plugin', '@local/web');
  put('nested/plugin/index.js', `if (window.__DSH_REMOTE_WEB__) fetch('/remote-web-control/control');`);
  bundle('dsh-plugin-subscriptions', 'dsh-plugin-subscriptions');
  put('dsh-plugin-subscriptions/index.js', `adapter.selectedOptions('~account:test');`);
  const run = () => checkBoundaries(temp.path, path('default.xml'));
  return { put, run, pkg, path };
}

test('discovers plugin group and nested packages, accepts public DSH APIs, globs and config-only rows', t => {
  const { put, run, pkg } = fixture(t);
  pkg.exports['./client'] = './client.js';
  pkg.exports['./locale/*.json'] = './locale/*.json';
  pkg.files.push('client.js', 'lib', 'locale/**/*.json');
  pkg.dsh.client = { inject: ['@deepseek-ai/dsh-client-locale'] };
  put('alpha/package.json', pkg);
  put('alpha/index.js', `import './lib/cycle.js'; import '@deepseek-ai/dsh-web';`);
  put('alpha/lib/cycle.js', `import '../index.js'; import 'node:fs';`);
  put('alpha/client.js', `window.__ModuleLoader__.load({id: '@local/a', factory: () => require('react')});`);
  put('alpha/locale/en.json', {});
  put('alpha/test/valid.test.mjs', `import '../index.js'; import '@local/a'; assert.equal(route, '~account:fake');`);
  put('alpha/node_modules/junk/index.js', `import '@local/web';`);
  put('alpha/cordis.patch.yml', `- id: speech-to-text\n  name: '@deepseek-ai/dsh-experimental-speech-to-text'\n  config: {}\n- insert:\n    - id: local-a\n      name: '@deepseek-ai/dsh-mcp-client'`);
  assert.deepEqual(run(), { projects: 3, issues: [] });
  delete pkg.exports['.'];
  put('alpha/package.json', pkg);
  assert.deepEqual(run().issues, []);
});

test('accepts new DSH hosts without a version allowlist or restrictive fallback peers', t => {
  const { put, run, pkg } = fixture(t);
  pkg.engines = { node: '>=20' };
  pkg.devDependencies = { '@deepseek-ai/dsh-tools': '0.2.0' };
  pkg.peerDependencies = { '@deepseek-ai/dsh-llm': '*', '@deepseek-ai/cordis': '^4' };
  put('alpha/package.json', pkg);
  assert.deepEqual(run().issues, []);
  pkg.engines.dsh = '0.4.0';
  put('alpha/package.json', pkg);
  assert.match(run().issues.join('\n'), /compat: omit engines\.dsh/);
  delete pkg.engines.dsh;
  pkg.peerDependencies['@deepseek-ai/dsh-llm'] = '^0.4.0';
  pkg.peerDependencies['@deepseek-ai/dsh'] = '0.4.0';
  put('alpha/package.json', pkg);
  assert.equal(run().issues.filter(issue => issue.includes('peer must not gate')).length, 2);
});

test('does not turn comments, text, test fakes, public ids or OS data paths into edges', t => {
  const { put, run } = fixture(t);
  put('alpha/index.js', `// from '@local/web'; window.__DSH_REMOTE_WEB__
    /* import '../../nested/index.js'; adapter.selectedOptions */
    const explanation = "do not use require('@local/web') or subscriptions-auth.status";
    const help = 'do not import from dsh-plugin-subscriptions'; const label = 'local-web';
    const route = '/api/nested/models';
    const state = ['present', 'compaction', 'working-directory'];
    readFile('/proc/meminfo'); ctx.configEditor.edit(ctx.fiber.entry, update);
    const x = item.split(separator).join('/');`);
  put('alpha/test/fake.test.ts', `window.__DSH_REMOTE_WEB__ = true; stub('subscriptions-auth.status');`);
  put('alpha/tests/example.mjs', `assert.ok(id.startsWith('~pool:')); button.locator('../..');`);
  put('alpha/README.md', `import '@local/web';`);
  assert.deepEqual(run().issues, []);
});

test('detects imports and file references in source, generated code, scripts and tests', t => {
  const { put, run } = fixture(t);
  const cases = {
    'src/main.ts': `import type { Foo } from '@local/web/sub';`,
    'lib/out.js': `export { apply } from '../../nested/plugin/index.js';`,
    'build.mjs': `await readFile(new URL('../nested/plugin/client.js', import.meta.url));`,
    'src/other.jsx': `import /* webpackHints */ ('dsh-plugin-subscriptions/lib/index.js');`,
    'test/bad.test.cjs': `const bad = require.resolve('@local/web');`,
    'test/load.mjs': `const bad = createRequire(import.meta.url)('@local/web');`,
    'test/other.mjs': `import '../../outside/index.js';`,
    'test/module.tsx': 'import(`@local/web/${section}`);',
    'scripts/pkg.sh': 'node ../../nested/plugin/index.js',
    'win.cjs': String.raw`require('..\\nested\\plugin\\index.js');`,
    'src/build.mjs': `readFile(path.join(root, '..', 'nested', 'plugin', 'client.js'));`,
    'tsconfig.build.json': { extends: '../nested/tsconfig.json' },
    'pnpm-lock.yaml': '  version: link:../nested/plugin',
  };
  for (const [file, text] of Object.entries(cases)) put(`alpha/${file}`, text);
  const { issues } = run();
  for (const file of Object.keys(cases)) assert.ok(issues.some(issue => issue.startsWith(`alpha/${file}:`)), file);
});

test('checks declarations in both manifests, including aliases, dev tools and scripts', t => {
  const { put, run, pkg } = fixture(t);
  const keys = {
    dependencies: { alias: 'npm:@local/web@1' },
    peerDependencies: { 'dsh-plugin-subscriptions': '^1' },
    devDependencies: { helper: 'file:../unknown' },
    optionalDependencies: { '@local/other': '1' },
    bundledDependencies: ['@local/web'],
    resolutions: { helper: 'link:../nested/plugin' },
    overrides: { helper: { '@local/web': '2' } },
    imports: { '#other': '@local/web/internal' },
    workspaces: ['../*'],
  };
  pkg.dsh.client = { inject: ['@local/web'] };
  put('alpha/package.json', { ...pkg, ...keys, scripts: { build: 'node ../nested/run.js' } });
  put('nested/package.json', { name: 'delivery', devDependencies: { '@local/a': '1' } });
  const result = run().issues.join('\n');
  for (const key of Object.keys(keys)) assert.ok(result.includes(` in ${key}`), key);
  assert.match(result, /nested\/package.json: dependency:/);
  assert.match(result, /client: foreign/);
  assert.match(result, /script: cross-repository/);
});

test('guards direct, computed and RPC private surfaces only outside the owner', t => {
  const { put, run } = fixture(t);
  const cases = [
    `ctx.llm?.adapters.get('antigravity');`, `Object.defineProperty(adapter, 'selectedOptions', {});`,
    `ctx.llm['adapters'].get(provider);`, `function hasSpeed(id) { return /^~speed:/.test(id) }`,
    `if (window.__DSH_REMOTE_WEB__) render();`, `factory('remote-web-control.directoryPicker');`,
    `rpc.call('/api', 'subscriptions-auth.status');`, `fetch('/api/subscriptions-api-keys.list');`,
    `fetch('remote-web-control/control');`, `if (id.startsWith('~account:')) decode(id);`,
    `const prefix = /^~pool:/;`, `check(source?.recipientSessionId);`,
    `fetch('/api/local-chat-run/idle');`, `headers.get('X-DSH-Chat-Terminal');`, `headers.get('x-dsh-chat-session');`,
    `read('dsh-memory.workspace');`, `fetch('api/local-system-monitor');`, `fetch('/api/local-host-browser');`,
  ];
  cases.forEach((source, i) => put(`alpha/src/example-${i}.js`, source));
  const { issues } = run();
  cases.forEach((_, i) => assert.ok(issues.some(issue => issue.startsWith(`alpha/src/example-${i}.js:1: private:`)), `case ${i}`));
});

test('rejects disabling another row even by id only and writing its config at runtime', t => {
  const { put, run } = fixture(t);
  put('alpha/cordis.patch.yml', `- id: local-web\n  disabled: true\n- insert:\n    - id: other\n      name: '@local/web/sub'\n- id: llm-subscriptions\n  config: {}\n`);
  put('alpha/index.js', `ctx.configEditor.edit('local-web', update);\nsetPlugin({ id: 'llm-subscriptions', enabled: false });\nwriteFile(join(profile, 'cordis.patch.yml'), text);`);
  const result = run().issues.join('\n');
  for (const line of [1, 5, 6]) assert.ok(result.includes(`cordis.patch.yml:${line}: patch:`));
  for (const line of [1, 2, 3]) assert.ok(result.includes(`index.js:${line}: config:`));
});

test('a package can only self-reference its real exports and must not claim another patch id', t => {
  const { put, run } = fixture(t);
  put('alpha/cordis.patch.yml', `- insert:\n    - name: '@local/a/private'\n      id: local-web`);
  put('alpha/index.js', `import '@local/a/internal';`);
  const result = run().issues.join('\n');
  assert.match(result, /duplicate row id/);
  assert.match(result, /patch references unexported module/);
  assert.match(result, /self-reference to unexported module/);
});

test('checks install root, conditional exports, patch, files, runtime graph and helper assets', t => {
  const { put, run, pkg } = fixture(t);
  pkg.exports['./feature'] = { import: './missing.js', require: '../other.cjs' };
  pkg.exports['./locale/*.json'] = './locale/*.json';
  pkg.files = ['index.js', 'lib/*.js'];
  pkg.devDependencies = { unshipped: '1' };
  pkg.dsh.client = { platform: 'web' };
  put('alpha/package.json', pkg);
  put('alpha/index.js', `import './lib/dep.js';`);
  put('alpha/lib/dep.js', `import 'unshipped';\nnew URL('helper.py', import.meta.url);\nimport './missing.js';`);
  put('alpha/lib/helper.py', '');
  put('nested/plugin/index.js', `import '../build.mjs';`);
  put('nested/build.mjs', '');
  const result = run().issues.join('\n');
  for (const issue of ['missing client export', 'empty export pattern', 'expected package-relative target',
    'alpha/package.json: publish: target omitted', 'dep.js:1: publish: undeclared', 'dep.js:2: publish: target omitted',
    'dep.js:3: publish: missing', 'nested/plugin/index.js:1: publish: missing']) assert.ok(result.includes(issue), issue);
});

test('fails closed on ambiguous, missing and escaping roots; never logs source text', t => {
  const { put, run, path, pkg } = fixture(t);
  put('alpha/package.json', '{"invalid":"DO_NOT_LOG",');
  put('nested/package.json', pkg);
  if (process.platform !== 'win32') symlinkSync(path('alpha'), path('dsh-plugin-subscriptions/link'));
  const result = run().issues.join('\n');
  assert.match(result, /alpha\/package.json: manifest:/);
  assert.match(result, /nested\/package.json: manifest:/);
  if (process.platform !== 'win32') assert.match(result, /symlink:/);
  assert.doesNotMatch(result, /DO_NOT_LOG/);
  put('default.xml', '<project name="missing" groups="plugins"/>');
  assert.match(run().issues.join('\n'), /missing\/package.json/);
  for (const text of ['<manifest/>', '<project name="bad" path="../escape" groups="plugins"/>']) {
    put('default.xml', text);
    assert.throws(run);
  }
});
