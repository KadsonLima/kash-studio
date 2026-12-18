# Análise dos widgets legados

Arquivos analisados (cópias idênticas em `legacy/`, originais intactos em `/home`, conferidos por SHA-256):

| Arquivo | Linhas | Tema |
|---|---|---|
| `musica-overlay.html` | 725 | Clássico (preto/grafite + amarelo/dourado, cantos arredondados) |
| `musica-overlay-dragao.html` | 794 | Dragão / "Corrida" (preto + vermelho, paralelogramos inclinados, fonte Barlow Semi Condensed) |
| `musica-overlay-reborn.html` | 782 | Reborn (azul-escuro + branco, mesmas formas inclinadas do Dragão) |

`avatar1.gif`, `avatar2.gif` e `live.js` **não estão no diretório**. O código já tolera a falta deles (`onerror="this.remove()"` e `window.Live = window.Live || { avisar() {} }`).

## 1. Um motor, três peles

As três versões têm **a mesma lógica**. A diferença está em:

1. **CSS.** Dragão e Reborn acrescentam um bloco `<style>` que redefine as variáveis (`--amarelo`, `--dourado`, `--claro`, `--preto`, `--grafite`, `--gelo`, `--dim`) e cria `--inclina: -9deg` + `--fundo` (listras diagonais sobre gradiente). Cards, pódio, letra, legenda e controles viram paralelogramos (`skewX`), com o conteúdo "desinclinado". A barra de progresso ganha um brilho animado (`@keyframes corre`). Toasts viram paralelogramos via `clip-path`.
2. **Busca HTTP (só no Dragão).** `buscarJson()` com timeout de 5 s (`AbortController`). Em `titulo()`, a resposta 401/404/410 do oEmbed do YouTube passa a significar "vídeo não pode tocar" (as outras versões tratavam qualquer `!r.ok` como bloqueado). A mensagem de "não achei" também é mais clara. **É a versão mais robusta e foi a base da migração.**
3. **Canal fixo no código.** `MEU_CANAL = 'ocarlito_'` (Clássico, Reborn) e `'kakajamaica'` (Dragão).

Conclusão: o plano de "um motor + temas como dados" combina com o que o código já faz.

## 2. Funcionalidades encontradas

### Pedidos
- `!musica` / `!música` / `!sr` + texto:
  - **Link do YouTube:** `youtu.be`, `watch?v=`, `shorts/`, `embed/`, `live/`, `music.youtube.com`, `m.youtube.com` (`idDoLink`).
  - **Nome da música:** busca no YouTube Music por uma **instância pública do Piped** (`api.piped.private.coffee`) e usa o 1º resultado (`buscarMusica`).
  - **Spotify (faixa):** oEmbed público do Spotify → título → busca por nome (`idDoSpotify`). Playlist/álbum do Spotify recusados com mensagem.
  - **Playlist do YouTube** (`list=`): lê os IDs com um **player do YouTube escondido** fora da tela (`idsDaPlaylist`), sem chave de API. Vagas: `porPessoa − pedidos na fila` (mod/VIP: 25). Deduplica, consulta o título de cada uma e marca o grupo com `pl` (timestamp) para remover depois.
- Validação: oEmbed do YouTube (fallback `noembed.com`). `null` = privado/removido/sem embed; `''` = não deu para checar (o player preenche o título depois).
- **Duplicadas:** bloqueadas por padrão (configurável no diálogo ⚙).
- **Limite por pessoa:** `porPessoa` (3); mod/VIP/dono ignoram.
- **Duração máxima:** `maxMin` (10). Só é checada quando o vídeo começa a tocar (pula se passar).
- Pedido do chat **corta a música da playlist reserva** na hora.

### Reprodução
- YouTube IFrame Player 356×200, `autoplay`, sem controles.
- Ordem de prioridade: **fila do chat → "relacionadas" (Mix `RD<id>` da última pedida) → playlist reserva** (embaralhada, em loop).
- Vídeo com erro: toast e pula. Se o erro vier da reserva, o vídeo sai dela.
- **Voltar:** histórico em memória (20). A atual volta ao topo da fila. Sem histórico, recomeça a música.
- Volume persistido no `localStorage`.
- Fila persistida no `localStorage` (`fila-musicas`), sem as faixas da reserva.

