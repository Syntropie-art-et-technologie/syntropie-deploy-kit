'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { JsonlLogger } = require('../service/src/logger');
const { TaskQueue } = require('../service/src/queue');
const { runQueue } = require('../service/src/runner');

test('journalisation : chaque ligne du journal est un JSON valide et complet', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deploy-kit-log-'));
  const queue = new TaskQueue(path.join(dir, 'queue.json'));
  queue.enqueue('ok', {});
  const logDir = path.join(dir, 'logs');
  await runQueue({ queue, handlers: { ok: async () => ({ done: true }) }, logDir });

  const files = fs.readdirSync(logDir).filter((f) => f.endsWith('.jsonl'));
  assert.equal(files.length, 1);
  const entries = JsonlLogger.read(path.join(logDir, files[0]));
  assert.deepEqual(entries.map((e) => e.event), ['started', 'succeeded']);
  for (const entry of entries) {
    assert.ok(entry.ts && !Number.isNaN(Date.parse(entry.ts)), 'horodatage ISO présent');
    assert.ok(entry.runId, 'runId présent');
    assert.ok(entry.taskId, 'taskId présent');
  }
});

test('journalisation : écriture directe et relecture', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deploy-kit-log-'));
  const file = path.join(dir, 'run.jsonl');
  const logger = new JsonlLogger(file);
  logger.log({ runId: 'r1', taskId: 't1', event: 'started' });
  logger.log({ runId: 'r1', taskId: 't1', event: 'succeeded' });
  const raw = fs.readFileSync(file, 'utf8').trim().split('\n');
  assert.equal(raw.length, 2);
  for (const line of raw) assert.doesNotThrow(() => JSON.parse(line));
  assert.equal(JsonlLogger.read(file).length, 2);
});
