# Implantação

> **Estado:** a stack (`docker-compose.yml`) foi construída e testada localmente: migrações aplicadas, painel servido com CSP, login local recusado em produção. **Não foi implantada** em nenhum domínio.

## Requisitos
- Docker + Compose; um domínio com HTTPS (o OAuth da Twitch exige HTTPS fora de localhost, e cookies `Secure` dependem dele).
- App da Twitch (ver TWITCH_INTEGRATION.md) e, para busca por nome/playlists, chave da YouTube Data API v3.

## Passos
```bash
cp .env.example .env
# edite: APP_URL=https://seu-dominio, ENCRYPTION_KEY=$(openssl rand -base64 32),
#        POSTGRES_PASSWORD=<forte>, TWITCH_CLIENT_ID/SECRET, YOUTUBE_API_KEY, ADMIN_LOGINS
chmod 600 .env
docker compose up -d --build
docker compose logs -f api      # "migration(s) have been applied" e a API ouvindo na 3120
```

O serviço `web` (nginx) escuta em `127.0.0.1:${WEB_PORT:-3121}`. Coloque um proxy com TLS na frente, repassando também WebSocket:

```nginx
server {
  listen 443 ssl http2;
  server_name kash.exemplo.com;
  # ssl_certificate … (certbot)
  location / {
    proxy_pass http://127.0.0.1:3121;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto https;
    proxy_read_timeout 1h;
  }
}
```

## O que o compose faz
- `postgres` (volume `pgdata`), não publicado.
- `api`: roda `prisma migrate deploy` e sobe; `NODE_ENV=production`, `TRUST_PROXY=1`, `DEV_LOGIN=0` forçados; uploads no volume `uploads`.
- `web`: build do painel servido pelo nginx com CSP e proxy de `/api`, `/media`, `/ws` para a API.

## Operação
- **Atualizar:** `docker compose build`, depois `sh infrastructure/avisar-atualizacao.sh "resumo curto do que mudou"` e por fim `docker compose up -d` (migrações rodam no start). O script avisa no chat dos canais em uso, pela conta de cada streamer, e só onde "Responder no chat" está ligado, o chat está conectado e há um widget aberto.
- **Backup:** `docker compose exec postgres pg_dump -U kash kash > backup.sql` + volume `uploads` + a `ENCRYPTION_KEY`.
- **Trocar a `ENCRYPTION_KEY`:** os tokens da Twitch e as URLs do OBS salvas ficam ilegíveis; os streamers precisam reconectar a Twitch e copiar nova URL. Não troque sem necessidade.
- **Saúde:** `GET /api/health`.
- **Uma instância só:** a fila de cada canal vive na memória do processo (ver DECISIONS.md §3). Não escale `api` para mais de uma réplica.
