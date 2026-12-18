FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/
COPY packages/music-engine/package.json packages/music-engine/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
# shortcut: full install (prisma CLI + tsx are dev deps), image is bigger than needed; prune once there is a compiled build
RUN npm ci --no-audit --no-fund
COPY packages packages
COPY apps/api apps/api
RUN npx prisma generate --schema apps/api/prisma/schema.prisma
ENV NODE_ENV=production PORT=3120 STORAGE_DIR=/data/uploads
RUN mkdir -p /data/uploads && chown -R node:node /data
USER node
WORKDIR /app/apps/api
EXPOSE 3120
CMD ["npm", "start"]
