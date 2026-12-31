# Integração com a Twitch

> **Estado:** código completo e testado contra um servidor EventSub **falso** (`apps/api/test/twitch.test.ts`). **Ainda não foi testado com a Twitch real**, porque este ambiente não tem um app da Twitch. Até isso acontecer, trate login e chat como não validados.

## Configurar
1. Em https://dev.twitch.tv/console/apps, crie um app (categoria: Broadcasting Suite ou Chat Bot).
2. **OAuth Redirect URL:** `${APP_URL}/api/auth/twitch/callback` (ex.: `https://kash.exemplo.com/api/auth/twitch/callback`). Precisa bater exatamente com o `APP_URL`.
3. Copie o Client ID e gere um Client Secret → `TWITCH_CLIENT_ID` e `TWITCH_CLIENT_SECRET` no `.env`.
4. Reinicie a API. `/api/auth/config` passa a mostrar `"twitch": true`.

## Escopos
Só `user:read:chat` (ler o chat via EventSub) e `user:write:chat` (responder). O app não pede e-mail, inscrições, moderação nem nada além disso.

## Como funciona
- **Login:** Authorization Code. O `state` aleatório fica num cookie httpOnly de 10 min e é comparado na volta. Os tokens são cifrados (AES-256-GCM) antes de ir ao banco.
- **Leitura do chat:** quando o streamer liga "Ler comandos do chat" em Integrações, a API abre um EventSub WebSocket (`wss://eventsub.wss.twitch.tv/ws`) e, no `session_welcome`, assina `channel.chat.message` (versão 1) com `broadcaster_user_id` e `user_id` = o próprio streamer.
  - `session_keepalive`: se nada chegar dentro do `keepalive_timeout_seconds` (+ folga), a conexão é dada como morta e reaberta.
  - `session_reconnect`: abre o `reconnect_url`, troca de socket sem reassinar.
  - Queda: reconexão com backoff exponencial (até 60 s).
  - `message_id` repetido é ignorado (a Twitch pode reentregar).
  - Cargos vêm das `badges` do evento (`broadcaster`, `moderator`, `vip`, `subscriber`/`founder`).
- **Primeira conexão:** "Ouvir comandos" e "Responder no chat" já começam ligados. Entrar de novo mantém o que o streamer escolheu; desconectar e conectar volta ao padrão.
- **Respostas:** `POST /helix/chat/messages` como o próprio streamer, só se "Responder no chat" estiver ligado (em Comandos ou Integrações) e o comando também. Até 500 caracteres, uma por vez e em ordem. Um 200 com `is_sent: false` conta como falha, e o motivo aparece no simulador.
- **Tokens:** validados a cada hora (`/oauth2/validate`, exigido pela Twitch) e renovados com o refresh token quando expiram ou dão 401. Se a renovação falhar, o status vira `error:…` e um aviso em todas as páginas do painel mostra a causa e o que fazer.
- **Falhas do chat:** `error:config` (Client ID/Secret recusado), `error:token` (login expirado), `error:permission` (sem permissão de chat), `error:revoked` (acesso removido na Twitch) e `error:subscribe` (Twitch inacessível por cerca de 1 min). As que dependem de alguém agir são tentadas de novo a cada 10 min; as temporárias, em até 1 min. Um novo login reconecta o chat na hora.
- **Desconectar:** revoga o token na Twitch e apaga os dados.
- **Reinício da API:** reabre o chat de todo canal com `chatEnabled`.

## Testar sem credenciais
- `DEV_LOGIN=1` cria contas locais sem Twitch.
- O **Simulador** na página Fila roda qualquer linha de chat com os cargos escolhidos, pelo mesmo caminho do EventSub (`engine.handleChat`).

## Checklist para validar com a Twitch real
- [ ] Login e volta ao painel; reentrar não duplica a conta.
- [ ] Ligar chat → status "conectado"; `!musica <link>` entra na fila com o cargo certo (testar mod, VIP, sub, espectador).
- [ ] Respostas aparecem no chat só com a opção ligada.
- [ ] Derrubar a rede por 1 min → reconecta sozinho.
- [ ] Revogar o app em twitch.tv/settings/connections → status de erro no painel.
- [ ] Desconectar pelo painel → token revogado.
