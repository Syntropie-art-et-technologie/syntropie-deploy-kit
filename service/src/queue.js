'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

/**
 * File de tâches persistée en JSON.
 *
 * États d'une tâche :
 * - pending   : en attente d'exécution
 * - running   : en cours d'exécution
 * - succeeded : exécution terminée avec succès (état final)
 * - dead      : échecs répétés au-delà du nombre de reprises autorisé (état final)
 *
 * Reprise après interruption : au chargement, toute tâche restée à l'état
 * « running » revient à l'état « pending ». Le fichier reflète toujours le
 * dernier état cohérent, car chaque transition est écrite avant l'action
 * suivante et l'écriture passe par un fichier temporaire renommé de façon
 * atomique.
 */
class TaskQueue {
  constructor(filePath) {
    this.filePath = filePath;
    this.tasks = [];
    this.load();
  }

  load() {
    if (fs.existsSync(this.filePath)) {
      const raw = fs.readFileSync(this.filePath, 'utf8').trim();
      this.tasks = raw ? JSON.parse(raw).tasks || [] : [];
    } else {
      this.tasks = [];
    }
    let recovered = 0;
    for (const task of this.tasks) {
      if (task.status === 'running') {
        task.status = 'pending';
        task.recoveredAt = new Date().toISOString();
        task.history.push({ event: 'recovered', at: task.recoveredAt });
        recovered += 1;
      }
    }
    if (recovered > 0) this.save();
    return this;
  }

  save() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tmp = `${this.filePath}.tmp-${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify({ tasks: this.tasks }, null, 2) + '\n', 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  enqueue(type, payload = {}, options = {}) {
    const now = new Date().toISOString();
    const task = {
      id: crypto.randomUUID(),
      type,
      payload,
      status: 'pending',
      attempts: 0,
      maxRetries: options.maxRetries ?? 2,
      createdAt: now,
      updatedAt: now,
      result: null,
      lastError: null,
      history: [{ event: 'enqueued', at: now }],
    };
    this.tasks.push(task);
    this.save();
    return task;
  }

  get(id) {
    return this.tasks.find((t) => t.id === id) || null;
  }

  list(status) {
    return status ? this.tasks.filter((t) => t.status === status) : [...this.tasks];
  }

  nextPending() {
    return this.tasks.find((t) => t.status === 'pending') || null;
  }

  markRunning(id) {
    const task = this.#require(id);
    task.status = 'running';
    task.attempts += 1;
    task.updatedAt = new Date().toISOString();
    task.history.push({ event: 'started', at: task.updatedAt, attempt: task.attempts });
    this.save();
    return task;
  }

  markSucceeded(id, result) {
    const task = this.#require(id);
    task.status = 'succeeded';
    task.result = result ?? null;
    task.lastError = null;
    task.updatedAt = new Date().toISOString();
    task.history.push({ event: 'succeeded', at: task.updatedAt, attempt: task.attempts });
    this.save();
    return task;
  }

  /**
   * Enregistre un échec d'exécution. La tâche repasse en « pending » tant
   * que le nombre de reprises autorisé couvre une nouvelle tentative ;
   * au-delà, elle atteint l'état final « dead ».
   */
  markFailedAttempt(id, error) {
    const task = this.#require(id);
    task.lastError = String(error && error.message ? error.message : error);
    task.updatedAt = new Date().toISOString();
    if (task.attempts > task.maxRetries) {
      task.status = 'dead';
      task.history.push({ event: 'dead', at: task.updatedAt, attempt: task.attempts, error: task.lastError });
    } else {
      task.status = 'pending';
      task.history.push({ event: 'retry-scheduled', at: task.updatedAt, attempt: task.attempts, error: task.lastError });
    }
    this.save();
    return task;
  }

  /** Relance explicite d'une tâche en état final d'échec. */
  retry(id) {
    const task = this.#require(id);
    task.status = 'pending';
    task.attempts = 0;
    task.lastError = null;
    task.updatedAt = new Date().toISOString();
    task.history.push({ event: 'requeued', at: task.updatedAt });
    this.save();
    return task;
  }

  #require(id) {
    const task = this.get(id);
    if (!task) throw new Error(`Tâche introuvable : ${id}`);
    return task;
  }
}

module.exports = { TaskQueue };
