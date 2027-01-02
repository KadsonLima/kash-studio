# Changelog

## 0.20.10
- Comandos de voz: o DJ entende muito mais jeitos de pedir a mesma coisa ("bota outra", "tá baixinho", "deixa em oitenta", "mete um Djavan") e deixa de obedecer a frases do jogo ("pula o muro", "abaixa a arma").
- "Volta o som" depois de "muta" devolve o volume de antes.
- Depois de uma atualização ou queda de internet, o widget que voltou travado se destrava sozinho.

## 0.20.9
- Antes de uma atualização, o chat dos canais em uso recebe um aviso de que a música pode travar por alguns segundos, com um resumo do que mudou.
- Comandos de voz: mais jeitos de pular ("quero pular a música", "mano, pula essa"), e "para pular a música" não pausa mais.
- O DJ pode falar quando alguém do chat adiciona ou pula uma música, com um tempo mínimo entre as falas. Vem desligado.
- O chat pode conversar com o DJ escrevendo `!dj` e a frase. Vem desligado; o dono escolhe quem pode e o tempo entre as respostas. Só conversa: não dá comandos.

## 0.20.8
- O DJ entende a conversa pelo assunto da frase quando é chamado pelo nome, e mais jeitos de dar os comandos. O papo continua por alguns segundos sem repetir o nome, e dá para repetir o que ele não entendeu.

## 0.20.7
- Página Voz do DJ: todos os comandos de voz, os assuntos de conversa, um exemplo do que ele responde na voz escolhida e quando ele fala ou fica quieto.

## 0.20.6
- Quem recebe o papel Gravador de voz vê a página Gravar voz sem precisar atualizar o site: ela aparece logo abaixo de Painel, e o Painel avisa.

## 0.20.5
- Teclas: cada uma aceita o link de uma imagem, além do arquivo. Vários links colados juntos enchem as teclas vazias. Dá para arrastar a imagem direto de outro site.

## 0.20.4
- Mais duas vozes no DJ, neutras e tranquilas: Raquel e Fernando, com 133 falas cada, feitas com IA na ElevenLabs.

## 0.20.3
- Voz da Ana Alice no DJ: 133 falas, feitas com IA na ElevenLabs.

## 0.20.2
- Conversa com o DJ por voz: 28 assuntos ("DJ, tudo bem?", "DJ, conta uma piada", "valeu, DJ") e mais falas em cada comando. Quando ele pergunta, dá para responder sem chamar de novo. Os textos das falas ficam em `apps/web/src/recorder/falas.json`.
- Página Gravar voz: quem tem o papel Gravador de voz grava as falas do DJ no site, depois de autorizar o uso. Nada toca antes de um administrador ouvir, aprovar e liberar a voz em Administração.
- Voz do DJ: o streamer escolhe quem é o DJ. As vozes ficam em `apps/web/src/assets/dj/<voz>/`; só aparecem no painel as que têm gravações.

## 0.20.1
- Teclas com imagem: a letra pode ser arrastada para qualquer lugar da tecla, com tamanho e giro próprios em cada uma, 5 fontes e o efeito de letra cortada.
- Com mais de um widget de música aberto no OBS, se o que toca travar, outro assume o som sozinho em cerca de 20 segundos, do mesmo ponto da música.
- Botão Destravar no player do painel: passa o som para outro widget aberto ou, se só houver um, recarrega o vídeo nele, do mesmo ponto.
- Depois de uma atualização do servidor, o som volta para o widget que estava tocando, mesmo que outro reconecte antes.

## 0.20.0
- Voz do DJ: o widget de música responde em voz alta aos comandos de voz do streamer, com falas variadas e outras para quando os comandos vêm seguidos. Os comandos do chat não fazem ele falar. A música abaixa enquanto ele fala. Liga e desliga em Fila e player; vem desligada.

## 0.19.0
- Quem conecta a Twitch pela primeira vez já começa com os comandos do chat e as respostas ligados. Quem já tinha conta continua como estava. Dá para desligar em Integrações.

## 0.18.0
- Teclas: "Uma imagem em cada tecla". Clique na tecla, escolha qualquer foto ou splash art e arraste para enquadrar. Sem Photoshop e sem nome de arquivo certo.
- Nas teclas com imagem dá para ajustar brilho, cor de cada tecla, movimento, zoom, velocidade, borda, sombra e letra, ou partir de um dos quatro estilos prontos.

