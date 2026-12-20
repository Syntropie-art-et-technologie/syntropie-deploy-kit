# syntropie-deploy-kit — Syntropie

*Un outil de [Syntropie](https://syntropie.netlify.app), agence de production et d'ingénierie culturelle — Paris.*
*Contact : syntropie.art@gmail.com · GitHub : [Syntropie-art-et-technologie](https://github.com/Syntropie-art-et-technologie)*

---

## Le problème

Un outil livré à une structure cliente vit après la livraison : mises à jour, sauvegardes, contrôles d'intégrité, reprises après incident. Sans outillage dédié, chaque opération de maintenance se rejoue à la main, avec des gestes variables d'une intervention à l'autre et une trace difficile à reconstruire. Le déploiement initial souffre du même écart : une installation artisanale se reproduit mal chez le client suivant.

## La promesse

**Chaque déploiement et chaque opération de maintenance deviennent une tâche tracée, vérifiable et rejouable.**

Le kit de déploiement et d'automatisation de production de Syntropie livre et maintient les outils Syntropie chez les clients — Dossier Express, document-workflow et les outils des missions d'industrialisation :

1. **File de tâches persistée** — les opérations (déploiement, sauvegarde, contrôle d'intégrité) entrent dans une file JSON durable, exécutée séquentiellement.
2. **Journal structuré par exécution** — chaque tentative produit un journal JSONL horodaté, relisible ligne par ligne.
3. **Reprise après interruption** — une tâche interrompue en cours repart à l'état cohérent enregistré dans la file.
4. **Retries bornés, état final explicite** — chaque tâche se termine en `succeeded` ou en `dead`, avec relance explicite possible.
5. **Conteneurs et orchestration fournis** — Dockerfile, exemple docker-compose et manifests Kubernetes commentés accompagnent le service.

## Fonctionnement

Le service (dossier `service/`) repose sur la bibliothèque standard de Node.js 24 :

- `service/src/queue.js` — file de tâches persistée en JSON, écriture atomique à chaque transition d'état.
- `service/src/runner.js` — exécution séquentielle dans l'ordre d'arrivée, un journal JSONL par tentative.
- `service/src/logger.js` — journalisation structurée : horodatage ISO 8601, identifiant d'exécution, identifiant de tâche, événement.
- `service/src/handlers.js` — tâches d'exemple : vérification d'intégrité d'un dossier (inventaire récursif et empreintes SHA-256) et sauvegarde horodatée fictive produisant un manifeste daté.
- `service/cli.js` — interface en ligne de commande : ajouter une tâche, lister la file, exécuter, relancer.

Les conventions de fiabilité des données traversent le service : chaque exécution est tracée, chaque résultat est vérifiable (l'empreinte agrégée d'un dossier inchangé reste identique d'une exécution à l'autre) et chaque tâche est rejouable depuis la file.

## Architecture — trois compétences

Le projet articule trois couches, chacune attribuée à une compétence :

- **Production et déploiement** — couche attribuée à **Rômulo Tone**, full-stack senior : Docker, Kubernetes, CI/CD GitFlow, automatisation en Go et Node.js, Release Officer. Cette couche porte les images Docker, les manifests Kubernetes, les modèles de pipeline CI et le service d'orchestration des tâches de déploiement et de maintenance.
- **Pipelines et fiabilité des données** — couche attribuée à **Brendon Lucas Pereira da Silva**, data scientist senior : pipelines en production, MLflow, CI/CD, suivi. Cette couche porte les conventions de journalisation, de reprise et de contrôle d'intégrité que le service applique aux tâches : chaque exécution tracée, vérifiable, rejouable.
- **Conception des offres et des outils** — couche attribuée à **Jackson Cardoso Leite** : conception du système Syntropie, outils document-workflow et Dossier Express, offres DEV-09/DEV-10. Cette couche porte le périmètre des outils livrés et la logique de maintenance comme service récurrent.

Les rôles décrivent l'architecture prévue du projet ; l'intervention de chaque personne se fait dans le cadre de services contractés — le texte ne promet le travail de personne.

## L'offre commerciale associée

Le kit est l'outillage des missions d'industrialisation **DEV-09 (3 500–8 000 € HT)** du kit de devis Syntropie : mise en production d'un outil chez le client, conteneurs, orchestration et pipelines de déploiement. Sa mécanique de tâches tracées fonde la **maintenance DEV-10 (150–300 €/mois)** : opérations planifiées, contrôles d'intégrité et rapports d'exécution en service récurrent.

## Démonstration

```bash
npm test   # 14 tests : file de tâches, journalisation, structure des manifests

export DEPLOY_KIT_DATA=./data-demo
node service/cli.js add integrity-check '{"directory":"examples/outil-fictif"}'
node service/cli.js add fictive-backup '{"destination":"./data-demo/backups","label":"demonstration"}'
node service/cli.js run
node service/cli.js list
```

L'exécution produit la file persistée dans `data-demo/queue.json` et un journal JSONL par tentative dans `data-demo/logs/`.

Conteneurs et orchestration :

```bash
docker build -t syntropie-deploy-kit:local .   # image du service
docker compose up                              # service + outil Syntropie fictif
kubectl apply -f k8s/                          # Deployment, Service, ConfigMap
```

La validation des manifests et du compose passe par les tests du dépôt (contrôle de structure en bibliothèque standard) ; aucun cluster n'est requis pour cette validation. Le modèle de workflow GitHub Actions vit dans `templates/github-actions/test-and-build.yml`, à copier dans `.github/workflows/` des dépôts d'outils : il lance les tests puis construit l'image Docker.

## Périmètre de cette version

Version initiale du kit : service d'automatisation complet et testé, conteneurs et manifests fournis comme base de déploiement documentée. Les tâches d'exemple couvrent la vérification d'intégrité et la sauvegarde fictive ; les tâches propres à chaque outil livré se déclarent dans le registre des handlers, par mission. Les déploiements réels vers les environnements des clients se déroulent dans le cadre des missions contractées.

## Feuille de route

- Tâches de déploiement par outil : Dossier Express et document-workflow en premiers périmètres.
- Planification des tâches récurrentes de maintenance (cron du service) et rapport mensuel d'exécution pour DEV-10.
- Publication d'image versionnée à chaque livraison, avec journal des versions par client.
- Tableau de bord de lecture des journaux JSONL : état des tâches et des contrôles d'intégrité par environnement.

## Commandes

| Commande | Effet |
| --- | --- |
| `npm test` | Lance la suite de tests (`node:test`, bibliothèque standard) |
| `node service/cli.js add <type> [payload JSON] [--max-retries N]` | Ajoute une tâche à la file |
| `node service/cli.js list [statut]` | Liste les tâches, filtrées par statut si précisé |
| `node service/cli.js run` | Exécute la file séquentiellement |
| `node service/cli.js retry <id>` | Relance une tâche en échec final |

## Licence

MIT — voir `LICENSE`. Un projet du laboratoire public de Syntropie.
