# Editor visual

Rota `/music/editor`. Código: `apps/web/src/editor/` (estado em `store.ts`, tela em `Editor.tsx`, propriedades em `Inspector.tsx`). O desenho é feito pelo **mesmo** `Renderer.tsx` usado no OBS, na landing e no painel: o que aparece no editor é o que vai para a live.

## Modelo de dados
O design é um JSON validado por `DesignSchema` (`packages/contracts/src/design.ts`):

- `canvas` {width, height}: tamanho da fonte de navegador no OBS.
- `palette`: 6 cores nomeadas (`accent`, `accent2`, `text`, `dim`, `bg`, `surface`). Componentes podem usar `$accent` etc. e mudam juntos.
- `states`: `hideWhenIdle`, textos de fila vazia.
- `components[]` (até 80): `type` (18 tipos: painel, vídeo, capa, título, artista, quem pediu, progresso, tempo, votos, tamanho da fila, próxima, ranking, letra, comandos, notificações, imagem, texto, indicador), posição/tamanho, rotação, inclinação, opacidade, `showWhen` (sempre/tocando/vazio), animação de entrada, `box` (preenchimento sólido/gradiente/listras, borda, raio, sombra), `text` (fonte de uma lista fixa, tamanho, peso, cor, alinhamento, itálico, caixa alta, espaçamento, sombra) e `props` específicas com `.strict()`.

**Não existe campo de HTML, CSS ou script.** Cores são hex/`$paleta`/`transparent`; fontes vêm de uma lista; imagens são IDs de arquivos do próprio usuário (a API confere o dono ao salvar).

### Regras do vídeo
Exatamente um componente `video`, com no mínimo 200×200, sempre visível, opacidade 1. O editor não deixa apagar, esconder ou duplicar; a API rejeita um design que viole isso.

## Funções
- Camadas: adicionar, reordenar, renomear, travar, esconder, selecionar.
- Canvas: arrastar e redimensionar, zoom (ajustar/50–200%), grade de 8 px e guias com snap nas bordas/centros do canvas e dos outros componentes.
- Propriedades: tudo acima, alinhar ao canvas, copiar/colar estilo, restaurar o componente ao do tema, duplicar, excluir.
- Prévia por estado (tocando, pausado, fila vazia, playlist reserva) e pré-visualização em tela cheia.
- Desfazer/refazer (edições contínuas como arrastar viram um passo só).
- Salvar rascunho → **Publicar**. Só o publicado vai para o OBS. A URL não muda.

## Atalhos
| Tecla | Ação |
|---|---|
| Ctrl/⌘+Z, Ctrl/⌘+Shift+Z ou Ctrl/⌘+Y | Desfazer / refazer |
| Setas (Shift = 10 px) | Mover o selecionado |
| Ctrl/⌘+D | Duplicar |
| Delete/Backspace | Excluir (exceto o vídeo) |
| Esc | Tirar a seleção |

## Adicionar um tipo de componente
1. `COMPONENT_TYPES` + props em `design.ts` (com `.strict()` e limites).
2. Aparência padrão por tema em `newComponent` (`themes.ts`).
3. Desenho em `Renderer.tsx` (`Content`), rótulo em `TYPE_LABEL` (`Inspector.tsx`), campos específicos no `Inspector`.
4. Teste em `packages/contracts/test`.
