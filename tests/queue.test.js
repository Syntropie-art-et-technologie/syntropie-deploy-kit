'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { TaskQueue } = require('../service/src/queue');
const { runQueue } = require('../service/src/runner');

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'deploy-kit-'));
}

test('file de tâches : ordre FIFO des exécutions', async () => {
  const dir = tmpDir();
  const queue = new TaskQueue(path.join(dir, 'queue.json'));
  const order = [];
  const handlers = {
    record: async (payload) => { order.push(payload.n); return { n: payload.n }; },
  };
  queue.enqueue('record', { n: 1 });
  queue.enqueue('record', { n: 2 });
  queue.enqueue('record', { n: 3 });
  const summary = await runQueue({ queue, handlers, logDir: path.join(dir, 'logs') });
  assert.deepEqual(order, [1, 2, 3]);
  assert.equal(summary.succeeded, 3);
  assert.ok(queue.list().every((t) => t.status === 'succeeded'));
});

test('file de tâches : persistance entre deux instances', () => {
  const dir = tmpDir();
  const file = path.join(dir, 'queue.json');
  const first = new TaskQueue(file);
  const task = first.enqueue('integrity-check', { directory: '.' });
  const second = new TaskQueue(file);
  assert.equal(second.list().length, 1);
  assert.equal(second.get(task.id).type, 'integrity-check');
  assert.equal(second.get(task.id).status, 'pending');
});

test('reprise après interruption : une tâche running revient en pending', async () => {
  const dir = tmpDir();
  const file = path.join(dir, 'queue.json');
  const queue = new TaskQueue(file);
  const task = queue.enqueue('record', { n: 7 });
  queue.markRunning(task.id); // simule un processus interrompu en pleine exécution
  assert.equal(queue.get(task.id).status, 'running');

  const reloaded = new TaskQueue(file); // redémarrage du service
  assert.equal(reloaded.get(task.id).status, 'pending');
  assert.equal(reloaded.get(task.id).attempts, 1);
  assert.ok(reloaded.get(task.id).history.some((h) => h.event === 'recovered'));

  const seen = [];
  await runQueue({
    queue: reloaded,
    handlers: { record: async (p) => { seen.push(p.n); return {}; } },
    logDir: path.join(dir, 'logs'),
  });
  assert.deepEqual(seen, [7]);
  assert.equal(reloaded.get(task.id).status, 'succeeded');
});

test('retries bornés : état final dead après épuisement des reprises', async () => {
  const dir = tmpDir();
  const queue = new TaskQueue(path.join(dir, 'queue.json'));
  const task = queue.enqueue('always-fails', {}, { maxRetries: 1 });
  let calls = 0;
  const summary = await runQueue({
    queue,
    handlers: { 'always-fails': async () => { calls += 1; throw new Error('panne simulée'); } },
    logDir: path.join(dir, 'logs'),
  });
  assert.equal(calls, 2); // tentative initiale + 1 reprise
  assert.equal(summary.dead, 1);
  const final = queue.get(task.id);
  assert.equal(final.status, 'dead');
  assert.match(final.lastError, /panne simulée/);
});

test('relance explicite : une tâche dead repart et peut réussir', async () => {
  const dir = tmpDir();
  const queue = new TaskQueue(path.join(dir, 'queue.json'));
  const task = queue.enqueue('flaky', {}, { maxRetries: 0 });
  await runQueue({
    queue,
    handlers: { flaky: async () => { throw new Error('panne'); } },
    logDir: path.join(dir, 'logs'),
  });
  assert.equal(queue.get(task.id).status, 'dead');
  queue.retry(task.id);
  assert.equal(queue.get(task.id).status, 'pending');
  assert.equal(queue.get(task.id).attempts, 0);
  await runQueue({
    queue,
    handlers: { flaky: async () => ({ ok: true }) },
    logDir: path.join(dir, 'logs'),
  });
  assert.equal(queue.get(task.id).status, 'succeeded');
});

test('tâches d\u2019exemple : intégrité stable et sauvegarde horodatée', async () => {
  const dir = tmpDir();
  const watched = path.join(dir, 'dossier');
  fs.mkdirSync(watched);
  fs.writeFileSync(path.join(watched, 'a.txt'), 'contenu A');
  fs.writeFileSync(path.join(watched, 'b.txt'), 'contenu B');
  const { handlers } = require('../service/src/handlers');
  const first = await handlers['integrity-check']({ directory: watched });
  const second = await handlers['integrity-check']({ directory: watched });
  assert.equal(first.files, 2);
  assert.equal(first.digest, second.digest);
  const backup = await handlers['fictive-backup']({ destination: path.join(dir, 'backups'), label: 'test' });
  assert.ok(fs.existsSync(backup.file));
  assert.match(path.basename(backup.file), /^sauvegarde-fictive-.*\.json$/);
});
