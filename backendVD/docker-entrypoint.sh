#!/bin/sh
set -u

# Aplica migraciones. Si la base ya existe sin historial (creada con db push),
# registra el baseline y reintenta una sola vez.
set +e
output=$(npx prisma migrate deploy 2>&1)
status=$?
printf '%s\n' "$output"
set -e

if [ "$status" -ne 0 ]; then
  case "$output" in
    *P3005*)
      echo "[entrypoint] Base existente sin historial de migraciones. Registrando baseline..."
      npx prisma migrate resolve --applied 20260101000000_baseline
      npx prisma migrate deploy
      ;;
    *)
      exit "$status"
      ;;
  esac
fi

exec node dist/server.js
