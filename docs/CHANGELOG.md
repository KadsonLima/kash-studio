# Changelog

## 0.1.0 — 2026-12-11
Primeira versão do Kash Studio / Kash Music, a partir dos três widgets em `legacy/`.

- Monorepo: `packages/contracts`, `packages/music-engine`, `apps/api`, `apps/web`.
- Motor de música único com os três temas como dados (Clássico, Dragão, Reborn) e três apresentações.
- Login com a Twitch, chat via EventSub, respostas via Helix (não validados com a Twitch real).
- Painel: fila, simulador de chat, editor visual, temas, playlists, comandos, permissões, arquivos, estatísticas, integrações, guia do OBS, configurações, admin.
- Widget do OBS com token revogável, papéis player/mirror e `playId`.
- Docker (postgres + api + nginx com CSP).
- Mudanças em relação ao legado: Piped → YouTube Data API; player sempre visível (≥ 200×200); mix de relacionadas → playlist reserva; canal fixo → login.
- Correção encontrada no teste no navegador: uma fonte do OBS que fechava durante a conexão ficava registrada como player e impedia as outras de tocar.
