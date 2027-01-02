# API

Base: mesma origem do painel (`APP_URL`). JSON em tudo, exceto upload (multipart).

**Autenticação:** cookie `kash_session` (httpOnly, SameSite=Lax, Secure em HTTPS, 30 dias).
**CSRF:** todo `POST/PUT/PATCH/DELETE` em `/api` exige o cabeçalho `x-kash: 1` e, se houver `Origin`, que ele seja o `APP_URL`. Sem isso: `403`.
**Erros:** `{ "error": "mensagem" }` com 400 (validação), 401 (sem sessão), 403 (sem permissão/CSRF/bloqueado), 404, 413, 415, 429 (rate limit), 503 (manutenção).
**Rate limit:** 300 req/min por IP; login 20/min; upload 30/min.

Todas as rotas abaixo (exceto as marcadas como públicas) agem **só sobre a conta da sessão**. Não há parâmetro de usuário/canal: o dono vem da sessão.

## Autenticação
| Método | Rota | |
|---|---|---|
| GET | `/api/auth/config` | Público. `{ twitch, devLogin }`: o que está disponível |
| GET | `/api/auth/twitch/login` | Público. Redireciona à Twitch (state em cookie) |
| GET | `/api/auth/twitch/callback` | Público. Troca o código, cria sessão, redireciona ao painel |
| POST | `/api/auth/dev-login` | Só com `DEV_LOGIN=1` e fora de produção. `{ login }` |
| POST | `/api/auth/logout` · `/api/auth/logout-all` | Encerra esta sessão / todas |
| GET | `/api/me` | Usuário atual ou 401 |

## Música
| Método | Rota | Corpo / consulta |
|---|---|---|
| GET | `/api/music/state` | Estado público da fila (`PublicState`) |
| POST | `/api/music/control` | `{ action: skip\|back\|pause\|resume\|volume\|clear\|open\|close\|resetRanking, value? }` |
| POST | `/api/music/request` | `{ text }`: pedido pelo painel (nome, link, playlist) |
| POST | `/api/music/simulate` | `{ login, roles[], text }`: roda uma linha de chat como espectador, no próprio canal |
| POST | `/api/music/queue/:key/:op` | `op`: `remove\|top\|play` |
| PUT | `/api/music/queue/order` | `{ keys[] }`: precisa ser uma permutação da fila atual |
| POST | `/api/music/block` | `{ videoId }`: bloqueia e tira da fila |
| GET/PUT | `/api/music/settings` | `MusicSettingsSchema` (comandos, permissões, regras, reserva) |
| GET | `/api/music/history` | `?limit=50&before=<id>` |
| GET | `/api/music/stats` | `?from&to&tz=America/Sao_Paulo` |
| GET/POST | `/api/playlists` | `{ name, items[] }` (limite por plano) |
| PUT/DELETE | `/api/playlists/:id` | |
| POST | `/api/playlists/:id/import` | `{ url }` de playlist do YouTube (precisa de `YOUTUBE_API_KEY`) |

## Widget
| Método | Rota | |
|---|---|---|
| GET | `/api/widget` | `{ draft, published, publishedAt, overlayUrl }` (cria o widget com o tema Clássico na 1ª vez) |
| PUT | `/api/widget/draft` | Design validado por `DesignSchema`; imagens precisam ser do próprio usuário |
| POST | `/api/widget/publish` | Rascunho → publicado; overlays abertos atualizam na hora |
| POST | `/api/widget/token` | Gera nova URL; fontes com a antiga são desconectadas |
| GET/POST | `/api/designs` · PUT/DELETE `/api/designs/:id` | Personalizações salvas (limite por plano) |

## Arquivos
| Método | Rota | |
|---|---|---|
| GET | `/api/assets` | Lista + uso da cota |
| POST | `/api/assets` | multipart `file` (+ `category`). PNG/GIF/JPEG/WebP conferidos pelos bytes, ≤ `MAX_UPLOAD_MB`, ≤ 4096 px |
| PATCH/DELETE | `/api/assets/:id` | Renomear/categoria, excluir |
| GET | `/media/:id` | Público (o overlay precisa). `nosniff`, `CSP: sandbox`, cache longo. IDs são UUID |

## Conta, integrações, admin
| Método | Rota | |
|---|---|---|
| GET | `/api/dashboard` | Resumo do painel |
| POST | `/api/music/unstick`: destrava o player (outro widget aberto assume, ou o único recarrega o vídeo); 409 sem widget aberto | |
| POST | `/api/music/dj` `{ moment }`: o DJ responde a um comando de voz ou a um papo no widget, se estiver ligado. Devolve `spoke` (falou) e `asks` (fez uma pergunta) | |
| GET | `/api/integrations` · PUT `/api/integrations/twitch` `{ chatEnabled, chatReplies }` · POST `/api/integrations/twitch/disconnect` | |
| DELETE | `/api/account` | `{ confirm: "<login>" }`. Apaga tudo e revoga o token da Twitch |
| GET | `/api/system` | Público: manutenção e aviso global |
| GET | `/api/health` | Público |
| POST | `/api/pictures/open` `{ url }` | Abre uma imagem pública de outro site (só https, sem rede interna, não guarda nada) e devolve os bytes |
| GET | `/api/dj/voices` | Vozes que o streamer pode escolher |
| GET/POST | `/api/dj/mine` | Quem grava: suas gravações · `{ consent: true }` autoriza o uso (papel `recorder` ou `admin`) |
| POST/GET/DELETE | `/api/dj/recordings/:line` (WAV, até 15 s) · `/api/dj/recordings/:id` | Gravar, ouvir e apagar. Só quem gravou; o admin também ouve |
| GET | `/media/dj/:id` | Gravação aprovada de voz liberada (pública, usada pelo widget) |
| GET/PATCH/DELETE | `/api/admin/dj-voices` · `/:id` `{ name?, description?, live?, approve?: [ids] }` · `/api/admin/dj-recordings/:id` | Só admin (auditado) |
| GET | `/api/admin/overview` · `/api/admin/users?q=` | Só admin |
| PATCH | `/api/admin/users/:id` | `{ blocked?, plan?, role? }` (auditado) |
| PUT | `/api/admin/system` | `{ maintenance, announcement }` (auditado) |

## WebSockets
- **`/ws/overlay?token=…`**: fonte do OBS. Servidor envia `hello {role, design, state}`, `state`, `design`, `role`, `progress`, `notice`, `seek`, `revoked`. Só o `player` pode enviar `started|progress|ended|error|paused` (com `playId`) e `ping`. Limite de 60 mensagens/10 s; 4 KB por mensagem. Token inválido → fecha com `4001`.
- **`/ws/dashboard`**: precisa de sessão e de `Origin = APP_URL` (fecha com `4003`). Recebe `state`, `progress`, `notice`. Comandos vão pelo REST.

Formatos exatos: `packages/contracts/src/realtime.ts`.
