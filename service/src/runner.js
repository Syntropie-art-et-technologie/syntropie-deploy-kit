'use strict';

const path = require('node:path');
const crypto = require('node:crypto');
const { JsonlLogger } = require('./logger');

/**
 * Exécution séquentielle de la file : les tâches partent dans l'ordre
 * d'arrivée, une à la fois. Chaque tentative produit son propre journal
 * JSONL dans le dossier des journaux. Un échec renvoie la tâche en file
 * dans la limite de ses reprises ; l'état final reste explicite dans la
 * file persistée (succeeded ou dead).
 */
async function runQueue({ queue, handlers, logDir }) {
  const summary = { succeeded: 0, dead: 0, executions: 0 };
  let task;
  while ((task = queue.nextPending()) !== null) {
    const handler = handlers[task.type];
    queue.markRunning(task.id);
    const runId = crypto.randomUUID();
    const logger = new JsonlLogger(path.join(logDir, `run-${task.id}-attempt-${task.attempts}.jsonl`));
    logger.log({ runId, taskId: task.id, type: task.type, event: 'started', attempt: task.attempts });
    summary.executions += 1;
    try {
      if (!handler) throw new Error(`Type de tâche inconnu : ${task.type}`);
      const result = await handler(task.payload || {});
      queue.markSucceeded(task.id, result);
      logger.log({ runId, taskId: task.id, type: task.type, event: 'succeeded', attempt: task.attempts, result });
      summary.succeeded += 1;
    } catch (error) {
      const updated = queue.markFailedAttempt(task.id, error);
      logger.log({
        runId,
        taskId: task.id,
        type: task.type,
        event: updated.status === 'dead' ? 'dead' : 'failed-attempt',
        attempt: task.attempts,
        error: String(error && error.message ? error.message : error),
      });
      if (updated.status === 'dead') summary.dead += 1;
    }
  }
  return summary;
}

module.exports = { runQueue };
