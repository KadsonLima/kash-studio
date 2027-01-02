#!/bin/sh
# Avisa no chat dos canais em uso que o site vai atualizar, com um resumo curto do que mudou. Rode antes de trocar os containers:
#   sh infrastructure/avisar-atualizacao.sh "DJ fala quando o chat pede música" && docker compose ... up -d ...
# Nunca impede a atualização: se não der para avisar, só diz o motivo.
NEWS=$1
API=${2:-kash-studio-api-1}
PID=$(docker exec "$API" cat /tmp/jamaica-avisar.pid 2>/dev/null)
[ -n "$PID" ] || { echo "sem aviso: esta versão do servidor ainda não sabe avisar"; exit 0; }
SINCE=$(date -u +%Y-%m-%dT%H:%M:%SZ)
printf '%s' "$NEWS" | docker exec -i "$API" sh -c 'cat > /tmp/jamaica-novidades.txt'
docker exec "$API" kill -USR2 "$PID" || { echo "sem aviso: o servidor não respondeu"; exit 0; }
for _ in 1 2 3 4 5 6 7 8 9 10; do
  sleep 1
  LINE=$(docker logs --since "$SINCE" "$API" 2>&1 | grep '"update announced"' | tail -1)
  [ -n "$LINE" ] && { echo "aviso: $(echo "$LINE" | grep -oE '"(sent|failed|repeated)":[a-z0-9]+' | tr '\n' ' ')"; sleep 3; exit 0; }
done
echo "sem confirmação do aviso em 10 segundos"
