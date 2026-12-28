// Exercise the CLI's actual Cordis queue without booting a profile or touching user settings.
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';

const cli = process.env.DSH_INSTALL_DIR;
const options = { skip: !cli && 'Set DSH_INSTALL_DIR to the CLI package directory', timeout: 10_000 };

async function mount(t) {
  const require = createRequire(join(cli, 'package.json'));
  assert.equal(require('./package.json').name, '@deepseek-ai/dsh');
  const { Context } = require('@deepseek-ai/cordis');
  const ctx = new Context();
  t.after(() => ctx.fiber.dispose());
  for (const [name, config] of [
    ['cordis-plugin-timer', {}], ['cordis-plugin-loader', { baseUrl: import.meta.url }],
    ['dsh-hmr', { base: new URL('.', import.meta.url).href, root: [] }],
  ]) {
    const fiber = ctx.plugin(require(`@deepseek-ai/${name}`).default, config);
    await fiber;
    if (fiber.error) throw fiber.error;
  }
  assert.ok(ctx.get('hmr'));
  return ctx.hmr;
}

test('only the active operation may reconcile; true nesting still rejects after an await', options, async t => {
  const hmr = await mount(t);
  let entered = false;
  const fromReload = await hmr.runExclusive(async () => {
    await setImmediate();
    await assert.rejects(hmr.runExclusive(async () => { entered = true; }), /transactions cannot be nested/);
    // No profile is mounted. The transaction guard must pass before the missing-profile check.
    await assert.rejects(hmr.reconcileProfile(), /requires profileContext/);
    return AsyncLocalStorage.snapshot();
  });
  assert.equal(entered, false);
  await assert.rejects(fromReload(() => hmr.reconcileProfile()), /must run inside runExclusive/);
  assert.equal(await fromReload(() => hmr.runExclusive(async () => 42)), 42);
});

test('callbacks captured before a throw or rejection can submit a fresh operation', options, async t => {
  const hmr = await mount(t);
  for (const asyncFailure of [false, true]) {
    let callback;
    const error = new Error('expected operation failure');
    await assert.rejects(hmr.runExclusive(() => {
      callback = AsyncLocalStorage.bind(() => hmr.runExclusive(async () => 'recovered'));
      if (asyncFailure) return Promise.reject(error);
      throw error;
    }), e => e === error);
    assert.equal(await callback(), 'recovered');
  }
});

test('an independent event source may queue during activation without clearing the caller', options, async t => {
  const hmr = await mount(t);
  const request = new AsyncLocalStorage();
  const order = [];
  let queued;
  await request.run('owner', () => hmr.runExclusive(async () => {
    const event = hmr.withoutTransaction(() => AsyncLocalStorage.snapshot());
    queued = event(() => hmr.runExclusive(async () => {
      assert.equal(request.getStore(), 'owner');
      order.push('event');
    }));
    await assert.rejects(hmr.runExclusive(async () => {}), /transactions cannot be nested/);
    order.push('ready');
  }));
  await queued;
  assert.deepEqual(order, ['ready', 'event']);
});

test('a stale listener queues behind a different active transaction and retains FIFO order', options, async t => {
  const hmr = await mount(t);
  const listener = await hmr.runExclusive(async () => AsyncLocalStorage.snapshot());
  const started = Promise.withResolvers(), release = Promise.withResolvers();
  const order = [];
  const first = hmr.runExclusive(async () => {
    started.resolve();
    await release.promise;
    order.push(1);
    throw new Error('first failed');
  });
  await started.promise;
  const second = listener(() => hmr.runExclusive(async () => { await setImmediate(); order.push(2); }));
  const third = hmr.runExclusive(async () => { order.push(3); });
  const done = Promise.allSettled([first, second, third]);
  try {
    await setImmediate();
    assert.deepEqual(order, []);
    await assert.rejects(listener(() => hmr.reconcileProfile()), /must run inside runExclusive/);
  } finally {
    release.resolve();
    await done;
  }
  await assert.rejects(first, /first failed/);
  await second;
  await third;
  assert.deepEqual(order, [1, 2, 3]);
});
