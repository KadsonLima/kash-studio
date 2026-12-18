# Guia para agentes e contribuidores

## Regras do projeto
- **Nada de credenciais no código ou na URL do widget.** Segredos só em `.env` (fora do git). O token do overlay é aleatório, revogável e só permite assistir ao próprio canal e reportar eventos do player.
- **Permissões são decididas no servidor.** Cargos vêm das badges do EventSub (Twitch), nunca do navegador. O painel só envia ações; a API confere a sessão e o dono.
- **O editor trabalha com dados.** O design do widget é JSON validado por `DesignSchema` (`packages/contracts/src/design.ts`). Nunca aceite HTML, CSS ou JS do usuário. Novos campos entram no esquema com `.strict()`.
- **Sem contornar regras do YouTube.** O player é sempre visível, ≥ 200×200 e único por página. Os modos compacto e minimalista são só visuais.
- **Não altere `legacy/`** nem os originais em `/home`.
- **Não invente resultados.** Se algo não foi testado (Twitch real, OBS real), diga isso no código/documentação.
- Integrações sem credencial: estrutura real + mock claramente identificado + documentação da configuração.

## Onde fica cada coisa
- Regra de negócio da fila → `packages/music-engine/src/engine.ts` (puro, testável sem rede). Rede e banco entram por `Resolver`/`Effects`.
- Formatos compartilhados (API ↔ web ↔ overlay) → `packages/contracts`. Mudou um formato? Mude aqui e deixe o TypeScript apontar os usos.
- Estado por canal em memória + persistência → `apps/api/src/runtime.ts`.
- Limites por plano → só `apps/api/src/plans.ts` (`limitsFor`).
- Componentes de UI → `apps/web/src/shell/ui.tsx`; renderização do widget (painel, editor, overlay e landing usam o mesmo) → `apps/web/src/widget/Renderer.tsx`.

## Antes de entregar
```bash
npx tsc -p packages/contracts && npx tsc -p packages/music-engine && npx tsc -p apps/api && npx tsc -p apps/web
npm test
npm run build -w @kash/web
```
Mutações na API exigem o cabeçalho `x-kash: 1` (CSRF). Testes de API usam o banco `kash_test`.
