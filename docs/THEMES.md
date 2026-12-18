# Temas

Um tema é só dados: uma paleta + uma "aparência" (fonte, inclinação, listras, brilho da barra) usada para montar componentes. Código: `packages/contracts/src/themes.ts`.

| Tema | Origem | Paleta (accent / accent2 / texto / fundo) | Aparência |
|---|---|---|---|
| Clássico | `musica-overlay.html` | `#FFBF00` / `#E5A000` / `#F5F5F5` / `#121212` | Inter, cantos arredondados, sem inclinação |
| Dragão | `musica-overlay-dragao.html` | `#FF6675` / `#B80F27` / `#FF6675` / `#0B0708` | Barlow Semi Condensed itálico, inclinação −9°, listras diagonais, brilho na barra |
| Reborn | `musica-overlay-reborn.html` | `#FFFFFF` / `#6EC1FF` / `#FFFFFF` / `#0A1838` | Igual ao Dragão em azul-escuro |

As cores e medidas vieram das variáveis CSS e da geometria do legado (ver LEGACY_ANALYSIS.md).

## Apresentações
`buildPreset(theme, presentation)` gera um design completo:
- **Completo** (820×520): ranking, card com vídeo, letra, comandos, notificações, avatares opcionais. É o layout do legado.
- **Compacto** (640×330): card com vídeo 200×200 visível.
- **Minimalista** (560×240): só o essencial, vídeo 200×200.

Compacto e minimalista são **só visuais**: o player continua visível e com o tamanho mínimo exigido pelo YouTube.

## No produto
- `/music/themes`: aplica um tema/apresentação ao rascunho (ou direto, com "Aplicar", que também publica), e lista as personalizações salvas (salvar, abrir no editor, publicar, renomear, duplicar, excluir).
- O editor pode restaurar um componente para a aparência do tema.

## Criar um tema novo
Adicione uma entrada em `THEMES` (nome, descrição, paleta, aparência) e o ID em `THEME_IDS`. Os presets e o editor passam a oferecê-lo sem outras mudanças. Rode `npm test` (os testes validam todos os presets contra o esquema).
