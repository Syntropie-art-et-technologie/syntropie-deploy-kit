'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

function walkFiles(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, base, out);
    else if (entry.isFile()) out.push(path.relative(base, full));
  }
  return out;
}

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

/**
 * Vérification d'intégrité d'un dossier : inventaire récursif des fichiers,
 * empreinte SHA-256 de chaque fichier et empreinte agrégée de l'ensemble.
 * Deux exécutions sur un dossier inchangé produisent la même empreinte
 * agrégée ; tout écart signale une modification du contenu livré.
 */
async function integrityCheck(payload) {
  const directory = payload.directory;
  if (!directory || !fs.existsSync(directory)) {
    throw new Error(`Dossier à vérifier introuvable : ${directory}`);
  }
  const files = walkFiles(directory);
  const aggregate = crypto.createHash('sha256');
  let totalBytes = 0;
  const details = files.map((rel) => {
    const full = path.join(directory, rel);
    const digest = sha256File(full);
    const size = fs.statSync(full).size;
    totalBytes += size;
    aggregate.update(rel + '\0' + digest + '\n');
    return { path: rel, sha256: digest, bytes: size };
  });
  return { directory, files: files.length, totalBytes, digest: aggregate.digest('hex'), details };
}

/**
 * Sauvegarde horodatée fictive : produit un manifeste de sauvegarde daté
 * décrivant le périmètre demandé. La tâche illustre la mécanique de
 * sauvegarde du service ; le raccordement à un stockage réel se configure
 * par mission, dans le périmètre du service contracté.
 */
async function fictiveBackup(payload) {
  const destination = payload.destination;
  if (!destination) throw new Error('Destination de sauvegarde requise.');
  fs.mkdirSync(destination, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = path.join(destination, `sauvegarde-fictive-${stamp}.json`);
  const manifest = {
    kind: 'sauvegarde-fictive',
    createdAt: new Date().toISOString(),
    label: payload.label || 'sauvegarde',
    source: payload.source || null,
    note: 'Manifeste fictif produit par le kit de démonstration.',
  };
  fs.writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return { file, bytes: fs.statSync(file).size };
}

/** Tâche d'échec simulé : exerce la mécanique de reprises bornées. */
async function simulatedFailure() {
  throw new Error('Échec simulé pour la démonstration des reprises.');
}

const handlers = {
  'integrity-check': integrityCheck,
  'fictive-backup': fictiveBackup,
  'simulated-failure': simulatedFailure,
};

module.exports = { handlers, integrityCheck, fictiveBackup, walkFiles };
