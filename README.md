# Jamaica Studio

Plataforma para streamers da Twitch. O primeiro módulo, **Jamaica Music**, transforma os três widgets HTML de pedidos de música (em `legacy/`) num serviço multiusuário: login com a Twitch, fila controlada pelo chat, editor visual do widget e uma URL única para o OBS.

## O que funciona hoje

| Parte | Estado |
|---|---|
| Motor de música (pedidos, fila, votação, permissões, playlists, ranking, letras) | Implementado e testado (`packages/music-engine`) |
| API (sessões, fila, widget, arquivos, estatísticas, admin) + WebSockets | Implementado e testado (`apps/api`) |
| Chat da Twitch (EventSub WebSocket + Send Chat Message) | Implementado, testado **só contra um servidor EventSub falso**. Ainda não foi conectado a uma conta real (faltam credenciais) |
| Login com a Twitch (OAuth) | Implementado, **não testado com a Twitch real** (faltam credenciais). Em desenvolvimento há um login local (`DEV_LOGIN=1`) |
| Busca por nome / playlists do YouTube | Precisa de `YOUTUBE_API_KEY`. Sem chave, só links funcionam (oEmbed), e o painel avisa |
| Painel web, editor visual, temas, widget do OBS | Implementado. Testado no navegador (Chromium headless), **não testado dentro do OBS** |
| Docker (postgres + api + nginx) | Imagens construídas e stack testada localmente. Não implantado |

Detalhes em [docs/FEATURE_MATRIX.md](docs/FEATURE_MATRIX.md).

## Rodar em desenvolvimento

Requisitos: Node 22+, Docker (para o Postgres).

```bash
npm install
docker run -d --name kash-dev-postgres -p 127.0.0.1:5440:5432 \
  -e POSTGRES_USER=kash -e POSTGRES_PASSWORD=kashdev -e POSTGRES_DB=kash postgres:16-alpine
cp .env.example .env          # preencha ENCRYPTION_KEY (openssl rand -base64 32); DEV_LOGIN=1 para entrar sem Twitch
npx prisma migrate deploy --schema apps/api/prisma/schema.prisma
npm run dev:api               # API em :3120
npm run dev:web               # painel em http://localhost:3121
```

Se o `tsx watch` falhar com `ENOSPC` (limite de inotify do host), rode a API sem watch:
`cd apps/api && npx tsx --env-file=../../.env src/main.ts`.

## Testes

```bash
docker exec kash-dev-postgres createdb -U kash kash_test   # uma vez
npx prisma migrate deploy --schema apps/api/prisma/schema.prisma   # com DATABASE_URL apontando para kash_test
npm test
```

Veja [docs/TESTING.md](docs/TESTING.md).

## Estrutura

```
apps/api          API Fastify + Prisma + WebSockets + integração Twitch
apps/web          Painel React, editor visual, landing e a página do widget (/overlay/music/:token)
packages/contracts   Esquemas Zod compartilhados: configurações, design do widget, temas, mensagens em tempo real
packages/music-engine Motor de música puro (sem rede/banco), testado isoladamente
legacy/           Cópias intactas dos três widgets originais
infrastructure/   Dockerfiles e nginx (com CSP)
docs/             Arquitetura, decisões, segurança, implantação…
```

## Documentação

[Arquitetura](docs/ARCHITECTURE.md) · [Análise do legado](docs/LEGACY_ANALYSIS.md) · [Funcionalidades](docs/FEATURE_MATRIX.md) · [Roadmap](docs/ROADMAP.md) · [API](docs/API.md) · [Banco](docs/DATABASE.md) · [Editor](docs/WIDGET_EDITOR.md) · [Temas](docs/THEMES.md) · [Twitch](docs/TWITCH_INTEGRATION.md) · [OBS](docs/OBS_SETUP.md) · [Segurança](docs/SECURITY.md) · [Implantação](docs/DEPLOYMENT.md) · [Testes](docs/TESTING.md) · [Decisões](docs/DECISIONS.md) · [Changelog](docs/CHANGELOG.md)
