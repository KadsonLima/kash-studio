# Testes

```bash
npm test              # vitest, tudo (≈3 s)
```

Os testes da API usam um Postgres real no banco `kash_test` (`postgresql://kash:kashdev@127.0.0.1:5440/kash_test` por padrão; troque com `TEST_DATABASE_URL`). Crie e migre uma vez:

```bash
docker exec kash-dev-postgres createdb -U kash kash_test
DATABASE_URL=postgresql://kash:kashdev@127.0.0.1:5440/kash_test npx prisma migrate deploy --schema apps/api/prisma/schema.prisma
```

## O que existe (última execução: 68 testes, 5 arquivos, todos passando)
| Arquivo | Cobre |
|---|---|
| `packages/contracts/test/contracts.test.ts` (14) | Presets de todos os temas válidos; vídeo obrigatório ≥ 200×200 e visível; props estritas; conflitos de nomes de comandos |
| `packages/music-engine/test/engine.test.ts` (26) | Pedidos (link, nome, Spotify, playlist), regras, permissões por cargo, cooldown, prioridade, votação, remover, reordenar, playlist reserva, relatórios do player com `playId` antigo |
| `packages/music-engine/test/links-lyrics.test.ts` (4) | Formatos de link, limpeza de título, LRC |
| `apps/api/test/api.test.ts` (17) | Estado do chat no painel ao vivo; Auth e CSRF, admin, isolamento entre usuários, WebSocket do overlay (papéis, promoção, `playId` antigo, publicar, socket fechado no handshake), design inválido, troca do token, Origin do painel, matriz de permissões via simulador, restauração após reinício, estatísticas, uploads forjados |
| `apps/api/test/twitch.test.ts` (7) | Classificação das falhas, causa mantida, ritmo das tentativas, revogação; EventSub contra um servidor **falso**: assinatura após o welcome, badges, mensagens repetidas, `session_reconnect`; mapeamento de badges (o watchdog do keepalive não tem teste) |

Typecheck: `npx tsc -p <pacote>` para `packages/contracts`, `packages/music-engine`, `apps/api`, `apps/web`.

## Verificado manualmente (não automatizado)
Com Playwright (Chromium headless) contra os servidores de desenvolvimento: landing, painel, fila (desktop e celular), editor, temas, estatísticas, integrações; widget do overlay conectando como player, carregando o iframe do YouTube (356×200) e reportando o início da música ao painel. Stack Docker: migrações, CSP sem violações na landing.

## Não testado (precisa de credenciais ou ambiente)
- Login e chat com a **Twitch real** (só servidor falso).
- **YouTube Data API** real (busca por nome, playlists, duração). Testes usam um `Resolver` falso; sem chave, o oEmbed real foi usado no teste manual.
- **Dentro do OBS** (áudio, `obsSourceVisibleChanged`, cache da fonte).
- CSP do overlay em produção com o player tocando.
- Carga (muitos canais simultâneos).
