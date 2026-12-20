# Politique de sécurité — syntropie-deploy-kit

## Signaler une vulnérabilité

Écrire à syntropie.art@gmail.com avec l'objet « Sécurité — syntropie-deploy-kit ».
Ne pas ouvrir d'issue publique pour une faille non corrigée.
Réponse visée sous 5 jours ouvrés.

## Périmètre

Le kit traite les tâches et les journaux du service d'automatisation
déployé dans le cadre d'une mission. Aucun secret ne figure dans le
code ni dans les fichiers versionnés : les secrets vivent dans les
variables d'environnement du poste ou du cluster de la mission, et les
valeurs sensibles des déploiements Kubernetes passent par des Secrets
du cluster. La file persistée et les journaux JSONL restent dans le
dossier de données désigné par `DEPLOY_KIT_DATA`, hors du dépôt.
