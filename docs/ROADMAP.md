# Roadmap

## Fase 0 — Fundação ✅
Análise do legado, monorepo, contratos Zod, motor de música com testes, Postgres/Prisma.

## Fase 1 — MVP ✅ (código) / ⏳ (validação real)
Login Twitch, chat via EventSub, fila e controles, widget com token, editor visual, 3 temas, permissões, comandos, playlists, arquivos, estatísticas, admin, Docker.

**Falta para dar o MVP como validado:**
1. Criar o app na Twitch e testar login + leitura/resposta no chat com uma conta real.
2. Gerar a chave da YouTube Data API e testar busca por nome e playlists.
3. Testar o widget dentro do OBS (fonte de navegador, áudio, ocultar/mostrar fonte).
4. Revisão jurídica de privacidade/termos.
5. Implantar atrás de HTTPS (ver DEPLOYMENT.md).

## Fase 2 — Polimento
- Aprovação manual de pedidos; textos das respostas editáveis.
- Testes E2E (Playwright) no CI.
- Build compilado da API (imagem menor, sem `tsx`).
- Métricas/alertas (uso da cota do YouTube já é contado em `apiUsage`).

## Fase 3 — Crescer
- Planos pagos e diferenças por plano.
- S3 + CDN para arquivos; várias instâncias da API (estado em Redis ou canal fixo por instância).
- Pontos do canal como pedido; outros módulos do Jamaica Studio (alertas, metas) reaproveitando login, editor e renderizador.
