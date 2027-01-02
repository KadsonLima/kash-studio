# Banco de dados

PostgreSQL 16 via Prisma 6. Esquema: `apps/api/prisma/schema.prisma`. Migrações: `apps/api/prisma/migrations` (aplicadas com `prisma migrate deploy`, que a imagem roda no start).

| Tabela | Para quê | Observações |
|---|---|---|
| `User` | Conta (vem do login Twitch) | `role` user/recorder/admin, `plan` free/premium, `blocked`. Apagar o usuário apaga tudo em cascata |
| `TwitchAccount` | Tokens OAuth do streamer | `accessTokenEnc`/`refreshTokenEnc` cifrados (AES-256-GCM, `ENCRYPTION_KEY`). `chatEnabled`, `chatReplies`, `status` |
| `Session` | Sessões | `id` = SHA-256 do cookie; o valor bruto nunca é salvo. Expira em 30 dias |
| `Channel` | Configurações + snapshot da fila | `settings` (JSON validado por `MusicSettingsSchema`, mesclado com os padrões na leitura), `state` (fila/atual/volume/ranking para sobreviver a reinício) |
| `Widget` | Design rascunho/publicado e token do OBS | `tokenHash` (busca) + `tokenEnc` (para o painel mostrar a URL de novo). Único por `(userId, type)` |
| `SavedDesign` | Personalizações salvas | |
| `Asset` | Metadados de uploads | O arquivo fica em `STORAGE_DIR/<userId>/<id>` |
| `Playlist` | Playlists do usuário (reserva) | `items` = `[{ videoId, title }]` |
| `MusicEvent` | Log de tudo que acontece na fila | Base do histórico e das estatísticas. Índices por `(userId, at)` |
| `DjVoice` / `DjRecording` | Voz do DJ gravada no site e suas falas | `live` = pode ser escolhida; `approved` por fala; arquivos em `<userId>/dj/` |
| `AuditLog` | Ações de admin e exclusões de conta | |
| `SystemSetting` | Manutenção e aviso global | |

## Retenção
`MusicEvent` cresce sem limite. Pendente: tarefa de limpeza (ex.: manter 12 meses) ou agregação diária.

## Backup
`pg_dump` do volume `pgdata` + cópia do volume `uploads`. Guardar a `ENCRYPTION_KEY` junto (sem ela os tokens da Twitch não podem ser lidos e os usuários precisam reconectar).
