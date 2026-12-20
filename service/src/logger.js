'use strict';

const fs = require('node:fs');
const path = require('node:path');

/**
 * Journal structuré JSONL : une ligne JSON par événement, un fichier par
 * exécution. Chaque ligne porte un horodatage ISO 8601, l'identifiant de
 * l'exécution (runId), l'identifiant de la tâche et le nom de l'événement.
 * Le format se relit ligne par ligne avec JSON.parse et alimente les
 * contrôles d'intégrité et les rapports de maintenance.
 */
class JsonlLogger {
  constructor(filePath) {
    this.filePath = filePath;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
  }

  log(entry) {
    const line = JSON.stringify({ ts: new Date().toISOString(), ...entry });
    fs.appendFileSync(this.filePath, line + '\n', 'utf8');
    return line;
  }

  static read(filePath) {
    return fs
      .readFileSync(filePath, 'utf8')
      .split('\n')
      .filter((l) => l.trim().length > 0)
      .map((l) => JSON.parse(l));
  }
}

module.exports = { JsonlLogger };
