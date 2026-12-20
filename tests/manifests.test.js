'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { parseYaml } = require('./helpers/mini-yaml');

const root = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

test('docker-compose : services du kit et de l\u2019outil fictif, champs requis', () => {
  const compose = parseYaml(read('docker-compose.yml'));
  assert.ok(compose.services, 'clé services présente');
  assert.ok(compose.services['deploy-kit'], 'service deploy-kit présent');
  assert.equal(compose.services['deploy-kit'].build, '.');
  assert.ok(compose.services['outil-syntropie'], 'service outil fictif présent');
  assert.ok(Array.isArray(compose.volumes) || typeof compose.volumes === 'object');
});

test('kubernetes Deployment : champs requis du service', () => {
  const doc = parseYaml(read('k8s/deployment.yaml'));
  assert.equal(doc.apiVersion, 'apps/v1');
  assert.equal(doc.kind, 'Deployment');
  assert.equal(doc.metadata.name, 'syntropie-deploy-kit');
  assert.equal(doc.spec.template.spec.containers[0].name, 'deploy-kit');
  assert.ok(doc.spec.template.spec.containers[0].image.includes('syntropie-deploy-kit'));
  assert.ok(doc.spec.selector.matchLabels.app);
  assert.equal(doc.spec.template.metadata.labels.app, doc.spec.selector.matchLabels.app);
});

test('kubernetes Service : exposition du service', () => {
  const doc = parseYaml(read('k8s/service.yaml'));
  assert.equal(doc.kind, 'Service');
  assert.equal(doc.metadata.name, 'syntropie-deploy-kit');
  assert.equal(doc.spec.ports[0].port, 8080);
  assert.equal(doc.spec.selector.app, 'syntropie-deploy-kit');
});

test('kubernetes ConfigMap : configuration du service', () => {
  const doc = parseYaml(read('k8s/configmap.yaml'));
  assert.equal(doc.kind, 'ConfigMap');
  assert.equal(doc.metadata.name, 'syntropie-deploy-kit-config');
  assert.ok(doc.data.DEPLOY_KIT_DATA);
  assert.ok(doc.data.DEPLOY_KIT_LOG_LEVEL);
});

test('modèle GitHub Actions : test et build d\u2019image présents', () => {
  const raw = read('templates/github-actions/test-and-build.yml');
  const doc = parseYaml(raw);
  assert.ok(doc.jobs.test, 'job test présent');
  assert.ok(doc.jobs['build-image'], 'job build-image présent');
  assert.match(raw, /node-version:\s*24/);
  assert.match(raw, /docker build/);
});

test('Dockerfile : base Node 24 et commande de démarrage', () => {
  const raw = read('Dockerfile');
  assert.match(raw, /^FROM node:24-alpine/m);
  assert.match(raw, /CMD \["node", "service\/cli\.js", "run"\]/);
});
