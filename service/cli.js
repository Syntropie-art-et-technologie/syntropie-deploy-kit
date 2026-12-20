#!/usr/bin/env node
'use strict';

/**
 * Interface en ligne de commande du service d'automatisation Syntropie.
 *
 * Usage :
 *   node service/cli.js add <type> [payload JSON] [--max-retries N]
 *   node service/cli.js list [statut]
 *   node service/cli.js run
 *   node service/cli.js retry <id>
 *
 * Les données vivent dans le dossier désigné par DEPLOY_KIT_DATA
 * (défaut : ./data) : queue.json pour la file persistée, logs/ pour les
 * journaux JSONL de chaque exécution.
 */

const path = require('node:path');
const { TaskQueue } = require('./src/queue');
const { runQueue } = require('./src/runner');
const { handlers } = require('./src/handlers');

const dataDir = process.env.DEPLOY_KIT_DATA || path.join(process.cwd(), 'data');
const queueFile = path.join(dataDir, 'queue.json');
const logDir = path.join(dataDir, 'logs');

function usage() {
  console.log(`Commandes :
  add <type> [payload JSON] [--max-retries N]   Ajouter une tâche (types : ${Object.keys(handlers).join(', ')})
  list [statut]                                 Lister les tâches, filtrées par statut si précisé
  run                                           Exécuter la file séquentiellement
  retry <id>                                    Relancer une tâche en échec final`);
}

async function main(argv) {
  const [command, ...rest] = argv;
  const queue = new TaskQueue(queueFile);

  if (command === 'add') {
    const [type, payloadRaw, ...flags] = rest;
    if (!type) { usage(); process.exitCode = 1; return; }
    const payload = payloadRaw && !payloadRaw.startsWith('--') ? JSON.parse(payloadRaw) : {};
    const idx = flags.indexOf('--max-retries');
    const options = idx >= 0 ? { maxRetries: Number(flags[idx + 1]) } : {};
    const task = queue.enqueue(type, payload, options);
    console.log(JSON.stringify({ id: task.id, type: task.type, status: task.status }, null, 2));
    return;
  }

  if (command === 'list') {
    const tasks = queue.list(rest[0]);
    for (const t of tasks) {
      console.log(`${t.id}  ${t.status.padEnd(10)}  ${t.type}  tentatives=${t.attempts}/${t.maxRetries + 1}`);
    }
    console.log(`${tasks.length} tâche(s).`);
    return;
  }

  if (command === 'run') {
    const summary = await runQueue({ queue, handlers, logDir });
    console.log(JSON.stringify(summary));
    return;
  }

  if (command === 'retry') {
    const task = queue.retry(rest[0]);
    console.log(JSON.stringify({ id: task.id, status: task.status }, null, 2));
    return;
  }

  usage();
  process.exitCode = command ? 1 : 0;
}

main(process.argv.slice(2)).catch((error) => {
  console.error(`Erreur : ${error.message}`);
  process.exitCode = 1;
});