## 0.17.1
- Estatísticas: as barras de "Pedidos por hora" voltaram a mostrar a altura certa. Antes apareciam todas achatadas.

## 0.17.0
- Página inicial: vídeo de apresentação no começo, ao lado do título. Só baixa quando a pessoa aperta o play. As telas são do site, com chat, músicas e jogo fictícios.

## 0.16.1
- Prévia do link no Discord, WhatsApp e X: título, lista do que dá para fazer, imagem e cor da marca. Ainda não conferida no Discord real.

## 0.16.0
- Mensagens por voz: diga a palavra de chamada e "site", e o link vai para o chat pela sua conta. A mensagem pode ser trocada, e dá para criar até 10, em Fila e player.

## 0.15.0
- Controle: L1, R1 e os gatilhos só acendem, sem o efeito ao apertar.
- Teclas: dois desenhos prontos no estilo cyberpunk jamaicano, um que acende em amarelo e outro em vermelho.
- Teclas: o efeito ao apertar agora fica logo abaixo da prévia, e as instruções do OBS foram para o fim da página.

## 0.14.0
- Teclas e Controle: efeito ao apertar (onda, faíscas, clarão ou notas musicais), com cor, cores variadas e tamanho. Funciona em qualquer visual, até no desenho enviado. Vem desligado.

## 0.13.0
- O Kash Studio agora se chama Jamaica Studio, com logo, ícone e cores novas (verde, amarelo e preto). Os temas dos widgets não mudaram. Links, teclas e configurações salvas continuam valendo.

## 0.12.1
- Comandos de voz: a palavra de chamada também pode ser trocada na janelinha. "Cloud", "Claude", "Cláudio" e "Cláudia" valem como a mesma palavra, porque o navegador escreve de um jeito ou de outro.

## 0.12.0
- Comandos de voz em uma janelinha própria (`/voz`), sem o painel aberto. O script `kash-atalhos.lua` pode abrir essa janela junto com o OBS e fechar no fim. Vem desligado.
- Só uma janela do Kash Studio escuta por vez, para um comando não valer duas vezes.

## 0.11.0
- Comandos de voz em Fila e player: pedir, pular, voltar, pausar, volume e bloquear pelo microfone, depois de uma palavra de chamada. Usa o reconhecimento de voz do navegador.

## 0.10.0
- Fila e player: botões de retroceder e avançar 10 segundos e atalhos de teclado (N, P, J, K, L).
- Atalhos durante o jogo: script `kash-atalhos.lua` para o OBS, com teclas escolhidas nas configurações do OBS.
- Voltar agora inclui as músicas automáticas e nunca traz de volta uma música bloqueada.

## 0.9.0
- Playlists: com a fila vazia e a playlist reserva desligada, o canal pode continuar com músicas parecidas com a última que tocou. Vem desligado. Respeita músicas e palavras bloqueadas e a duração máxima, e não repete o que tocou há pouco.

## 0.8.1
- Corrigido: pular músicas podia deixar a próxima pausada. O YouTube avisa a pausa da música antiga já com a nova carregada; agora só conta a pausa de uma música que começou, e que dura. Vale também para widgets já abertos no OBS.
- Fila e player: botão para bloquear a música que está tocando, e uma lista das últimas que tocaram com o mesmo botão. Um clique, com opção de desfazer.

## 0.8.0
- Transições: nova página para criar a animação de troca de cena do OBS (Stinger). 16 modelos e 16 formatos, com cores, camadas, fundo, logo, texto, partículas, estampa, som e tempo ajustáveis. O navegador gera um WebM (VP9 com transparência e som) e mostra o ponto de transição. Até 20 transições salvas.
- Playlists: um link com música e playlist juntas (`watch?v=…&list=…`) agora traz a playlist inteira, e a página diz quantas músicas entraram e quantas ficaram de fora.
- Meus arquivos: aceita sons curtos (WAV de até 10 segundos, convertidos pelo navegador).

## 0.7.0
- Letra sincronizada: vale para qualquer música (antes, só para vídeos com "lyric" ou "letra" no título), usa o canal do vídeo para achar o artista e prefere o tempo do próprio clipe. Sem uma letra confiável, não mostra nada.
- Corrigido um erro raro ao abrir uma página de widget duas vezes ao mesmo tempo na primeira visita.
- Fila e player: cartão da letra, com a chave, o que foi encontrado e o ajuste de tempo, salvo por vídeo.

