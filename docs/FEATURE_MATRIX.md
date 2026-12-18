# Matriz de funcionalidades

Legenda: **Feito** = implementado e coberto por teste automatizado ou verificado no navegador · **Feito (sem teste real)** = código pronto, depende de credencial/ambiente que não existia aqui · **Demo** = só demonstração, dados fictícios · **Pendente** = não implementado.

## Do legado para a plataforma

| Funcionalidade do legado | Agora | Estado |
|---|---|---|
| `!musica`/`!música`/`!sr` com link do YouTube (todos os formatos de URL) | Igual, nomes e aliases configuráveis | Feito |
| Pedido por nome (Piped público) | YouTube Data API v3 (`search.list`) com chave do operador | Feito (sem teste real; sem chave o painel avisa) |
| Faixa do Spotify → título → busca | Igual (oEmbed do Spotify) | Feito |
| Playlist do YouTube (player escondido) | `playlistItems.list` da Data API | Feito (sem teste real) |
| Vídeo bloqueado/removido (regra 401/403/404/410 do Dragão) | Igual, no oEmbed | Feito |
| Limite por pessoa, duração mín./máx., duplicadas | Regras no painel | Feito |
| Prioridade de mod/VIP | Permissão `priority` por cargo | Feito |
| `!pular` com votação, pular direto | Permissões `skipDirect` / votos configuráveis | Feito |
| `!remover`, `!removerplaylist` | Igual | Feito |
| `!pausar`, `!continuar`, `!volume`, `!limpar` | Igual, com permissão por cargo | Feito |
| `!fila`, `!tocando`, `!top`, `!ajuda` | Igual, com cooldown | Feito |
| Ranking Top 3 (pódio) | Componente `ranking`; zera pelo painel | Feito |
| Letra sincronizada (lrclib) | Igual, opcional | Feito |
| Toasts de aviso | Componente `notifications` + respostas no chat | Feito |
| Mix "relacionadas" (`RD…`) quando a fila acaba | **Removido** (dependia do comportamento do player). Substituído pela playlist reserva | Feito (reserva) |
| Modo compacto com player fora da tela | **Removido** (viola regras do YouTube). Compacto agora é um layout visível com vídeo ≥ 200×200 | Feito |
| Atalho de mudo do OBS | Pausar quando a fonte fica oculta (`obsSourceVisibleChanged`) | Feito (sem teste no OBS) |
| `live.js` / `window.Live.avisar` | Eventos por WebSocket para o painel | Feito |
| Canal fixo no código (`MEU_CANAL`) | Canal vem do login com a Twitch | Feito (sem teste real) |
| Chat lido via IRC anônimo | EventSub WebSocket com token do streamer | Feito (testado com servidor falso) |

## Novas

| Área | Estado |
|---|---|
| Login com Twitch (OAuth, state em cookie, sessão httpOnly 30 dias, sair de todos os aparelhos) | Feito (sem teste real); login local para dev testado |
| Isolamento entre usuários (fila, widget, arquivos, estatísticas) | Feito, com teste |
| Fila no painel: arrastar para reordenar, remover, mandar para o topo, tocar agora, bloquear, buscar, histórico, celular | Feito |
| Simulador de chat (testar comandos com qualquer cargo, só no próprio canal) | Feito |
| Matriz de permissões por cargo (12 permissões × 5 cargos) | Feito, com teste |
| Comandos: nome, aliases, cooldown, ligar/desligar | Feito |
| Playlists do usuário + playlist reserva (embaralhar, ceder a vez a pedidos) | Feito; importação do YouTube depende da chave |
| Editor visual: camadas, arrastar/redimensionar, zoom, grade/guias com snap, propriedades, desfazer/refazer, copiar estilo, prévia por estado, rascunho/publicar | Feito (verificado no navegador) |
| Galeria de temas: 3 originais × 3 apresentações, salvar/duplicar/restaurar personalizações | Feito |
| Arquivos (PNG/GIF/JPEG/WebP): conferência dos bytes, dimensões ≤ 4096, cota por plano, categorias | Feito, com teste |
| URL do OBS com token revogável (trocar derruba as fontes antigas) | Feito, com teste |
| Estatísticas (pedidos, participantes, tempo tocado, top músicas/DJs, por dia, fuso do usuário) | Feito |
| Integrações (Twitch ligar/desligar respostas, desconectar com revogação) | Feito (sem teste real) |
| Guia de instalação no OBS | Feito |
| Painel admin: usuários, bloquear, plano, modo manutenção, aviso global, log de auditoria | Feito |
| Excluir conta (apaga dados e revoga tokens) | Feito |
| Landing com demonstração | Demo (dados fictícios, sem áudio) |
| Privacidade e termos | Rascunho, **precisa de revisão jurídica** |
| Docker (postgres + api + nginx com CSP) | Feito, testado localmente |

## Pendentes
- Aprovação manual de pedidos antes de entrar na fila.
- Textos das respostas do chat editáveis pelo streamer (hoje fixos em `engine.ts`).
- Resgates de pontos do canal (channel points) como forma de pedido.
- Cargo "seguidor" (ver DECISIONS §10).
- Diferença visual por plano (`branding` existe em `plans.ts`, mas ainda não muda nada na tela).
- Pagamentos/assinatura premium (o plano é trocado pelo admin).
- Armazenamento S3 e várias instâncias da API.
- Testes de ponta a ponta automatizados no navegador (hoje: verificação manual com Playwright).
