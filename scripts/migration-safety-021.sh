#!/usr/bin/env bash
# Copia previa y reversa de las migraciones de administrador de la feature 021 (PG 0049/0050/0051, SQLite 0053/0054/0055).
# Anexo: specs/021-fotos-invitaciones-pulido-residual/admin-data-retention-annex.md §4 (borrador pendiente de firma de Neo, Nivel 2).
#
# Uso:
#   bash scripts/migration-safety-021.sh backup   --engine sqlite   --db RUTA.sqlite --out DIR
#   bash scripts/migration-safety-021.sh backup   --engine postgres --out DIR            (DATABASE_URL_DIRECT en el entorno; requiere pg_dump)
#   bash scripts/migration-safety-021.sh rollback --engine sqlite   --db RUTA.sqlite [--apply --confirm ROLLBACK-021-ADMIN-TABLES --backup ARCHIVO] [--allow-data-loss]
#   bash scripts/migration-safety-021.sh rollback --engine postgres [--apply --confirm ROLLBACK-021-ADMIN-TABLES --backup ARCHIVO] [--allow-data-loss]   (requiere psql)
#
# Garantías:
# - `backup` nunca modifica la base; verifica que la copia exista, no esté vacía y (SQLite) pase PRAGMA integrity_check.
# - `rollback` es SIMULACRO por defecto (solo cuenta filas e imprime lo que haría). Con --apply exige --confirm exacto y un --backup existente y no vacío.
# - Se niega a borrar tablas con filas salvo --allow-data-loss (decisión explícita de Neo; las cuentas y perfiles se perderían).
# - Una sola transacción: elimina las cinco tablas en orden inverso Y borra de schema_migrations SOLO las tres versiones de la 021; sin esa limpieza el migrador
#   daría la versión por aplicada y no volvería a crear las tablas. NO toca las migraciones previas (0048/0052 de foto sin recorte) ni objetos de GCS (`admins/`).
# - Nunca imprime la URL de la base ni contraseñas. No usa pkill ni toca procesos.
# Salida: 0 = ok; 1 = fallo; 2 = uso inválido.
set -euo pipefail

CONFIRM_TEXT="ROLLBACK-021-ADMIN-TABLES"
TABLES=(admin_notification_reads admin_profiles admin_credential_attempts admin_credential_sessions admin_credentials)
SQLITE_VERSIONS=("0055_admin_notification_reads.sql" "0054_admin_profiles.sql" "0053_admin_credentials.sql")
PG_VERSIONS=("0051_admin_notification_reads" "0050_admin_profiles" "0049_admin_credentials")

die() { echo "[migration-safety-021] ERROR: $*" >&2; exit 1; }
usage() { echo "[migration-safety-021] Uso: backup|rollback --engine sqlite|postgres [--db RUTA] [--out DIR] [--apply --confirm TEXTO --backup ARCHIVO] [--allow-data-loss]" >&2; exit 2; }

