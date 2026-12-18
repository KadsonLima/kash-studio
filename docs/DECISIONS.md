# Decisões

Cada decisão com o motivo e quando revisitar.

## 1. Fastify em vez de NestJS
O pedido sugeria NestJS "ou equivalente". A API é pequena (≈50 rotas), e a regra de negócio mora num pacote puro (`music-engine`). Fastify dá validação rápida, WebSocket, multipart e rate limit com plugins oficiais, sem decorators/DI. **Revisitar** se o número de módulos/equipes crescer a ponto de módulos do Nest ajudarem.

## 2. Zod como fonte única dos formatos
Os mesmos esquemas validam a API, o painel e o overlay (`packages/contracts`). Zod 4 (o 3 tinha um alerta de segurança, GHSA-mrhx-c7xc-m3w5).

## 3. Sem Redis no MVP
Um processo guarda o estado de cada canal em memória e persiste snapshot + eventos no Postgres. Redis só traria benefício com várias instâncias. **Revisitar** ao precisar de mais de uma instância da API.

## 4. Disco local em vez de S3
Uploads ficam em `STORAGE_DIR`, servidos por `/media/:id` com validação de dono na listagem, `nosniff` e CSP `sandbox`. A troca para S3 se limita a `routes/assets.ts`. **Revisitar** ao rodar mais de uma instância ou ao precisar de CDN.

## 5. Um app web, não `apps/overlay` separado
O overlay compartilha o renderizador com o editor e a landing (o que você vê no editor é o que vai para o OBS). Lazy loading deixa a página do overlay pequena. Um app separado duplicaria o renderizador.

## 6. `tsx` em produção
Os pacotes são consumidos como TypeScript (sem build por pacote). A imagem roda `tsx`. É mais simples e o custo é só o startup. **Revisitar** com um build (`tsup`/`tsc`) quando o tamanho da imagem ou o tempo de start importarem.

## 7. YouTube Data API em vez do Piped público
O legado usava uma instância pública do Piped (terceiro, sem garantia, sem termos). Agora: YouTube Data API v3 com chave do operador. Sem chave, só links (oEmbed) funcionam, e o painel diz isso.

## 8. Player sempre visível (≥ 200×200)
As regras de funcionalidade mínima do YouTube exigem player visível, com pelo menos 200×200, e no máximo um player com autoplay por página. O "modo compacto" do legado (player fora da tela) e o leitor de playlist escondido foram removidos. O esquema do design rejeita um vídeo menor, invisível ou duplicado.

## 9. EventSub em vez de IRC
A Twitch recomenda EventSub para ler o chat. O app usa `channel.chat.message` com token do próprio streamer (escopos `user:read:chat` e `user:write:chat`), sem conta de bot separada.

## 10. Sem cargo "seguidor"
As badges do chat não dizem se alguém segue o canal; descobrir exigiria uma chamada de API por mensagem. Ficou fora; os cargos são broadcaster, moderator, vip, subscriber, everyone.
