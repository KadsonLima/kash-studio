FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/
COPY packages/music-engine/package.json packages/music-engine/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --no-audit --no-fund
COPY packages packages
COPY apps/web apps/web
RUN npm run build -w @kash/web

FROM nginx:1.27-alpine
COPY infrastructure/nginx/kash.conf /etc/nginx/conf.d/default.conf
COPY infrastructure/nginx/proxy.inc /etc/nginx/conf.d/proxy.inc
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