### Comandos e permissões
| Comando | Quem | Efeito |
|---|---|---|
| `!musica`, `!música`, `!sr` | todos | pedir |
| `!pular`, `!skip` | todos | vota; pula direto: dono, quem pediu a atual, VIP/Mod/Sub conforme ⚙ (padrão VIP+Mod) |
| `!remover` | todos | tira o **último** pedido próprio da fila |
| `!remover playlist`, `!removerplaylist` | todos / mod | tira a última playlist própria (mod: a de qualquer um); se estiver tocando, pula |
| `!pausar`, `!pause` | mod/VIP/dono | alterna pausa |
| `!continuar`, `!play` | mod/VIP/dono | continua |
| `!volume`, `!vol` 0–100 | mod/VIP/dono | volume (sem argumento: mostra o atual) |
| `!limpar` | mod/VIP/dono | limpa a fila |

"mod" no legado = `broadcaster` ∪ `moderator` ∪ `vip`. Os cargos vêm das badges do IRC.

### Votação
`!pular` soma votos únicos por login. Pula ao atingir `votos` (3). Os votos zeram a cada faixa.

### Ranking "TOP DJs"
Conta quando a música **começa a tocar** (não no pedido). O dono do canal não entra. Top 3 com medalhas. Fica no `localStorage` até ser zerado pelo botão 🏆.

### Letra sincronizada
- `lrclib.net` (grátis, sem chave), **só para títulos com "lyric"/"letra"** (clipes costumam ficar fora de tempo).
- `limparTitulo` remove `(…)`, `[…]`, `ft./feat.` e `|`.
- `escolherLetra`: usa a **mediana** das durações das letras sincronizadas com o mesmo nome. Rejeita se a diferença para o vídeo passar de 8 s.
- Mostra a linha atual e a próxima, atualizando 4×/s.

### UI do overlay
- Card: vídeo + rótulo de estado (FILA DE MÚSICAS / TOCANDO AGORA / PAUSADO), título (2 linhas), "pedido por @nome", barra de progresso, tempo, contador de votos.
- Pódio Top 3 acima do card, legenda de comandos abaixo, letra, toasts (máx. 3, 5 s), dois avatares GIF dançando nos cantos.
- Botões "mini" (⚙ ◀◀ ❚❚ ▶▶ ▭) e um formulário de controle que aparece no hover (OBS → Interagir): adicionar, remover playlist, limpar, zerar pódio.
- **Modo compacto (▭): esconde o vídeo movendo o player para `left:-9999px` e a música continua tocando.**
- Mensagem "relacionada à última pedida" / "playlist do canal".

### Integrações
- **Chat da Twitch:** IRC anônimo via WebSocket (`justinfan`), somente leitura. Não responde no chat (todo feedback é toast no overlay).
- **OBS WebSocket v5** (`ws://127.0.0.1:4455`): mutar a fonte "Musica" pausa, desmutar continua. A senha fica **no código** (`OBS_SENHA`). Tem um SHA-256 próprio, porque `crypto.subtle` não existe em "Arquivo local".
- **`live.js` → `Live.avisar(tipo, dados)`:** avisa outros widgets: `musica {estado}`, `pontos {login,nome,pts:2}`, `balao {login,nome,texto}`.
- Autotestes com `console.assert` para links e letras.

## 3. Dependências externas

| Dependência | Uso | Situação |
|---|---|---|
| YouTube IFrame API | player | oficial; exige player visível ≥ 200×200 |
| `youtube.com/oembed` | título / validade | oficial e público |
| `noembed.com` | fallback de título | terceiro sem SLA |
| `api.piped.private.coffee` | busca por nome | **instância pública de terceiro**, sem SLA e fora dos Termos da API do YouTube |
| `open.spotify.com/oembed` | título da faixa | público |
| `lrclib.net` | letras | público e gratuito; a licença das letras é responsabilidade do usuário |
| `cdn.jsdelivr.net/@fontsource` | fonte Barlow (Dragão/Reborn) | CDN |
| `irc-ws.chat.twitch.tv` | chat anônimo | oficial, mas a Twitch recomenda EventSub |
| OBS WebSocket local | atalho de pausa | local |

