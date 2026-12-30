# Temas

Um tema é só dados: uma paleta + uma "aparência" (fonte, inclinação, listras, brilho da barra) usada para montar componentes. Código: `packages/contracts/src/themes.ts`.

| Tema | Origem | Paleta (accent / accent2 / texto / fundo) | Aparência |
|---|---|---|---|
| Clássico | `musica-overlay.html` | `#FFBF00` / `#E5A000` / `#F5F5F5` / `#121212` | Inter, cantos arredondados, sem inclinação |
| Dragão | `musica-overlay-dragao.html` | `#FF6675` / `#F0485C` / `#FFFFFF` / `#0B0708` | Barlow Semi Condensed itálico, inclinação −9°, listras diagonais, brilho na barra |
| Oceano | `musica-overlay-reborn.html` | `#FFFFFF` / `#6EC1FF` / `#FFFFFF` / `#0A1838` | Igual ao Dragão em azul-escuro |

Também há Neon, Roxo, Ouro, Arcade, Pôster e Claro, criados aqui. As medidas dos três primeiros vieram do legado (ver LEGACY_ANALYSIS.md); no Dragão o texto passou de vermelho para branco, para dar leitura. Um teste exige contraste mínimo de 4,5 em todos os temas.

## Apresentações (formatos)
`buildPreset(theme, presentation)` gera um design completo. Qualquer tema funciona com qualquer formato:

| Formato | Tamanho | Conteúdo |
|---|---|---|
| Completo | 820×480 | ranking, card com vídeo, letra, notificações, avatares opcionais (layout do legado) |
| Faixa larga | 920×320 | vídeo, música e próximas da fila lado a lado |
| Vertical | 400×430 | card em pé |
| Quem pediu | 400×460 | destaque para a pessoa, com pedidos e posição no ranking |
| Cinema | 672×536 | vídeo 640×360 |
| Fila | 420×588 | card em pé com as próximas cinco |
| Rodapé | 1280×336 | largura toda, notificações acima da faixa |
| Compacto | 640×330 | card com vídeo 200×200 |
| Minimalista | 560×240 | sem fundo, vídeo 200×200 |

Nada cobre o player, que respeita o tamanho mínimo exigido pelo YouTube (há teste para isso).

## No produto
- `/music/themes`: aplica um tema/apresentação ao rascunho (ou direto, com "Aplicar", que também publica), e lista as personalizações salvas (salvar, abrir no editor, publicar, renomear, duplicar, excluir).
- O editor pode restaurar um componente para a aparência do tema.

## Criar um tema novo
Adicione uma entrada em `THEMES` (nome, descrição, paleta, aparência) na mesma lista. Os presets e o editor passam a oferecê-lo sem outras mudanças. Rode `npm test` (os testes validam todos os presets contra o esquema).