## 0.6.0
- Respostas no chat: dizem quem adicionou qual música e a posição na fila; votar, pausar e continuar também respondem. A opção de ligar e desligar aparece em Comandos, e o simulador mostra o que foi (ou não) enviado e por quê.

## 0.5.0
- O tema azul-escuro agora se chama Oceano.
- Teclas na tela: widget de WASD e outras teclas, lidas por um script do próprio OBS (Windows). Aceita o desenho da pessoa: um para todas as teclas ou um por tecla.

## 0.4.1
- Arte própria: o que não for enviado vem do modelo padrão, então dá para mandar só o corpo.

## 0.4.0
- Controle na tela: oito visuais realistas (Xbox One, DualShock 4 e DualSense) do projeto aberto e7d/gamepad-viewer, licença MIT.
- Controle com a sua arte: baixar um modelo em PNG separados, editar e enviar as peças de volta.

## 0.3.0 — 2026-12-30
- Novo widget **Controle na tela**: mostra botões e analógicos na live (Xbox, PlayStation, Switch Pro; três estilos; nove cores prontas). A leitura acontece no OBS, nada do que é apertado vai para o servidor.
- O link de um tipo de widget não serve mais para abrir a conexão de outro.

## 0.2.1 — 2026-12-30
- Domínio: o Kash Studio passa para `jamaicarp.com`, com o site do Jamaica RP em `/rp/`. O endereço antigo segue servindo o widget do OBS (`infrastructure/nginx/jamaicarp.com.conf`). Exige `https://jamaicarp.com/api/auth/twitch/callback` cadastrado no app da Twitch.

## 0.2.0 — 2026-12-30
- Aviso no painel quando o chat da Twitch falha, com a causa e o que fazer. Antes, a causa era trocada por "reconectando" logo em seguida.
- Entrar de novo com a Twitch reconecta o chat na hora, mesmo depois de o acesso ter sido removido.
- Página inicial com um botão para o site do Jamaica RP.
- Fila: música que fica 90 s sem andar é pulada (no máximo duas seguidas); transmissões ao vivo são recusadas; o fim de uma música durante uma queda de conexão é avisado na volta.
- Widget: se o YouTube falhar ao carregar, tenta de novo até conseguir (antes ficava mudo para sempre); letra e ranking vazios não deixam mais uma faixa sem nada.
- Widget: volta a tocar depois de virar espelho; a mesma página retoma o lugar ao reconectar; recarregar continua de onde estava e respeita a pausa; "pausar quando ocultada" volta a tocar ao reaparecer.
- Busca: falha ou cota do YouTube não é mais tratada como música inexistente; buscas repetidas são reaproveitadas; nomes com "youtube" ou "spotify" são aceitos.
- Painel: listas de bloqueio aceitam Enter; salvar envia só o que mudou; "hoje" segue o fuso de quem usa; reordenação recusada volta à ordem real; imagem em uso não pode ser apagada.
- Ranking não conta duas vezes ao voltar; playlist reserva mostra títulos, respeita bloqueios e não perde o lugar depois de um erro.
- Visual: seis formatos novos (Faixa larga, Vertical, Quem pediu, Cinema, Fila, Rodapé) e seis cores novas (Neon, Roxo, Ouro, Arcade, Pôster, Claro), em qualquer combinação. Títulos sem "(Official Video)" e artista separado. Texto do Dragão em branco.
- Temas sem a barra de comandos (continua disponível no editor). Widgets já publicados não mudam sozinhos.

## 0.1.0 — 2026-12-11
Primeira versão do Kash Studio / Kash Music, a partir dos três widgets em `legacy/`.

- Monorepo: `packages/contracts`, `packages/music-engine`, `apps/api`, `apps/web`.
- Motor de música único com os três temas como dados (Clássico, Dragão, Oceano) e três apresentações.
- Login com a Twitch, chat via EventSub, respostas via Helix (não validados com a Twitch real).
- Painel: fila, simulador de chat, editor visual, temas, playlists, comandos, permissões, arquivos, estatísticas, integrações, guia do OBS, configurações, admin.
- Widget do OBS com token revogável, papéis player/mirror e `playId`.
- Docker (postgres + api + nginx com CSP).
- Mudanças em relação ao legado: Piped → YouTube Data API; player sempre visível (≥ 200×200); mix de relacionadas → playlist reserva; canal fixo → login.
- Correção encontrada no teste no navegador: uma fonte do OBS que fechava durante a conexão ficava registrada como player e impedia as outras de tocar.