## 4. Problemas de segurança e limitações

1. **Senha do OBS em texto puro no HTML** (`OBS_SENHA`), no código distribuído.
2. **Canal fixo no código**: para compartilhar o widget, é preciso editar e entregar o código inteiro.
3. **Todo o estado fica no navegador** (`localStorage`). Fila, ranking e configurações se perdem se o cache do OBS for limpo e não ficam acessíveis pelo celular.
4. **Toda a lógica está no cliente**: limites, permissões e votação podem ser inspecionados. (Os cargos vêm das badges do IRC, que são confiáveis, mas a regra é pública.)
5. **Piped público** para a busca: instável, pode sair do ar a qualquer momento e não é uma integração autorizada.
6. **Reprodução oculta no modo compacto** (player fora da tela) e **leitura de playlist com player escondido**: violam a regra do YouTube de player visível ≥ 200×200 ([Required Minimum Functionality](https://developers.google.com/youtube/terms/required-minimum-functionality)).
7. Vários overlays abertos (OBS + navegador) = **reprodução duplicada** e filas divergentes.
8. O limite de duração só vale depois que a música começa a tocar.
9. O histórico do "voltar" se perde ao recarregar.
10. `innerHTML = ''` é o único uso de innerHTML, sem dado externo. Os textos do chat entram por `textContent` (sem XSS).
11. Sem resposta no chat: o espectador só tem feedback se estiver olhando a live.

## 5. Plano de migração (resumo; detalhes em `ROADMAP.md` e `DECISIONS.md`)

| Legado | Destino |
|---|---|
| `fila`, `atual`, `votos`, `reserva`, `podio`, `configuracoes` (localStorage) | Estado do canal no servidor (`packages/music-engine`), com snapshot no Postgres e eventos em `MusicEvent` |
| `comando()`, `pedir()`, `pular()`, `removerPlaylist()` | `music-engine` (puro, testado) |
| `idDoLink`, `spotifyDoLink`, `listaDoLink`, `limparTitulo`, `lerLrc`, `escolherLetra` | `music-engine/src/links.ts` e `lyrics.ts` (migrados com os mesmos autotestes) |
| `buscarMusica` (Piped) | **YouTube Data API v3** (`search.list` + `videos.list`) com chave no servidor |
| `idsDaPlaylist` (player escondido) | **YouTube Data API** `playlistItems.list` no servidor |
| Relacionadas (Mix RD) | **Removida.** Mixes `RD…` não são acessíveis pela Data API, e o único jeito era o player escondido. Documentado. |
| `titulo()` oEmbed | Mantido, no servidor (sem CORS), com timeout de 5 s e a regra 401/404/410 do Dragão |
| `buscarLetra` | Servidor, desligado por padrão (licença das letras) |
| IRC anônimo | **EventSub `channel.chat.message`** (WebSocket) com o token do streamer + **Send Chat Message API** para respostas |
| Player YouTube no overlay | Mantido no overlay: o servidor manda tocar, o overlay devolve ended/error/started/progress com `playId` (sem eventos duplicados) |
| Vários overlays | Só a primeira conexão vira "player". As demais são espelhos sem player. |
| Modo compacto sem vídeo | Modos Compacto/Minimalista **mantêm o player visível ≥ 200×200** (mínimo validado no editor) |
| Mutar no OBS → pausar (WebSocket + senha) | Substituído por **pausar quando a fonte fica oculta** (`obsSourceVisibleChanged`, API da fonte de navegador do OBS, sem senha) |
| `Live.avisar` | Eventos de domínio do canal (`music.started` etc.) no barramento do servidor, prontos para os futuros widgets |
| Diálogo ⚙ + botões mini + formulário no hover | Painel web (desktop/celular). O overlay fica só de exibição. |
| Temas em CSS | Presets de dados (`packages/contracts/src/themes.ts`) renderizados por um único renderer |
