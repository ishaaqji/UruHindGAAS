#!/usr/bin/env bash
#
# Rootless Postgres 16 + pgvector for machines without Docker or root.
# Everything lives under .local/ (gitignored) and is disposable.
#
#   npm run db:up      # install if needed, start, migrate, print DATABASE_URL
#   npm run db:status
#   npm run db:down
#   bash scripts/local-postgres.sh reset   # wipe data and start clean
#
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PGROOT="${PGROOT:-$ROOT/.local/mm/pgenv}"
PGDATA="${PGDATA:-$ROOT/.local/pgdata}"
PGPORT="${PGPORT:-55432}"
SUPERUSER="${SUPERUSER:-postgres}"
PGDATABASE="${PGDATABASE:-gaas_dev}"
APP_ROLE="${APP_ROLE:-gaas_api}"
APP_PASSWORD="${APP_PASSWORD:-gaas_api_local_dev}"
MAMBA="$ROOT/.local/mm/micromamba"
LOG="$ROOT/.local/server.log"

PSQL="$PGROOT/bin/psql"
PGCTL="$PGROOT/bin/pg_ctl"
CONN=(-h 127.0.0.1 -p "$PGPORT" -U "$SUPERUSER")

say() { printf '%s\n' "$*" >&2; }

bootstrap() {
  mkdir -p "$ROOT/.local/mm"
  if [ ! -x "$MAMBA" ]; then
    say "downloading micromamba"
    curl -Ls https://micro.mamba.pm/api/micromamba/linux-64/latest | tar -xj -C "$ROOT/.local/mm" bin/micromamba
    mv -f "$ROOT/.local/mm/bin/micromamba" "$MAMBA"
    rmdir "$ROOT/.local/mm/bin" 2>/dev/null || true
  fi
  say "installing postgresql 16 + pgvector into $PGROOT"
  "$MAMBA" create -y -p "$PGROOT" -c conda-forge "postgresql=16" pgvector >/dev/null
}

is_running() { "$PGCTL" -D "$PGDATA" status >/dev/null 2>&1; }

start() {
  if [ ! -x "$PSQL" ]; then bootstrap; fi

  if [ ! -s "$PGDATA/PG_VERSION" ]; then
    say "initialising cluster in $PGDATA"
    "$PGROOT/bin/initdb" -D "$PGDATA" -U "$SUPERUSER" --auth-local=trust --auth-host=trust >/dev/null
  fi

  if is_running; then
    say "postgres already running on port $PGPORT"
  else
    say "starting postgres on 127.0.0.1:$PGPORT"
    "$PGCTL" -D "$PGDATA" -l "$LOG" \
      -o "-p $PGPORT -k /tmp -c listen_addresses=127.0.0.1 -c fsync=off" start >/dev/null
  fi

  for _ in $(seq 1 40); do
    if "$PSQL" "${CONN[@]}" -d postgres -tAc 'select 1' >/dev/null 2>&1; then break; fi
    sleep 0.25
  done

  if ! "$PSQL" "${CONN[@]}" -d postgres -tAc \
    "select 1 from pg_database where datname = '$PGDATABASE'" | grep -q 1; then
    "$PSQL" "${CONN[@]}" -d postgres -q -c "create database \"$PGDATABASE\""
  fi

  say "applying migrations to $PGDATABASE"
  MIGRATION_DATABASE_URL="postgresql://$SUPERUSER@127.0.0.1:$PGPORT/$PGDATABASE" \
    npm run db:migrate --silent

  # The migration creates the gaas_app role; the API logs in as a member of it
  # so RLS is evaluated against a non-superuser.
  "$PSQL" "${CONN[@]}" -d "$PGDATABASE" -q -c \
    "do \$\$ begin
       if not exists (select 1 from pg_roles where rolname = '$APP_ROLE') then
         create role $APP_ROLE login;
       end if;
     end \$\$;"
  "$PSQL" "${CONN[@]}" -d "$PGDATABASE" -q -c "alter role $APP_ROLE with login password '$APP_PASSWORD'"
  "$PSQL" "${CONN[@]}" -d "$PGDATABASE" -q -c "grant gaas_app to $APP_ROLE"

  cat <<EOF
ready: postgres 127.0.0.1:$PGPORT db=$PGDATABASE

DATABASE_URL=postgresql://$APP_ROLE:$APP_PASSWORD@127.0.0.1:$PGPORT/$PGDATABASE
MIGRATION_DATABASE_URL=postgresql://$SUPERUSER@127.0.0.1:$PGPORT/$PGDATABASE
EOF
}

stop() {
  if [ -x "$PGCTL" ] && is_running; then
    "$PGCTL" -D "$PGDATA" -m fast stop >/dev/null
    say "postgres stopped"
  else
    say "postgres is not running"
  fi
}

status() {
  if [ -x "$PGCTL" ] && is_running; then
    "$PSQL" "${CONN[@]}" -d "$PGDATABASE" -tAc 'select version()'
    say "up on 127.0.0.1:$PGPORT (data: $PGDATA)"
  else
    say "down (data dir: $PGDATA)"
    exit 1
  fi
}

case "${1:-up}" in
  up) start ;;
  down) stop ;;
  status) status ;;
  reset)
    stop
    rm -rf "$PGDATA"
    start
    ;;
  *)
    say "usage: $0 {up|down|status|reset}"
    exit 64
    ;;
esac
