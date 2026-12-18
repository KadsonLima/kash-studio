# Segurança

## Modelo
| Quem | O que pode |
|---|---|
| Visitante | Landing, termos, `/media/:id` (arquivos públicos por UUID), `/api/system`, `/api/health` |
| Streamer (sessão) | Tudo do **próprio** canal. O dono vem sempre da sessão; nenhuma rota aceita ID de outro usuário |
| Fonte do OBS (token) | Ver o widget do próprio canal; se for o player, reportar `started/progress/ended/error/paused` da música atual (`playId`). **Nada** de fila, configurações ou conta |
| Espectador (chat) | O que a matriz de permissões do streamer permitir. Cargos vêm das badges que a Twitch envia no EventSub, nunca do navegador |
| Admin (`ADMIN_LOGINS` ou `role=admin`) | Painel admin; toda ação vai para o `AuditLog` |

## Controles implementados
- **Sessão:** token aleatório de 32 bytes em cookie httpOnly, SameSite=Lax, Secure sob HTTPS; no banco só o SHA-256. 30 dias; "sair de todos os aparelhos"; bloquear um usuário derruba o acesso.
- **CSRF:** mutações exigem `x-kash: 1` (um formulário de outro site não consegue enviar) + Origin = `APP_URL`.
- **WebSocket do painel:** confere Origin (contra cross-site WebSocket hijacking) e sessão.
- **Token do OBS:** 32 bytes aleatórios; no banco o SHA-256 (busca) e uma cópia cifrada (para o painel reexibir). Trocar o token derruba as fontes abertas. Os logs mascaram o token (`maskUrl`).
- **Credenciais da Twitch:** AES-256-GCM com `ENCRYPTION_KEY`; nunca vão para o navegador nem para logs. Revogadas ao desconectar e ao excluir a conta.
- **Validação:** todo corpo, consulta e mensagem de WebSocket passa por Zod. Corpo ≤ 256 KB; mensagem WS ≤ 4 KB e 60/10 s por conexão.
- **Design do widget:** só dados estruturados (`DesignSchema`, objetos `.strict()`). Sem HTML/CSS/JS do usuário; texto é renderizado pelo React (escapado). Imagens só por ID de arquivo do próprio usuário.
- **Uploads:** tipo detectado pelos bytes (não pela extensão/MIME do cliente), só PNG/GIF/JPEG/WebP; dimensões lidas e limitadas a 4096 px; tamanho máximo; cota por plano; arquivo salvo com nome gerado. Servidos com `nosniff` e `Content-Security-Policy: sandbox`.
- **SSRF:** a API só chama hosts fixos (googleapis.com, youtube.com/oembed, open.spotify.com/oembed, lrclib.net, Twitch), com timeout de 5 s. URLs do usuário são só analisadas para extrair IDs; nunca são buscadas.
- **Rate limit:** global 300/min/IP; login 20/min; upload 30/min. Atrás de proxy, `TRUST_PROXY=1`.
- **CSP** (nginx, `infrastructure/nginx/kash.conf`): `default-src 'self'`, scripts só do próprio site e do YouTube, frames só do YouTube, `frame-ancestors 'none'`, `object-src 'none'`. Verificado sem violações na landing; **não verificado no overlay com o player tocando em produção**.
- **Modo de desenvolvimento:** `DEV_LOGIN` é recusado com `NODE_ENV=production` (a API não sobe).
- **Logs:** sem tokens, códigos OAuth nem cookies.

Ofuscação/minificação do front **não** é tratada como proteção: tudo que importa é decidido no servidor.

## Pendências conhecidas
- **Dependências:** `npm audit` aponta alertas altos em dependências do **CLI do Prisma** (`deepmerge-ts`, `effect`), usadas só em migrações, não no servidor em execução. A correção exige o Prisma 7 (mudança grande). Revisitar ao migrar.
- `style-src 'unsafe-inline'` é necessário porque o widget é posicionado por estilos inline gerados a partir dos dados validados.
- `/media/:id` é público para o OBS conseguir carregar; a proteção é o UUID impossível de adivinhar. Não envie imagens sensíveis.
- Sem 2FA próprio (depende da conta da Twitch).
- Sem varredura de conteúdo das imagens (nudez/ilegal); há bloqueio de usuário pelo admin.

## Reportar um problema
Não abra issue pública; fale direto com o mantenedor.
