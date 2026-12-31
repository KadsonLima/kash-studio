# Instalar no OBS

> **Estado:** a página do widget foi testada no Chromium (o mesmo motor da fonte de navegador do OBS), incluindo o iframe do YouTube. **Não foi testada dentro do OBS** neste ambiente. O passo a passo também está no painel em **Instalar no OBS** (`/music/setup`), com o status da conexão ao vivo.

1. No painel, clique em **Copiar URL do OBS**. A URL é única do canal (`/overlay/music/<token>`), não dá acesso ao painel e pode ser trocada em Configurações. Não mostre na live.
2. No OBS (28+), na cena: **+ → Navegador** (Browser). Nome: "Jamaica Music".
3. Em **URL**, cole o endereço. Desmarque "Arquivo local".
4. **Largura/Altura** = tamanho do widget publicado (aparece em Temas ao escolher o formato; ex.: Completo 820×480, Faixa larga 920×320). O fundo já é transparente; não precisa de CSS.
5. Marque **Controlar áudio pelo OBS** para a música aparecer no mixer.
6. Se a música deve continuar em outras cenas, desmarque **Desligar a fonte quando não estiver visível**. Para pausar quando a fonte some, ligue "Pausar quando a fonte for ocultada no OBS" em **Permissões e regras** (usa o evento `obsSourceVisibleChanged` do OBS).
7. Teste: mande `!musica <link>` no chat ou use o **Simulador** na página Fila. O painel mostra "No ar" quando o widget conecta.

## Regras
- **Uma fonte tocando.** Com várias fontes abertas, só a primeira toca; as outras espelham.
- **O player do YouTube fica visível**, com no mínimo 200×200. Não esconda nem encolha a fonte para "tocar só o áudio": isso viola as regras do YouTube.
- Mudou o visual? **Publique** no editor. A fonte atualiza sozinha, sem trocar a URL.
- Trocou a URL? A antiga para de funcionar na hora: cole a nova no OBS.
- A senha do WebSocket do OBS **não** é usada nem pedida pelo Jamaica Studio.

## Problemas comuns
| Sintoma | Causa provável |
|---|---|
| "Este link do widget foi trocado" | A URL foi trocada em Configurações. Copie a nova |
| Widget aparece, mas sem som | "Controlar áudio pelo OBS" ligado e a fonte mutada no mixer, ou outra fonte do widget é a que toca |
| Vídeo "indisponível" e a música pula | O dono do vídeo bloqueou a incorporação. O Jamaica Studio pula e avisa no chat |
| Nada muda ao publicar | Fonte com cache antigo: clique em "Atualizar cache da página atual" nas propriedades da fonte |

## Transição de cena (Stinger)
O OBS não aceita link em transição, só arquivo de vídeo. A página **Transições** gera esse arquivo no navegador.
1. Em `/transitions`, monte a animação e clique em **Baixar para o OBS**. Precisa de Chrome ou Edge no computador (WebCodecs com VP9).
2. No OBS: **Transições de cena → + → Stinger**, escolha o arquivo e deixe **Tipo de ponto de transição** em **Tempo**.
3. Em **Ponto de transição**, use o valor mostrado na página (sempre a metade da duração, quando a tela está toda coberta).
