# Image du service d'automatisation Syntropie.
# Bibliothèque standard Node.js uniquement : l'image embarque le code du
# service et lance l'exécution de la file de tâches persistée.
FROM node:24-alpine

WORKDIR /app

# Copie du service et de sa configuration de paquet.
COPY package.json ./
COPY service ./service

# Dossier de données : file persistée (queue.json) et journaux JSONL.
# En production, ce dossier se monte en volume pour survivre aux
# redémarrages du conteneur.
ENV DEPLOY_KIT_DATA=/data
RUN mkdir -p /data && chown node:node /data
VOLUME ["/data"]

# Exécution sous l'utilisateur non privilégié fourni par l'image Node.
USER node

CMD ["node", "service/cli.js", "run"]
