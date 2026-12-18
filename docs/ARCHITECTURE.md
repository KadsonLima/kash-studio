# Arquitetura

```
 Twitch chat ──EventSub WS──┐                         ┌── /ws/dashboard ── Painel (React)
                            ▼                         │        ▲ REST /api (sessão + x-kash)
                     ┌─────────────── API (Fastify, 1 processo) ───────────────┐
                     │  Runtimes: 1 ChannelRuntime por usuário ativo            │
                     │   ├─ MusicEngine (packages/music-engine, puro)           │
                     │   ├─ Resolver (YouTube Data API / oEmbed / Spotify oEmbed / lrclib)
                     │   ├─ EventSubChat (leitura) + Helix Send Chat (respostas) │
                     │   └─ clientes WS: overlays (player/mirror) + painéis     │
                     └──────────┬───────────────────────────────┬──────────────┘
                                │ Prisma                        │ disco
                           PostgreSQL                     uploads (STORAGE_DIR)
                                                                │
 OBS (fonte de navegador) ── /overlay/music/:token ── /ws/overlay?token ──┘
```

## Peças
- **`packages/contracts`**: esquemas Zod e tipos compartilhados. É o contrato entre API, painel e overlay: configurações (`MusicSettingsSchema`), design do widget (`DesignSchema`), temas/presets, mensagens WebSocket.
- **`packages/music-engine`**: `MusicEngine`, sem I/O. Recebe mensagens do chat (`handleChat`), ações do painel e relatórios do player. Fala com o mundo por duas interfaces injetadas: `Resolver` (descobrir vídeo/título/duração/letra) e `Effects` (salvar, notificar, registrar evento). Por isso dá para testar toda a regra da fila sem rede.
- **`apps/api`**:
  - `runtime.ts`: um `ChannelRuntime` por canal carregado. Guarda a fila em memória, grava um snapshot (debounce de 300 ms) em `Channel.state` e cada acontecimento em `MusicEvent` (histórico e estatísticas). Reiniciar a API restaura a fila.
  - `ws.ts`: `/ws/overlay` (token do widget) e `/ws/dashboard` (sessão + Origin).
  - `twitch.ts`: OAuth, Helix e `EventSubChat` (reconexão, `session_reconnect`, keepalive, deduplicação).
  - `routes/*`: REST do painel.
- **`apps/web`**: um único app Vite. Rotas com lazy loading; o overlay (`/overlay/music/:token`) é um chunk pequeno, fora do provedor de sessão.

## Overlay: quem toca
Cada canal pode ter várias fontes do widget abertas (várias cenas, outro PC). A primeira conexão recebe o papel **player** (hospeda o iframe do YouTube e reporta `started/progress/ended/error/paused`); as demais são **mirror** (só desenham). Se o player cai, o mirror mais antigo é promovido. Assim nunca tocam dois áudios.

Cada música iniciada ganha um `playId` crescente. Relatórios do player levam o `playId`; os de uma música antiga são ignorados. Isso elimina corridas como "o `ended` da música anterior pulou a nova".

## Fluxo de um pedido
1. Espectador digita `!musica nome` → EventSub entrega `channel.chat.message` com badges.
2. `rolesFromBadges` → cargos (broadcaster, moderator, vip, subscriber, everyone).
3. `MusicEngine.handleChat` confere comando, cooldown, permissão, regras (duração, bloqueios, limite por pessoa, duplicadas) e pede ao `Resolver`.
4. Fila muda → snapshot + `MusicEvent` → broadcast `state` para overlays e painéis → resposta no chat (se ligada) e notificação no widget.
5. O player do overlay toca e reporta; `ended` → próxima música (ou playlist reserva).

## Escala
Hoje é um processo com estado em memória por canal (ver [DECISIONS.md](DECISIONS.md#3-sem-redis-no-mvp)). Para mais de uma instância: fixar cada canal numa instância (sticky por usuário) ou mover o estado para Redis com pub/sub. O motor já é isolado para isso.