[[ $# -ge 1 ]] || usage
ACTION="$1"; shift
ENGINE=""; DB=""; OUT=""; APPLY=0; CONFIRM=""; BACKUP=""; LOSS=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --engine) [[ $# -ge 2 ]] || usage; ENGINE="$2"; shift 2 ;;
    --db) [[ $# -ge 2 ]] || usage; DB="$2"; shift 2 ;;
    --out) [[ $# -ge 2 ]] || usage; OUT="$2"; shift 2 ;;
    --apply) APPLY=1; shift ;;
    --confirm) [[ $# -ge 2 ]] || usage; CONFIRM="$2"; shift 2 ;;
    --backup) [[ $# -ge 2 ]] || usage; BACKUP="$2"; shift 2 ;;
    --allow-data-loss) LOSS=1; shift ;;
    *) usage ;;
  esac
done
[[ "$ACTION" == "backup" || "$ACTION" == "rollback" ]] || usage
[[ "$ENGINE" == "sqlite" || "$ENGINE" == "postgres" ]] || usage

pg_env() { [[ -n "${DATABASE_URL_DIRECT:-}" ]] || die "falta DATABASE_URL_DIRECT en el entorno (URL directa, no pooler)"; }
psql_q() { psql "$DATABASE_URL_DIRECT" -X -q -t -A -v ON_ERROR_STOP=1 -c "$1"; }
sqlite_q() { sqlite3 "$DB" "$1"; }

# Cuenta filas de una tabla; imprime "-" si la tabla no existe.
count_rows() {
  local table="$1"
  if [[ "$ENGINE" == "sqlite" ]]; then
    if [[ "$(sqlite_q "SELECT count(*) FROM sqlite_master WHERE type='table' AND name='$table'")" == "0" ]]; then echo "-"; else sqlite_q "SELECT count(*) FROM $table"; fi
  else
    if [[ "$(psql_q "SELECT to_regclass('public.$table') IS NULL")" == "t" ]]; then echo "-"; else psql_q "SELECT count(*) FROM public.$table"; fi
  fi
}

if [[ "$ENGINE" == "sqlite" ]]; then
  command -v sqlite3 >/dev/null || die "falta el binario sqlite3"
  [[ -n "$DB" && -f "$DB" ]] || die "--db debe apuntar a un archivo SQLite existente"
else
  command -v psql >/dev/null || die "falta el binario psql"
  pg_env
fi

if [[ "$ACTION" == "backup" ]]; then
  [[ -n "$OUT" ]] || usage
  mkdir -p "$OUT"
  STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
  if [[ "$ENGINE" == "sqlite" ]]; then
    DEST="$OUT/argos-pre-021-admin-$STAMP.sqlite"
    sqlite3 "$DB" ".backup '$DEST'"
    [[ -s "$DEST" ]] || die "la copia está vacía o no existe"
    [[ "$(sqlite3 "$DEST" 'PRAGMA integrity_check')" == "ok" ]] || die "la copia no pasa PRAGMA integrity_check"
    echo "[migration-safety-021] copia SQLite verificada: $DEST ($(wc -c <"$DEST" | tr -d ' ') bytes)"
  else
    command -v pg_dump >/dev/null || die "falta el binario pg_dump"
    DEST="$OUT/argos-pre-021-admin-$STAMP.dump"
    pg_dump "$DATABASE_URL_DIRECT" --format=custom --no-owner --file "$DEST"
    [[ -s "$DEST" ]] || die "la copia está vacía o no existe"
    echo "[migration-safety-021] copia PostgreSQL (formato custom): $DEST ($(wc -c <"$DEST" | tr -d ' ') bytes); verifique con pg_restore --list antes de migrar"
  fi
  echo "[migration-safety-021] filas actuales de schema_migrations: $([[ "$ENGINE" == sqlite ]] && sqlite_q 'SELECT count(*) FROM schema_migrations' || psql_q 'SELECT count(*) FROM schema_migrations')"
  exit 0
fi

# --- rollback ---
echo "[migration-safety-021] filas por tabla (\"-\" = no existe):"
TOTAL=0
for t in "${TABLES[@]}"; do
  n="$(count_rows "$t")"
  echo "  $t: $n"
  [[ "$n" == "-" ]] || TOTAL=$((TOTAL + n))
done
if [[ "$ENGINE" == "sqlite" ]]; then VERSIONS=("${SQLITE_VERSIONS[@]}"); else VERSIONS=("${PG_VERSIONS[@]}"); fi
IN_LIST="$(printf "'%s'," "${VERSIONS[@]}")"; IN_LIST="${IN_LIST%,}"
SQL="BEGIN;"
for t in "${TABLES[@]}"; do SQL+=" DROP TABLE IF EXISTS $t;"; done
SQL+=" DELETE FROM schema_migrations WHERE version IN ($IN_LIST); COMMIT;"

if [[ "$APPLY" -ne 1 ]]; then
  echo "[migration-safety-021] SIMULACRO (no se cambió nada). Con --apply ejecutaría, en una transacción:"
  echo "  $SQL"
  echo "[migration-safety-021] Antes: desplegar la imagen anterior (sin código que lea estas tablas), tener --backup verificado y --confirm $CONFIRM_TEXT."
  exit 0
fi
[[ "$CONFIRM" == "$CONFIRM_TEXT" ]] || die "--confirm debe ser exactamente $CONFIRM_TEXT"
[[ -n "$BACKUP" && -s "$BACKUP" ]] || die "--backup debe ser un archivo de copia existente y no vacío (ejecute primero: backup)"
if [[ "$TOTAL" -gt 0 && "$LOSS" -ne 1 ]]; then die "hay $TOTAL fila(s) en las tablas de la 021; añada --allow-data-loss solo con orden expresa de Neo (se perderán cuentas, perfiles y sesiones)"; fi

if [[ "$ENGINE" == "sqlite" ]]; then
  sqlite3 "$DB" "$SQL"
else
  psql "$DATABASE_URL_DIRECT" -X -q -v ON_ERROR_STOP=1 -c "SET lock_timeout = '5s'" -c "$SQL"
fi

# Verificación posterior: ninguna tabla y ninguna versión de la 021.
for t in "${TABLES[@]}"; do [[ "$(count_rows "$t")" == "-" ]] || die "la tabla $t sigue existiendo"; done
LEFT="$([[ "$ENGINE" == sqlite ]] && sqlite_q "SELECT count(*) FROM schema_migrations WHERE version IN ($IN_LIST)" || psql_q "SELECT count(*) FROM schema_migrations WHERE version IN ($IN_LIST)")"
[[ "$LEFT" == "0" ]] || die "quedan $LEFT versión(es) de la 021 en schema_migrations"
echo "[migration-safety-021] reversa aplicada: 5 tablas eliminadas y 3 versiones retiradas de schema_migrations. Los objetos de GCS bajo admins/ NO se tocaron."
