FROM node:22-bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl ffmpeg python3 tini \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

ENV NODE_ENV=production
ENV SESSION_PATH=/app/data/sesi
ENV DATABASE_PATH=/app/data/database
ENV BACKUP_DIR=/app/data/backups

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --omit=optional

COPY . .

RUN node scripts/patch-voip-memory.js

RUN mkdir -p /app/data/sesi /app/data/database /app/data/backups /app/storage /app/tmp

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["npm", "start"]
