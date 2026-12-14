#!/usr/bin/env bash
# Compilador determinista de contratos formales hacia src/generated/ [INV-ARCH-003]
#
# Uso:
#   bash scripts/compile-contracts.sh                      feature 002 por defecto (override: ARGOS_FEATURE=NNN), salida en src/generated/
#   bash scripts/compile-contracts.sh --feature 001|002|003|004|005|006|009|010|011|012|015|016|017|020|021|022|023|024  elige la feature cuyos contratos se compilan
#   bash scripts/compile-contracts.sh --contracts DIR      (solo 004, pruebas) lee los contratos de DIR en vez de <feature>/contracts
#   bash scripts/compile-contracts.sh --out DIR            escribe en DIR en vez del destino por defecto (pruebas, comparaciones)
#
# Feature 003 (T406/T408): solo compila contracts/openapi/ops.openapi.yaml; destino por defecto src/generated/ops/
# (nunca src/generated/api, errors, machines ni schemas de la 002; H-MERO-003). Tras compilar 003 exige que
# `git diff --stat -- src/generated/api` quede vacío.
#
# Feature 004 (T514/T515): compila schemas/, errors/, state-machines/ y openapi/ 3.1.0 a <out>/v31/ y catalogs/ a <out>/catalogs/
# (destino por defecto src/generated/). Nunca escribe sobre src/generated/{api,errors,machines,schemas,ops} (INV-ARCH-003: la
# deriva de la 002 la verifica contra sus propios contratos) y exige que `git diff --stat -- src/generated/api` quede vacío.
# Compilar la 001 o la 002 conserva los directorios ajenos ops/, catalogs/ y v31/ del destino (cada feature regenera solo los suyos).
#
# Feature 005 (T709): compila contracts/ incremental de la 005 a <out>/v33/ (nunca v31, api, errors, machines, schemas, ops ni
# catalogs). Fusiona su catálogo incremental con el de la 004 en un directorio de ensayo (los contratos de origen no se tocan):
# falla si un código existe en ambos catálogos o si un código `inherited` no existe en el de la 004, valida x-sdd-metadata de
# los esquemas de 005 (version semver, status, traceability no vacía) y compila 004+005 juntos para que resuelvan los $ref a
# common/pet/media de la 004. Salvedad frente a contracts/README.md §6.2: v33/errors/error-codes.ts lleva el catálogo FUSIONADO
# (004 + 4 códigos nuevos), no solo los 4 nuevos, porque codegen.mjs genera un único catálogo por salida.
# El directorio de ensayo normaliza dos rasgos de 005 que codegen.mjs no admite: $id/$ref `contracts/005/schemas/` pasan a
# `contracts/schemas/` y se elimina el `$ref` raíz de los esquemas (los $defs se registran uno a uno); y los $ref del OpenAPI a
# `../../../004-*/contracts/schemas/` pasan a `../schemas/`.
#
# Feature 006 (T804, N2-08): compila contracts/ incremental de la 006 a <out>/v34/ (nunca v31, v33, api, errors, machines, schemas, ops
# ni catalogs). Fusiona los catálogos de errores de 004 + 005 + 006 en un directorio de ensayo: falla si un código existe en más de un
# catálogo (duplicados prohibidos), si un código `inherited` de la 006 no existe en la unión 004+005, o si x-sdd-metadata.added no
# coincide con sus códigos; valida x-sdd-metadata de sus esquemas y compila 004 + 006 juntos (los $ref a common/pet de la 004 resuelven).
# v34/errors/error-codes.ts lleva el catálogo FUSIONADO (004 + 005 + 006), igual que v33 lleva 004 + 005. Los contratos de origen no
# se tocan y nada se escribe a mano en src/generated/. El ensayo normaliza los $ref absolutos `https://argos.local/contracts/schemas/`
# del OpenAPI a `../schemas/` (openapi-typescript no resuelve URL remotas).
#
# Feature 009 (T1217): compila contracts/ incremental de la 009 (errors/, state-machines/, openapi/; sin schemas/, MIF-06) a <out>/v35/
# (nunca v31, v33, v34, api, errors, machines, schemas, ops ni catalogs). Fusiona los catálogos de errores de 004 + 005 + 006 + 009 en un
# directorio de ensayo (duplicados prohibidos; `inherited` debe existir en la unión 004+005+006; `added` debe coincidir con sus códigos) y
# toma los esquemas de la 004 (common.schema.json para ProblemDetails y Uuid) porque la 009 no define esquemas propios. Los contratos de
# origen no se tocan; el $ref absoluto `https://argos.local/contracts/schemas/` del OpenAPI se normaliza a `../schemas/` en el ensayo.
#
# Feature 010 (T1423, Bloque D): compila contracts/ incremental de la 010 (errors/, schemas/ y openapi/; sin state-machines/) a <out>/v36/
# (nunca v31, v33, v34, v35, api, errors, machines, schemas, ops ni catalogs). Fusiona los catálogos de errores de 004 + 005 + 006 + 009 + 010 en un
# directorio de ensayo (duplicados prohibidos; `inherited` debe existir en la unión 004+005+006+009; `added` debe coincidir con sus códigos) y compila
# los esquemas de la 004 (para resolver los $ref a identity y common) junto con los de la 010 (x-sdd-metadata validada). El ensayo no lleva máquinas
# de estado (la 010 no define ninguna). Los contratos de origen no se tocan; el $ref absoluto `https://argos.local/contracts/schemas/` del OpenAPI
# se normaliza a `../schemas/` en el ensayo.
#
# Feature 011 (T1527, Bloque D, #63): compila contracts/ incremental de la 011 (errors/, schemas/, state-machines/ y openapi/) a <out>/v37/
# (nunca v31, v33, v34, v35, v36, api, errors, machines, schemas, ops ni catalogs). Fusiona los catálogos de errores de 004 + 005 + 006 + 009 + 010 + 011 en un
# directorio de ensayo (duplicados prohibidos; `inherited` debe existir en la unión 004+005+006+009+010; `added` debe coincidir con sus códigos) y compila
# los esquemas de la 004 (para resolver los $ref a common) junto con los de la 011 (x-sdd-metadata validada) y su máquina de estados. Los contratos de origen
# no se tocan; el $ref absoluto `https://argos.local/contracts/schemas/` del OpenAPI se normaliza a `../schemas/` en el ensayo.
#
# Feature 015 (T2001): compila contracts/ incremental de la 015 (errors/, schemas/, state-machines/ y openapi/) a <out>/v39/ (nunca v31, v33..v38,
# api, errors, machines, schemas, ops ni catalogs). Fusiona los catálogos de 004 + 005 + 006 + 009 + 010 + 011 + 012 + 015 (013 y 014 no tienen
# catálogo) en un directorio de ensayo: falla si un código se repite, si un `inherited` no existe en la unión 004..012 o si `added` no coincide.
#
# Feature 016 (T2201): compila contracts/ incremental de la 016 (errors/, schemas/, state-machines/ y openapi/) a <out>/v40/ (nunca v31, v33..v39,
# api, errors, machines, schemas, ops ni catalogs). Fusiona los catálogos de 004 + 005 + 006 + 009 + 010 + 011 + 012 + 015 + 016 (013 y 014 no tienen
# catálogo): falla si un código se repite, si un `inherited` no existe en la unión 004..015 o si `added` no coincide.
#
# Feature 012 (T1616, Bloque A, #22): compila contracts/ incremental de la 012 (errors/, schemas/, state-machines/ y openapi/) a <out>/v38/
# (nunca v31, v33, v34, v35, v36, v37, api, errors, machines, schemas, ops ni catalogs). Fusiona los catálogos de errores de 004 + 005 + 006 + 009 + 010 + 011 + 012 en un
# directorio de ensayo (duplicados prohibidos; `inherited` debe existir en la unión 004..011; `added` debe coincidir con sus códigos) y compila los esquemas de la 004
# (para resolver los $ref a common) junto con los de la 012 (x-sdd-metadata validada) y sus dos máquinas de estado. Los contratos de origen no se tocan; el $ref absoluto
# `https://argos.local/contracts/schemas/` del OpenAPI se normaliza a `../schemas/` en el ensayo. v38/errors/error-codes.ts lleva el catálogo FUSIONADO (004..012).
#
# Feature 020 (T2705/T2709): compila contracts/ incremental de la 020 SIN lo que depende de Q20-01 (scene-eligibility, emergency-photo, invite-by-email y los cuatro OpenAPI; el catálogo de 1 código ERR-SCENE-NO-PETS es una LISTA y se normaliza al mapa del generador) a <out>/v42/ (nunca v31, v33..v41, api, errors, machines, schemas, ops ni catalogs). Fusiona 004..017 + 020 (duplicados prohibidos) y toma de 012 solo los esquemas que 020 cita para resolver $ref. Los contratos de origen no se tocan.
# Feature 021 (T3111, enmienda de NFR-021-005 por H-M021q-02 opción 1): compila contracts/ incremental de la 021 (terms-acceptance, avatar-focus, admin-profile y admin-credentials; errors/*.json) a <out>/v43/ (nunca v31, v33..v42, api, errors, machines, schemas, ops ni catalogs). Fusiona 004..020 + 021 (los catálogos de 020 y 021 son listas; duplicados prohibidos), toma de 004/012/017/020 solo los esquemas que 021 cita para resolver $ref y exige que todo 4xx/5xx cite un ERR-* del catálogo fusionado. Los contratos de origen no se tocan.
#
# Feature 022 (T3263 y T3303, Bloques E y F): compila los contratos ai-assistant 0.1.0 y suggestions 0.1.0 (APPROVED por Neo, T3262 y T3301) a <out>/v44/ (nunca v31, v33..v43, api, errors, machines, schemas, ops ni catalogs). Fusiona 004..020 + los ERR-AI-* de info.x-sdd-error-catalog (duplicados prohibidos; `inherited` debe existir en la unión) y rechaza compilar un contrato que no esté APPROVED/LOCKED.
#
# Feature 023 (T3817, orden de Neo): compila auth-registration 0.4.0 y errors/error-catalog.json 0.2.0 (ambos APPROVED, T3816/T3799) a <out>/v45/ (nunca v31, v33..v44, api, errors, machines, schemas, ops ni catalogs). Fusiona 004..020 + 021 + 022 + 023 sin renombrar códigos (duplicado = error), valida x-sdd-metadata y rechaza compilar un contrato que no esté APPROVED/LOCKED. Diseño: specs/023-invitaciones-carne-novedades-pulido/contracts/README.md (Tooling).
#
# Salida: 0 = compilado; 1 = falta un contrato o falla el generador; 2 = uso inválido o feature desconocida.
set -euo pipefail

FEATURE="${ARGOS_FEATURE:-002}"
OUT_DIR=""
CONTRACTS_OVERRIDE=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --feature)
      if [[ $# -lt 2 || ! "$2" =~ ^[0-9]{3}$ ]]; then
        echo "[SDD Contract Compiler] Uso: --feature NNN (tres dígitos, p. ej. 001, 002, 003, 004, 005, 006, 009, 010, 011, 012, 015, 016, 017, 020, 021, 022, 023 o 024)" >&2
        exit 2
      fi
      FEATURE="$2"
      shift 2
      ;;
    --contracts)
      if [[ $# -lt 2 || -z "$2" ]]; then
        echo "[SDD Contract Compiler] Uso: --contracts DIR" >&2
        exit 2
      fi
      CONTRACTS_OVERRIDE="$2"
      shift 2
      ;;
    --out)
      if [[ $# -lt 2 || -z "$2" ]]; then
        echo "[SDD Contract Compiler] Uso: --out DIR" >&2
        exit 2
      fi
      OUT_DIR="$2"
      shift 2
      ;;
    *)
      echo "[SDD Contract Compiler] Argumento desconocido: $1" >&2
      exit 2
      ;;
  esac
done

case "$FEATURE" in
  001) FEATURE_DIR="specs/001-pet-health-tracker" ;;
  002) FEATURE_DIR="specs/002-plataforma-v21" ;;
  003) FEATURE_DIR="specs/003-cloud-gcp" ;;
  004) FEATURE_DIR="specs/004-catalogos-registros-archivos" ;;
  005) FEATURE_DIR="specs/005-album-archivos-clinicos" ;;
  006) FEATURE_DIR="specs/006-escena-hogar-pixel-art" ;;
  009) FEATURE_DIR="specs/009-aprobacion-admin-correo" ;;
  010) FEATURE_DIR="specs/010-tipi-identidad-legal-borde" ;;
  011) FEATURE_DIR="specs/011-pulido-portal-hogares-admin" ;;
  012) FEATURE_DIR="specs/012-multiduenio-microchip-cuidador" ;;
  015) FEATURE_DIR="specs/015-invitaciones-cuidador-qr-admin" ;;
  016) FEATURE_DIR="specs/016-centro-notificaciones-tipi" ;;
  017) FEATURE_DIR="specs/017-pulido-post-pruebas-reales" ;;
  020) FEATURE_DIR="specs/020-pulido-ux-qr-localizacion" ;;
  021) FEATURE_DIR="specs/021-fotos-invitaciones-pulido-residual" ;;
  022) FEATURE_DIR="specs/022-integracion-llm-ia-pulido" ;;
  023) FEATURE_DIR="specs/023-invitaciones-carne-novedades-pulido" ;;
  024) FEATURE_DIR="specs/024-pulido-ux-gestion-admin" ;;
  *)
    echo "[SDD Contract Compiler] Feature desconocida: $FEATURE (admitidas: 001, 002, 003, 004, 005, 006, 009, 010, 011, 012, 015, 016, 017, 020, 021, 022, 023, 024)" >&2
    exit 2
    ;;
esac
CONTRACTS_DIR="$FEATURE_DIR/contracts"
if [[ -n "$CONTRACTS_OVERRIDE" ]]; then
  if [[ "$FEATURE" != "004" ]]; then
    echo "[SDD Contract Compiler] --contracts solo se admite con --feature 004 (pruebas de fixtures)" >&2
    exit 2
  fi
  CONTRACTS_DIR="$CONTRACTS_OVERRIDE"
fi

echo "[SDD Contract Compiler] Verificando existencia de contratos en $CONTRACTS_DIR/..."

if [[ "$FEATURE" == "003" ]]; then
  CONTRACT_FILES=(
    "openapi/ops.openapi.yaml"
  )
elif [[ "$FEATURE" == "024" ]]; then
  # T3908: los contratos 024 firmados (APPROVED por Neo 2026-12-14) y su catálogo incremental; el resto de 004..023 se hereda solo para el catálogo de errores.
  CONTRACT_FILES=(
    "openapi/admin-users-0.2.0.openapi.yaml"
    "openapi/admin-usage-stats-0.1.0.openapi.yaml"
    "openapi/account-credentials-0.1.0.openapi.yaml"
    "openapi/email-transactional-0.1.5.openapi.yaml"
    "openapi/auth-registration-status-0.1.0.openapi.yaml"
    "errors/error-catalog.json"
  )
elif [[ "$FEATURE" == "023" ]]; then
  # T3817: solo auth-registration 0.4.0 (APPROVED, T3816) y el catálogo de errores 0.2.0 (APPROVED, T3799); el resto de OpenAPI de 023 es DRAFT y no se compila.
  CONTRACT_FILES=(
    "openapi/auth-registration-0.1.0.openapi.yaml"
    "errors/error-catalog.json"
  )
elif [[ "$FEATURE" == "022" ]]; then
  # T3263/T3303: ai-assistant 0.1.0 y suggestions 0.1.0 (APPROVED); sus ERR-* viajan en info.x-sdd-error-catalog del OpenAPI.
  CONTRACT_FILES=(
    "openapi/ai-assistant.openapi.yaml"
    "openapi/suggestions-0.1.0.openapi.yaml"
    "openapi/suggestions-0.2.0.openapi.yaml"
    "openapi/suggestions-0.3.0.openapi.yaml"
    "openapi/suggestions-0.4.0.openapi.yaml"
    "openapi/suggestions-0.5.0.openapi.yaml"
    "openapi/ai-assistant-0.3.0.openapi.yaml"
    "openapi/ai-assistant-0.4.0.openapi.yaml"
    "openapi/ai-consent-0.2.0.openapi.yaml" # 0.2.0 (APPROVED) reemplaza a 0.1.0 en la compilacion: mismos operationIds (getAiConsent, grantAiConsent, withdrawAiConsent) y AiConsent + N/D; 0.1.0 queda en disco como historial
    "openapi/suggestions-0.6.0.openapi.yaml"
  )
elif [[ "$FEATURE" == "021" ]]; then
  # T3111 (NFR-021-005 enmendado): los cuatro esquemas/OpenAPI incrementales de la 021 y sus catálogos (errors/*.json, se validan todos en la fusión).
  CONTRACT_FILES=(
    "schemas/terms-acceptance.schema.json"
    "schemas/avatar-focus.schema.json"
    "schemas/admin-profile.schema.json"
    "schemas/admin-credentials.schema.json"
    "schemas/admin-notifications.schema.json"
    "openapi/terms-acceptance.openapi.yaml"
    "openapi/avatar-focus.openapi.yaml"
    "openapi/admin-profile.openapi.yaml"
    "openapi/admin-credentials.openapi.yaml"
    "openapi/admin-notifications.openapi.yaml"
    "errors/error-catalog.json"
    "errors/avatar-focus.error-catalog.json"
    "errors/admin-credentials.error-catalog.json"
    "errors/admin-profile.error-catalog.json"
  )
elif [[ "$FEATURE" == "020" ]]; then
  # T2705/T2709 (NFR-020-004): solo los contratos que no dependen de Q20-01; schemas/symptom-time-zone.schema.json y el sobre 3.5.0 se compilan en T2801.
  CONTRACT_FILES=(
    "schemas/scene-eligibility.schema.json"
    "schemas/emergency-photo.schema.json"
    "schemas/invite-by-email.schema.json"
    "openapi/emergency-photo.openapi.yaml"
    "openapi/about-photo-delete.openapi.yaml"
    "openapi/country-hint.openapi.yaml"
    "openapi/invite-by-email.openapi.yaml"
    "errors/error-catalog.json"
  )
elif [[ "$FEATURE" == "017" ]]; then
  # T2401 (Q17-A2-07 = A, AD-17-22): solo los contratos del bloque A2; el resto de archivos de 017 (C, D) no se compila aquí.
  CONTRACT_FILES=(
    "schemas/scene-limits.schema.json"
    "openapi/scene-limits.openapi.yaml"
    "errors/error-catalog.json"
    "openapi/households-pets.openapi.yaml"
    "schemas/symptom-time.schema.json"
    "schemas/backup-envelope-v34.schema.json"
  )
elif [[ "$FEATURE" == "016" ]]; then
  CONTRACT_FILES=(
    "schemas/notification.schema.json"
    "schemas/notification-preferences.schema.json"
    "openapi/notifications.openapi.yaml"
    "state-machines/notification.machine.json"
    "errors/error-catalog.json"
  )
elif [[ "$FEATURE" == "015" ]]; then
  CONTRACT_FILES=(
    "schemas/care-link.schema.json"
    "schemas/invitations-sent.schema.json"
    "schemas/admin-governance.schema.json"
    "schemas/public-metrics.schema.json"
    "openapi/care-links.openapi.yaml"
    "openapi/invitations.openapi.yaml"
    "openapi/admin-governance.openapi.yaml"
    "openapi/public-metrics.openapi.yaml"
    "state-machines/care-link.machine.json"
    "state-machines/admin-solo-arbitration.machine.json"
    "errors/error-catalog.json"
  )
elif [[ "$FEATURE" == "012" ]]; then
  CONTRACT_FILES=(
    "schemas/pet-co-owner.schema.json"
    "schemas/owner-request.schema.json"
    "openapi/co-ownership.openapi.yaml"
    "state-machines/co-owner.machine.json"
    "state-machines/owner-request.machine.json"
    "errors/error-catalog.json"
  )
elif [[ "$FEATURE" == "011" ]]; then
  CONTRACT_FILES=(
    "schemas/admin-delegate.schema.json"
    "openapi/admin.openapi.yaml"
    "state-machines/admin-delegate.machine.json"
    "errors/error-catalog.json"
  )
elif [[ "$FEATURE" == "010" ]]; then
  CONTRACT_FILES=(
    "schemas/adult-declaration.schema.json"
    "openapi/adult-declaration.openapi.yaml"
    "errors/error-catalog.json"
  )
elif [[ "$FEATURE" == "009" ]]; then
  CONTRACT_FILES=(
    "openapi/admin.openapi.yaml"
    "state-machines/account-registration.machine.json"
    "errors/error-catalog.json"
  )
elif [[ "$FEATURE" == "006" ]]; then
  CONTRACT_FILES=(
    "schemas/scene.schema.json"
    "schemas/scene-payload.schema.json"
    "openapi/home-scene.openapi.yaml"
    "state-machines/home-scene.machine.json"
    "errors/error-catalog.json"
  )
elif [[ "$FEATURE" == "005" ]]; then
  CONTRACT_FILES=(
    "schemas/album.schema.json"
    "schemas/clinical-summary.schema.json"
    "schemas/platform-parameter.schema.json"
    "schemas/share-link.schema.json"
    "openapi/share-links.openapi.yaml"
    "state-machines/share-link.machine.json"
    "errors/error-catalog.json"
  )
elif [[ "$FEATURE" == "004" ]]; then
  CONTRACT_FILES=(
    "schemas/common.schema.json"
    "schemas/identity.schema.json"
    "schemas/pet.schema.json"
    "schemas/medical-records.schema.json"
    "schemas/backup-envelope.schema.json"
    "schemas/audit-entry.schema.json"
    "schemas/media.schema.json"
    "openapi/pet-tracker-api.openapi.yaml"
    "state-machines/auth-session.machine.json"
    "state-machines/household-membership.machine.json"
    "state-machines/account-deletion.machine.json"
    "state-machines/sanitary-alert.machine.json"
    "state-machines/backup-import.machine.json"
    "errors/error-catalog.json"
    "catalogs/breeds.catalog.json"
  )
elif [[ "$FEATURE" == "001" ]]; then
  CONTRACT_FILES=(
    "schemas/common.schema.json"
    "schemas/identity.schema.json"
    "schemas/pet.schema.json"
    "schemas/medical-records.schema.json"
    "schemas/backup-envelope.schema.json"
    "openapi/pet-tracker-api.openapi.yaml"
    "state-machines/auth-session.machine.json"
    "state-machines/household-membership.machine.json"
    "state-machines/sanitary-alert.machine.json"
    "state-machines/backup-import.machine.json"
    "errors/error-catalog.json"
    "examples/canonical-fixtures.json"
  )
else
  CONTRACT_FILES=(
    "schemas/common.schema.json"
    "schemas/identity.schema.json"
    "schemas/pet.schema.json"
    "schemas/medical-records.schema.json"
    "schemas/backup-envelope.schema.json"
    "schemas/audit-entry.schema.json"
    "openapi/pet-tracker-api.openapi.yaml"
    "state-machines/auth-session.machine.json"
    "state-machines/household-membership.machine.json"
    "state-machines/account-deletion.machine.json"
    "state-machines/sanitary-alert.machine.json"
    "state-machines/backup-import.machine.json"
    "errors/error-catalog.json"
  )
fi

for contract in "${CONTRACT_FILES[@]}"; do
  if [[ ! -f "$CONTRACTS_DIR/$contract" ]]; then
    echo "[ERROR] Contrato obligatorio faltante: $CONTRACTS_DIR/$contract" >&2
    exit 1
  fi
done

echo "[SDD Contract Compiler] ${#CONTRACT_FILES[@]} contratos presentes (se verifica existencia; el estado de cada uno se imprime al generar)."

if [[ "$FEATURE" == "003" ]]; then
  OUT_DIR="${OUT_DIR:-src/generated/ops}"
  case "${OUT_DIR%/}" in
    src/generated|src/generated/api|src/generated/errors|src/generated/machines|src/generated/schemas|"$PWD/src/generated"|"$PWD/src/generated/api"|"$PWD/src/generated/errors"|"$PWD/src/generated/machines"|"$PWD/src/generated/schemas")
      echo "[ERROR] La 003 no puede escribir sobre artefactos de la 002 ($OUT_DIR); destino admitido: src/generated/ops/ o un directorio ajeno" >&2
      exit 2
      ;;
  esac
  echo "[SDD Contract Compiler] Regenerando $OUT_DIR (ops, feature 003)..."
  node scripts/codegen-ops.mjs --contracts "$CONTRACTS_DIR" --out "$OUT_DIR"
  if [[ -n "$(git diff --stat -- src/generated/api 2>/dev/null)" ]]; then
    echo "[ERROR] La compilación de la 003 modificó src/generated/api (H-MERO-003)" >&2
    exit 1
  fi
  echo "[SDD Contract Compiler] git diff --stat -- src/generated/api vacío: OK"
  exit 0
fi

if [[ "$FEATURE" == "004" ]]; then
  OUT_DIR="${OUT_DIR:-src/generated}"
  case "${OUT_DIR%/}" in
    src/generated/api|src/generated/errors|src/generated/machines|src/generated/schemas|src/generated/ops|"$PWD/src/generated/api"|"$PWD/src/generated/errors"|"$PWD/src/generated/machines"|"$PWD/src/generated/schemas"|"$PWD/src/generated/ops")
      echo "[ERROR] La 004 no puede escribir sobre artefactos de la 002 o la 003 ($OUT_DIR); destino admitido: src/generated/ (raíz) o un directorio ajeno" >&2
      exit 2
      ;;
  esac
  echo "[SDD Contract Compiler] Regenerando $OUT_DIR/v31 y $OUT_DIR/catalogs (feature 004)..."
  # El catálogo se valida primero (T517, SC-CAT-032): un catálogo inválido detiene la compilación sin generar nada.
  node scripts/codegen-catalogs.mjs --contracts "$CONTRACTS_DIR" --out "${OUT_DIR%/}/catalogs"
  node scripts/codegen.mjs --contracts "$CONTRACTS_DIR" --out "${OUT_DIR%/}/v31"
  if [[ -n "$(git diff --stat -- src/generated/api 2>/dev/null)" ]]; then
    echo "[ERROR] La compilación de la 004 modificó src/generated/api (INV-ARCH-003)" >&2
    exit 1
  fi
  echo "[SDD Contract Compiler] git diff --stat -- src/generated/api vacío: OK"
  exit 0
fi

if [[ "$FEATURE" == "005" ]]; then
  OUT_DIR="${OUT_DIR:-src/generated}"
  case "${OUT_DIR%/}" in
    src/generated/api|src/generated/errors|src/generated/machines|src/generated/schemas|src/generated/ops|src/generated/v31|src/generated/v34|src/generated/catalogs|"$PWD/src/generated/api"|"$PWD/src/generated/errors"|"$PWD/src/generated/machines"|"$PWD/src/generated/schemas"|"$PWD/src/generated/ops"|"$PWD/src/generated/v31"|"$PWD/src/generated/v34"|"$PWD/src/generated/catalogs")
      echo "[ERROR] La 005 no puede escribir sobre artefactos de la 002, 003 o 004 ($OUT_DIR); destino admitido: src/generated/ (raíz) o un directorio ajeno" >&2
      exit 2
      ;;
  esac
  C4_DIR="specs/004-catalogos-registros-archivos/contracts"
  if [[ ! -d "$C4_DIR" ]]; then
    echo "[ERROR] La 005 hereda de la 004 y falta $C4_DIR" >&2
    exit 1
  fi
  STAGE_DIR="$(mktemp -d)"
  trap 'rm -rf "$STAGE_DIR"' EXIT
  echo "[SDD Contract Compiler] Fusionando catálogo incremental 005 con 004 y preparando ensayo (feature 005)..."
  SDD_C4="$C4_DIR" SDD_C5="$CONTRACTS_DIR" SDD_STAGE="$STAGE_DIR" node --input-type=module - <<'JS'
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const { SDD_C4: c4, SDD_C5: c5, SDD_STAGE: stage } = process.env;
const die = (message) => {
  console.error(`[ERROR] ${message}`);
  process.exit(1);
};
const readJson = (path) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    return die(`no se pudo leer ${path}: ${e.message}`);
  }
};

// Catálogos: el de la 005 es incremental; se fusiona con el de la 004 sin pisar ningún código.
const cat4 = readJson(join(c4, 'errors/error-catalog.json'));
const cat5 = readJson(join(c5, 'errors/error-catalog.json'));
const e4 = cat4.errors ?? die('el catálogo de la 004 no declara "errors"');
const e5 = cat5.errors ?? die('el catálogo de la 005 no declara "errors"');
for (const code of Object.keys(e5)) {
  if (code in e4) die(`código de error duplicado en los catálogos de 004 y 005: ${code}`);
}
const meta5 = cat5['x-sdd-metadata'] ?? die('el catálogo de la 005 no declara x-sdd-metadata');
for (const code of meta5.inherited ?? []) {
  if (!(code in e4)) die(`el catálogo de la 005 hereda ${code}, que no existe en el catálogo de la 004`);
}
const added = [...(meta5.added ?? [])].sort().join(',');
if (added !== Object.keys(e5).sort().join(',')) die('x-sdd-metadata.added del catálogo de la 005 no coincide con sus códigos');
mkdirSync(join(stage, 'errors'), { recursive: true });
writeFileSync(join(stage, 'errors/error-catalog.json'), JSON.stringify({ ...cat5, errors: { ...e4, ...e5 } }, null, 2));

// Esquemas: los de la 004 (de los que dependen los $ref) más los de la 005, con x-sdd-metadata validado.
mkdirSync(join(stage, 'schemas'), { recursive: true });
cpSync(join(c4, 'schemas'), join(stage, 'schemas'), { recursive: true });
const SEMVER = /^\d+\.\d+\.\d+$/;
const STATUS = new Set(['DRAFT', 'REVIEW', 'APPROVED', 'LOCKED']);
for (const file of readdirSync(join(c5, 'schemas')).filter((f) => f.endsWith('.schema.json')).sort()) {
  const doc = readJson(join(c5, 'schemas', file));
  const meta = doc['x-sdd-metadata'];
  if (!meta || !SEMVER.test(meta.version ?? '') || !STATUS.has(meta.status) || !Array.isArray(meta.traceability) || meta.traceability.length === 0) {
    die(`${file}: x-sdd-metadata inválido (se exige version semver, status y traceability no vacía)`);
  }
  delete doc.$ref;
  const text = JSON.stringify(doc, null, 2).replaceAll('argos.local/contracts/005/schemas/', 'argos.local/contracts/schemas/');
  writeFileSync(join(stage, 'schemas', file), text);
}

// Máquinas y OpenAPI: solo los de la 005.
cpSync(join(c5, 'state-machines'), join(stage, 'state-machines'), { recursive: true });
mkdirSync(join(stage, 'openapi'), { recursive: true });
for (const file of readdirSync(join(c5, 'openapi')).filter((f) => f.endsWith('.openapi.yaml'))) {
  const text = readFileSync(join(c5, 'openapi', file), 'utf8').replaceAll('../../../004-catalogos-registros-archivos/contracts/schemas/', '../schemas/');
  writeFileSync(join(stage, 'openapi', file), text);
}
console.log(`[SDD Contract Compiler] Catálogos fusionados: ${Object.keys(e4).length} (004) + ${Object.keys(e5).length} (005) = ${Object.keys(e4).length + Object.keys(e5).length} códigos`);
JS
  echo "[SDD Contract Compiler] Regenerando $OUT_DIR/v33 (feature 005)..."
  node scripts/codegen.mjs --contracts "$STAGE_DIR" --out "${OUT_DIR%/}/v33"
  if [[ -n "$(git diff --stat -- src/generated/api 2>/dev/null)" ]]; then
    echo "[ERROR] La compilación de la 005 modificó src/generated/api (INV-ARCH-003)" >&2
    exit 1
  fi
  echo "[SDD Contract Compiler] git diff --stat -- src/generated/api vacío: OK"
  exit 0
fi

if [[ "$FEATURE" == "006" ]]; then
  OUT_DIR="${OUT_DIR:-src/generated}"
  case "${OUT_DIR%/}" in
    src/generated/api|src/generated/errors|src/generated/machines|src/generated/schemas|src/generated/ops|src/generated/v31|src/generated/v33|src/generated/catalogs|"$PWD/src/generated/api"|"$PWD/src/generated/errors"|"$PWD/src/generated/machines"|"$PWD/src/generated/schemas"|"$PWD/src/generated/ops"|"$PWD/src/generated/v31"|"$PWD/src/generated/v33"|"$PWD/src/generated/catalogs")
      echo "[ERROR] La 006 no puede escribir sobre artefactos de la 002, 003, 004 o 005 ($OUT_DIR); destino admitido: src/generated/ (raíz) o un directorio ajeno" >&2
      exit 2
      ;;
  esac
  C4_DIR="specs/004-catalogos-registros-archivos/contracts"
  C5_DIR="specs/005-album-archivos-clinicos/contracts"
  for inherited_dir in "$C4_DIR" "$C5_DIR"; do
    if [[ ! -d "$inherited_dir" ]]; then
      echo "[ERROR] La 006 hereda de la 004 y la 005 y falta $inherited_dir" >&2
      exit 1
    fi
  done
  STAGE_DIR="$(mktemp -d)"
  trap 'rm -rf "$STAGE_DIR"' EXIT
  echo "[SDD Contract Compiler] Fusionando catálogos 004 + 005 + 006 y preparando ensayo (feature 006)..."
  SDD_C4="$C4_DIR" SDD_C5="$C5_DIR" SDD_C6="$CONTRACTS_DIR" SDD_STAGE="$STAGE_DIR" node --input-type=module - <<'JS'
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const { SDD_C4: c4, SDD_C5: c5, SDD_C6: c6, SDD_STAGE: stage } = process.env;
const die = (message) => {
  console.error(`[ERROR] ${message}`);
  process.exit(1);
};
const readJson = (path) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    return die(`no se pudo leer ${path}: ${e.message}`);
  }
};

// Catálogos: el de la 006 es incremental; se fusiona con la unión 004 + 005 sin pisar ningún código (duplicados prohibidos).
const cat4 = readJson(join(c4, 'errors/error-catalog.json'));
const cat5 = readJson(join(c5, 'errors/error-catalog.json'));
const cat6 = readJson(join(c6, 'errors/error-catalog.json'));
const e4 = cat4.errors ?? die('el catálogo de la 004 no declara "errors"');
const e5 = cat5.errors ?? die('el catálogo de la 005 no declara "errors"');
const e6 = cat6.errors ?? die('el catálogo de la 006 no declara "errors"');
for (const code of Object.keys(e5)) {
  if (code in e4) die(`código de error duplicado en los catálogos de 004 y 005: ${code}`);
}
const union = { ...e4, ...e5 };
for (const code of Object.keys(e6)) {
  if (code in e4) die(`código de error duplicado en los catálogos de 004 y 006: ${code}`);
  if (code in e5) die(`código de error duplicado en los catálogos de 005 y 006: ${code}`);
}
const meta6 = cat6['x-sdd-metadata'] ?? die('el catálogo de la 006 no declara x-sdd-metadata');
for (const code of meta6.inherited ?? []) {
  if (!(code in union)) die(`el catálogo de la 006 hereda ${code}, que no existe en los catálogos de la 004 ni de la 005`);
}
const added = [...(meta6.added ?? [])].sort().join(',');
if (added !== Object.keys(e6).sort().join(',')) die('x-sdd-metadata.added del catálogo de la 006 no coincide con sus códigos');
mkdirSync(join(stage, 'errors'), { recursive: true });
writeFileSync(join(stage, 'errors/error-catalog.json'), JSON.stringify({ ...cat6, errors: { ...union, ...e6 } }, null, 2));

// Esquemas: los de la 004 (de los que dependen los $ref a common, pet e identidad) más los de la 006, con x-sdd-metadata validado.
mkdirSync(join(stage, 'schemas'), { recursive: true });
cpSync(join(c4, 'schemas'), join(stage, 'schemas'), { recursive: true });
const SEMVER = /^\d+\.\d+\.\d+$/;
const STATUS = new Set(['DRAFT', 'REVIEW', 'APPROVED', 'LOCKED']);
for (const file of readdirSync(join(c6, 'schemas')).filter((f) => f.endsWith('.schema.json')).sort()) {
  const doc = readJson(join(c6, 'schemas', file));
  const meta = doc['x-sdd-metadata'];
  if (!meta || !SEMVER.test(meta.version ?? '') || !STATUS.has(meta.status) || !Array.isArray(meta.traceability) || meta.traceability.length === 0) {
    die(`${file}: x-sdd-metadata inválido (se exige version semver, status y traceability no vacía)`);
  }
  delete doc.$ref;
  const text = JSON.stringify(doc, null, 2).replaceAll('argos.local/contracts/006/schemas/', 'argos.local/contracts/schemas/');
  writeFileSync(join(stage, 'schemas', file), text);
}

// Máquinas y OpenAPI: solo los de la 006.
cpSync(join(c6, 'state-machines'), join(stage, 'state-machines'), { recursive: true });
mkdirSync(join(stage, 'openapi'), { recursive: true });
for (const file of readdirSync(join(c6, 'openapi')).filter((f) => f.endsWith('.openapi.yaml'))) {
  const text = readFileSync(join(c6, 'openapi', file), 'utf8')
    .replaceAll('../../../004-catalogos-registros-archivos/contracts/schemas/', '../schemas/')
    .replaceAll('https://argos.local/contracts/schemas/', '../schemas/'); // los $ref absolutos a common.schema se resuelven en el ensayo
  writeFileSync(join(stage, 'openapi', file), text);
}
console.log(`[SDD Contract Compiler] Catálogos fusionados: ${Object.keys(e4).length} (004) + ${Object.keys(e5).length} (005) + ${Object.keys(e6).length} (006) = ${Object.keys(union).length + Object.keys(e6).length} códigos`);
JS
  echo "[SDD Contract Compiler] Regenerando $OUT_DIR/v34 (feature 006)..."
  node scripts/codegen.mjs --contracts "$STAGE_DIR" --out "${OUT_DIR%/}/v34"
  if [[ -n "$(git diff --stat -- src/generated/api 2>/dev/null)" ]]; then
    echo "[ERROR] La compilación de la 006 modificó src/generated/api (INV-ARCH-003)" >&2
    exit 1
  fi
  echo "[SDD Contract Compiler] git diff --stat -- src/generated/api vacío: OK"
  exit 0
fi

if [[ "$FEATURE" == "009" ]]; then
  OUT_DIR="${OUT_DIR:-src/generated}"
  case "${OUT_DIR%/}" in
    src/generated/api|src/generated/errors|src/generated/machines|src/generated/schemas|src/generated/ops|src/generated/v31|src/generated/v33|src/generated/v34|src/generated/catalogs|"$PWD/src/generated/api"|"$PWD/src/generated/errors"|"$PWD/src/generated/machines"|"$PWD/src/generated/schemas"|"$PWD/src/generated/ops"|"$PWD/src/generated/v31"|"$PWD/src/generated/v33"|"$PWD/src/generated/v34"|"$PWD/src/generated/catalogs")
      echo "[ERROR] La 009 no puede escribir sobre artefactos de la 002, 003, 004, 005 o 006 ($OUT_DIR); destino admitido: src/generated/ (raíz) o un directorio ajeno" >&2
      exit 2
      ;;
  esac
  C4_DIR="specs/004-catalogos-registros-archivos/contracts"
  C5_DIR="specs/005-album-archivos-clinicos/contracts"
  C6_DIR="specs/006-escena-hogar-pixel-art/contracts"
  for inherited_dir in "$C4_DIR" "$C5_DIR" "$C6_DIR"; do
    if [[ ! -d "$inherited_dir" ]]; then
      echo "[ERROR] La 009 hereda de la 004, la 005 y la 006 y falta $inherited_dir" >&2
      exit 1
    fi
  done
  STAGE_DIR="$(mktemp -d)"
  trap 'rm -rf "$STAGE_DIR"' EXIT
  echo "[SDD Contract Compiler] Fusionando catálogos 004 + 005 + 006 + 009 y preparando ensayo (feature 009)..."
  SDD_C4="$C4_DIR" SDD_C5="$C5_DIR" SDD_C6="$C6_DIR" SDD_C9="$CONTRACTS_DIR" SDD_STAGE="$STAGE_DIR" node --input-type=module - <<'JS'
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const { SDD_C4: c4, SDD_C5: c5, SDD_C6: c6, SDD_C9: c9, SDD_STAGE: stage } = process.env;
const die = (message) => {
  console.error(`[ERROR] ${message}`);
  process.exit(1);
};
const readJson = (path) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    return die(`no se pudo leer ${path}: ${e.message}`);
  }
};

// Catálogos: el de la 009 es incremental; se fusiona con la unión 004 + 005 + 006 sin pisar ningún código (duplicados prohibidos).
const errorsOf = (dir, label) => (readJson(join(dir, 'errors/error-catalog.json')).errors ?? die(`el catálogo de la ${label} no declara "errors"`));
const e4 = errorsOf(c4, '004');
const e5 = errorsOf(c5, '005');
const e6 = errorsOf(c6, '006');
const cat9 = readJson(join(c9, 'errors/error-catalog.json'));
const e9 = cat9.errors ?? die('el catálogo de la 009 no declara "errors"');
const union = {};
for (const [label, entries] of [['004', e4], ['005', e5], ['006', e6]]) {
  for (const code of Object.keys(entries)) {
    if (code in union) die(`código de error duplicado en los catálogos de ${label} y uno anterior: ${code}`);
    union[code] = entries[code];
  }
}
for (const code of Object.keys(e9)) {
  if (code in union) die(`código de error duplicado en los catálogos de 009 y uno de 004/005/006: ${code}`);
}
const meta9 = cat9['x-sdd-metadata'] ?? die('el catálogo de la 009 no declara x-sdd-metadata');
for (const code of meta9.inherited ?? []) {
  if (!(code in union)) die(`el catálogo de la 009 hereda ${code}, que no existe en los catálogos de la 004, la 005 ni la 006`);
}
const added = [...(meta9.added ?? [])].sort().join(',');
if (added !== Object.keys(e9).sort().join(',')) die('x-sdd-metadata.added del catálogo de la 009 no coincide con sus códigos');
mkdirSync(join(stage, 'errors'), { recursive: true });
writeFileSync(join(stage, 'errors/error-catalog.json'), JSON.stringify({ ...cat9, errors: { ...union, ...e9 } }, null, 2));

// Esquemas: la 009 no tiene schemas/ propios (MIF-06); se toman los de la 004 (ProblemDetails y Uuid de common.schema.json).
mkdirSync(join(stage, 'schemas'), { recursive: true });
cpSync(join(c4, 'schemas'), join(stage, 'schemas'), { recursive: true });

// Máquinas y OpenAPI: solo los de la 009 (x-sdd-metadata válida).
const SEMVER = /^\d+\.\d+\.\d+$/;
const STATUS = new Set(['DRAFT', 'REVIEW', 'APPROVED', 'LOCKED']);
const metaOk = (meta) => meta && SEMVER.test(meta.version ?? '') && STATUS.has(meta.status) && Array.isArray(meta.traceability) && meta.traceability.length > 0;
cpSync(join(c9, 'state-machines'), join(stage, 'state-machines'), { recursive: true });
for (const file of readdirSync(join(c9, 'state-machines')).filter((f) => f.endsWith('.machine.json')).sort()) {
  if (!metaOk(readJson(join(c9, 'state-machines', file))['x-sdd-metadata'])) die(`${file}: x-sdd-metadata inválido (se exige version semver, status y traceability no vacía)`);
}
mkdirSync(join(stage, 'openapi'), { recursive: true });
for (const file of readdirSync(join(c9, 'openapi')).filter((f) => f.endsWith('.openapi.yaml'))) {
  const text = readFileSync(join(c9, 'openapi', file), 'utf8').replaceAll('https://argos.local/contracts/schemas/', '../schemas/');
  writeFileSync(join(stage, 'openapi', file), text);
}
console.log(`[SDD Contract Compiler] Catálogos fusionados: ${Object.keys(e4).length} (004) + ${Object.keys(e5).length} (005) + ${Object.keys(e6).length} (006) + ${Object.keys(e9).length} (009) = ${Object.keys(union).length + Object.keys(e9).length} códigos`);
JS
  echo "[SDD Contract Compiler] Regenerando $OUT_DIR/v35 (feature 009)..."
  node scripts/codegen.mjs --contracts "$STAGE_DIR" --out "${OUT_DIR%/}/v35"
  if [[ -n "$(git diff --stat -- src/generated/api 2>/dev/null)" ]]; then
    echo "[ERROR] La compilación de la 009 modificó src/generated/api (INV-ARCH-003)" >&2
    exit 1
  fi
  echo "[SDD Contract Compiler] git diff --stat -- src/generated/api vacío: OK"
  exit 0
fi

if [[ "$FEATURE" == "010" ]]; then
  OUT_DIR="${OUT_DIR:-src/generated}"
  case "${OUT_DIR%/}" in
    src/generated/api|src/generated/errors|src/generated/machines|src/generated/schemas|src/generated/ops|src/generated/v31|src/generated/v33|src/generated/v34|src/generated/v35|src/generated/catalogs|"$PWD/src/generated/api"|"$PWD/src/generated/errors"|"$PWD/src/generated/machines"|"$PWD/src/generated/schemas"|"$PWD/src/generated/ops"|"$PWD/src/generated/v31"|"$PWD/src/generated/v33"|"$PWD/src/generated/v34"|"$PWD/src/generated/v35"|"$PWD/src/generated/catalogs")
      echo "[ERROR] La 010 no puede escribir sobre artefactos de la 002, 003, 004, 005, 006 o 009 ($OUT_DIR); destino admitido: src/generated/ (raíz) o un directorio ajeno" >&2
      exit 2
      ;;
  esac
  C4_DIR="specs/004-catalogos-registros-archivos/contracts"
  C5_DIR="specs/005-album-archivos-clinicos/contracts"
  C6_DIR="specs/006-escena-hogar-pixel-art/contracts"
  C9_DIR="specs/009-aprobacion-admin-correo/contracts"
  for inherited_dir in "$C4_DIR" "$C5_DIR" "$C6_DIR" "$C9_DIR"; do
    if [[ ! -d "$inherited_dir" ]]; then
      echo "[ERROR] La 010 hereda de la 004, la 005, la 006 y la 009 y falta $inherited_dir" >&2
      exit 1
    fi
  done
  STAGE_DIR="$(mktemp -d)"
  trap 'rm -rf "$STAGE_DIR"' EXIT
  echo "[SDD Contract Compiler] Fusionando catálogos 004 + 005 + 006 + 009 + 010 y preparando ensayo (feature 010)..."
  SDD_C4="$C4_DIR" SDD_C5="$C5_DIR" SDD_C6="$C6_DIR" SDD_C9="$C9_DIR" SDD_C10="$CONTRACTS_DIR" SDD_STAGE="$STAGE_DIR" node --input-type=module - <<'JS'
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const { SDD_C4: c4, SDD_C5: c5, SDD_C6: c6, SDD_C9: c9, SDD_C10: c10, SDD_STAGE: stage } = process.env;
const die = (message) => {
  console.error(`[ERROR] ${message}`);
  process.exit(1);
};
const readJson = (path) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    return die(`no se pudo leer ${path}: ${e.message}`);
  }
};

// Catálogos: el de la 010 es incremental; se fusiona con la unión 004 + 005 + 006 + 009 sin pisar ningún código (duplicados prohibidos).
const errorsOf = (dir, label) => (readJson(join(dir, 'errors/error-catalog.json')).errors ?? die(`el catálogo de la ${label} no declara "errors"`));
const union = {};
const counts = {};
for (const [label, dir] of [['004', c4], ['005', c5], ['006', c6], ['009', c9]]) {
  const entries = errorsOf(dir, label);
  counts[label] = Object.keys(entries).length;
  for (const code of Object.keys(entries)) {
    if (code in union) die(`código de error duplicado en los catálogos de ${label} y uno anterior: ${code}`);
    union[code] = entries[code];
  }
}
const cat10 = readJson(join(c10, 'errors/error-catalog.json'));
const e10 = cat10.errors ?? die('el catálogo de la 010 no declara "errors"');
for (const code of Object.keys(e10)) {
  if (code in union) die(`código de error duplicado en los catálogos de 010 y uno de 004/005/006/009: ${code}`);
}
const meta10 = cat10['x-sdd-metadata'] ?? die('el catálogo de la 010 no declara x-sdd-metadata');
for (const code of meta10.inherited ?? []) {
  if (!(code in union)) die(`el catálogo de la 010 hereda ${code}, que no existe en los catálogos de la 004, la 005, la 006 ni la 009`);
}
const added = [...(meta10.added ?? [])].sort().join(',');
if (added !== Object.keys(e10).sort().join(',')) die('x-sdd-metadata.added del catálogo de la 010 no coincide con sus códigos');
mkdirSync(join(stage, 'errors'), { recursive: true });
writeFileSync(join(stage, 'errors/error-catalog.json'), JSON.stringify({ ...cat10, errors: { ...union, ...e10 } }, null, 2));

// Esquemas: los de la 004 (de los que dependen los $ref a identity y common) más los de la 010, con x-sdd-metadata validado.
mkdirSync(join(stage, 'schemas'), { recursive: true });
cpSync(join(c4, 'schemas'), join(stage, 'schemas'), { recursive: true });
const SEMVER = /^\d+\.\d+\.\d+$/;
const STATUS = new Set(['DRAFT', 'REVIEW', 'APPROVED', 'LOCKED']);
const metaOk = (meta) => meta && SEMVER.test(meta.version ?? '') && STATUS.has(meta.status) && Array.isArray(meta.traceability) && meta.traceability.length > 0;
for (const file of readdirSync(join(c10, 'schemas')).filter((f) => f.endsWith('.schema.json')).sort()) {
  const doc = readJson(join(c10, 'schemas', file));
  if (!metaOk(doc['x-sdd-metadata'])) die(`${file}: x-sdd-metadata inválido (se exige version semver, status y traceability no vacía)`);
  delete doc.$ref;
  writeFileSync(join(stage, 'schemas', file), JSON.stringify(doc, null, 2));
}

// Máquinas: la 010 no define ninguna (el generador exige el directorio, vacío). OpenAPI: solo el de la 010 (x-sdd-metadata válida).
mkdirSync(join(stage, 'state-machines'), { recursive: true });
mkdirSync(join(stage, 'openapi'), { recursive: true });
for (const file of readdirSync(join(c10, 'openapi')).filter((f) => f.endsWith('.openapi.yaml'))) {
  const text = readFileSync(join(c10, 'openapi', file), 'utf8').replaceAll('https://argos.local/contracts/schemas/', '../schemas/');
  if (!/x-sdd-metadata:/.test(text) || !/traceability: \[/.test(text)) die(`${file}: sin x-sdd-metadata ni traceability`);
  writeFileSync(join(stage, 'openapi', file), text);
}
console.log(`[SDD Contract Compiler] Catálogos fusionados: ${counts['004']} (004) + ${counts['005']} (005) + ${counts['006']} (006) + ${counts['009']} (009) + ${Object.keys(e10).length} (010) = ${Object.keys(union).length + Object.keys(e10).length} códigos`);
JS
  echo "[SDD Contract Compiler] Regenerando $OUT_DIR/v36 (feature 010)..."
  node scripts/codegen.mjs --contracts "$STAGE_DIR" --out "${OUT_DIR%/}/v36"
  if [[ -n "$(git diff --stat -- src/generated/api 2>/dev/null)" ]]; then
    echo "[ERROR] La compilación de la 010 modificó src/generated/api (INV-ARCH-003)" >&2
    exit 1
  fi
  echo "[SDD Contract Compiler] git diff --stat -- src/generated/api vacío: OK"
  exit 0
fi

if [[ "$FEATURE" == "011" ]]; then
  OUT_DIR="${OUT_DIR:-src/generated}"
  case "${OUT_DIR%/}" in
    src/generated/api|src/generated/errors|src/generated/machines|src/generated/schemas|src/generated/ops|src/generated/v31|src/generated/v33|src/generated/v34|src/generated/v35|src/generated/v36|src/generated/catalogs|"$PWD/src/generated/api"|"$PWD/src/generated/errors"|"$PWD/src/generated/machines"|"$PWD/src/generated/schemas"|"$PWD/src/generated/ops"|"$PWD/src/generated/v31"|"$PWD/src/generated/v33"|"$PWD/src/generated/v34"|"$PWD/src/generated/v35"|"$PWD/src/generated/v36"|"$PWD/src/generated/catalogs")
      echo "[ERROR] La 011 no puede escribir sobre artefactos de la 002, 003, 004, 005, 006, 009 o 010 ($OUT_DIR); destino admitido: src/generated/ (raíz) o un directorio ajeno" >&2
      exit 2
      ;;
  esac
  C4_DIR="specs/004-catalogos-registros-archivos/contracts"
  C5_DIR="specs/005-album-archivos-clinicos/contracts"
  C6_DIR="specs/006-escena-hogar-pixel-art/contracts"
  C9_DIR="specs/009-aprobacion-admin-correo/contracts"
  C10_DIR="specs/010-tipi-identidad-legal-borde/contracts"
  for inherited_dir in "$C4_DIR" "$C5_DIR" "$C6_DIR" "$C9_DIR" "$C10_DIR"; do
    if [[ ! -d "$inherited_dir" ]]; then
      echo "[ERROR] La 011 hereda de la 004, la 005, la 006, la 009 y la 010 y falta $inherited_dir" >&2
      exit 1
    fi
  done
  STAGE_DIR="$(mktemp -d)"
  trap 'rm -rf "$STAGE_DIR"' EXIT
  echo "[SDD Contract Compiler] Fusionando catálogos 004 + 005 + 006 + 009 + 010 + 011 y preparando ensayo (feature 011)..."
  SDD_C4="$C4_DIR" SDD_C5="$C5_DIR" SDD_C6="$C6_DIR" SDD_C9="$C9_DIR" SDD_C10="$C10_DIR" SDD_C11="$CONTRACTS_DIR" SDD_STAGE="$STAGE_DIR" node --input-type=module - <<'JS'
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const { SDD_C4: c4, SDD_C5: c5, SDD_C6: c6, SDD_C9: c9, SDD_C10: c10, SDD_C11: c11, SDD_STAGE: stage } = process.env;
const die = (message) => {
  console.error(`[ERROR] ${message}`);
  process.exit(1);
};
const readJson = (path) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    return die(`no se pudo leer ${path}: ${e.message}`);
  }
};

// Catálogos: el de la 011 es incremental; se fusiona con la unión 004 + 005 + 006 + 009 + 010 sin pisar ningún código (duplicados prohibidos).
const errorsOf = (dir, label) => (readJson(join(dir, 'errors/error-catalog.json')).errors ?? die(`el catálogo de la ${label} no declara "errors"`));
const union = {};
const counts = {};
for (const [label, dir] of [['004', c4], ['005', c5], ['006', c6], ['009', c9], ['010', c10]]) {
  const entries = errorsOf(dir, label);
  counts[label] = Object.keys(entries).length;
  for (const code of Object.keys(entries)) {
    if (code in union) die(`código de error duplicado en los catálogos de ${label} y uno anterior: ${code}`);
    union[code] = entries[code];
  }
}
const cat11 = readJson(join(c11, 'errors/error-catalog.json'));
const e11 = cat11.errors ?? die('el catálogo de la 011 no declara "errors"');
for (const code of Object.keys(e11)) {
  if (code in union) die(`código de error duplicado en los catálogos de 011 y uno de 004/005/006/009/010: ${code}`);
}
const meta11 = cat11['x-sdd-metadata'] ?? die('el catálogo de la 011 no declara x-sdd-metadata');
for (const code of meta11.inherited ?? []) {
  if (!(code in union)) die(`el catálogo de la 011 hereda ${code}, que no existe en los catálogos de la 004, la 005, la 006, la 009 ni la 010`);
}
const added = [...(meta11.added ?? [])].sort().join(',');
if (added !== Object.keys(e11).sort().join(',')) die('x-sdd-metadata.added del catálogo de la 011 no coincide con sus códigos');
mkdirSync(join(stage, 'errors'), { recursive: true });
writeFileSync(join(stage, 'errors/error-catalog.json'), JSON.stringify({ ...cat11, errors: { ...union, ...e11 } }, null, 2));

// Esquemas: los de la 004 (de los que depende el $ref a common) más los de la 011, con x-sdd-metadata validado.
mkdirSync(join(stage, 'schemas'), { recursive: true });
cpSync(join(c4, 'schemas'), join(stage, 'schemas'), { recursive: true });
const SEMVER = /^\d+\.\d+\.\d+$/;
const STATUS = new Set(['DRAFT', 'REVIEW', 'APPROVED', 'LOCKED']);
const metaOk = (meta) => meta && SEMVER.test(meta.version ?? '') && STATUS.has(meta.status) && Array.isArray(meta.traceability) && meta.traceability.length > 0;
for (const file of readdirSync(join(c11, 'schemas')).filter((f) => f.endsWith('.schema.json')).sort()) {
  const doc = readJson(join(c11, 'schemas', file));
  if (!metaOk(doc['x-sdd-metadata'])) die(`${file}: x-sdd-metadata inválido (se exige version semver, status y traceability no vacía)`);
  delete doc.$ref;
  // `x-sdd-constants` documenta las constantes de app-config.ts (INV-ARCH-006); no es una palabra que Ajv conozca y solo se quita de la copia de ensayo.
  delete doc['x-sdd-constants'];
  writeFileSync(join(stage, 'schemas', file), JSON.stringify(doc, null, 2));
}

// Máquinas y OpenAPI: solo los de la 011 (x-sdd-metadata válida).
mkdirSync(join(stage, 'state-machines'), { recursive: true });
for (const file of readdirSync(join(c11, 'state-machines')).filter((f) => f.endsWith('.machine.json')).sort()) {
  const doc = readJson(join(c11, 'state-machines', file));
  if (!metaOk(doc['x-sdd-metadata'])) die(`${file}: x-sdd-metadata inválido (se exige version semver, status y traceability no vacía)`);
  writeFileSync(join(stage, 'state-machines', file), JSON.stringify(doc, null, 2));
}
mkdirSync(join(stage, 'openapi'), { recursive: true });
for (const file of readdirSync(join(c11, 'openapi')).filter((f) => f.endsWith('.openapi.yaml'))) {
  const text = readFileSync(join(c11, 'openapi', file), 'utf8').replaceAll('https://argos.local/contracts/schemas/', '../schemas/');
  if (!/x-sdd-metadata:/.test(text) || !/traceability: \[/.test(text)) die(`${file}: sin x-sdd-metadata ni traceability`);
  writeFileSync(join(stage, 'openapi', file), text);
}
console.log(`[SDD Contract Compiler] Catálogos fusionados: ${counts['004']} (004) + ${counts['005']} (005) + ${counts['006']} (006) + ${counts['009']} (009) + ${counts['010']} (010) + ${Object.keys(e11).length} (011) = ${Object.keys(union).length + Object.keys(e11).length} códigos`);
JS
  echo "[SDD Contract Compiler] Regenerando $OUT_DIR/v37 (feature 011)..."
  node scripts/codegen.mjs --contracts "$STAGE_DIR" --out "${OUT_DIR%/}/v37"
  if [[ -n "$(git diff --stat -- src/generated/api 2>/dev/null)" ]]; then
    echo "[ERROR] La compilación de la 011 modificó src/generated/api (INV-ARCH-003)" >&2
    exit 1
  fi
  echo "[SDD Contract Compiler] git diff --stat -- src/generated/api vacío: OK"
  exit 0
fi

if [[ "$FEATURE" == "012" ]]; then
  OUT_DIR="${OUT_DIR:-src/generated}"
  case "${OUT_DIR%/}" in
    src/generated/api|src/generated/errors|src/generated/machines|src/generated/schemas|src/generated/ops|src/generated/v31|src/generated/v33|src/generated/v34|src/generated/v35|src/generated/v36|src/generated/v37|src/generated/catalogs|"$PWD/src/generated/api"|"$PWD/src/generated/errors"|"$PWD/src/generated/machines"|"$PWD/src/generated/schemas"|"$PWD/src/generated/ops"|"$PWD/src/generated/v31"|"$PWD/src/generated/v33"|"$PWD/src/generated/v34"|"$PWD/src/generated/v35"|"$PWD/src/generated/v36"|"$PWD/src/generated/v37"|"$PWD/src/generated/catalogs")
      echo "[ERROR] La 012 no puede escribir sobre artefactos de la 002, 003, 004, 005, 006, 009, 010 o 011 ($OUT_DIR); destino admitido: src/generated/ (raíz) o un directorio ajeno" >&2
      exit 2
      ;;
  esac
  C4_DIR="specs/004-catalogos-registros-archivos/contracts"
  C5_DIR="specs/005-album-archivos-clinicos/contracts"
  C6_DIR="specs/006-escena-hogar-pixel-art/contracts"
  C9_DIR="specs/009-aprobacion-admin-correo/contracts"
  C10_DIR="specs/010-tipi-identidad-legal-borde/contracts"
  C11_DIR="specs/011-pulido-portal-hogares-admin/contracts"
  for inherited_dir in "$C4_DIR" "$C5_DIR" "$C6_DIR" "$C9_DIR" "$C10_DIR" "$C11_DIR"; do
    if [[ ! -d "$inherited_dir" ]]; then
      echo "[ERROR] La 012 hereda de la 004, la 005, la 006, la 009, la 010 y la 011 y falta $inherited_dir" >&2
      exit 1
    fi
  done
  STAGE_DIR="$(mktemp -d)"
  trap 'rm -rf "$STAGE_DIR"' EXIT
  echo "[SDD Contract Compiler] Fusionando catálogos 004 + 005 + 006 + 009 + 010 + 011 + 012 y preparando ensayo (feature 012)..."
  SDD_C4="$C4_DIR" SDD_C5="$C5_DIR" SDD_C6="$C6_DIR" SDD_C9="$C9_DIR" SDD_C10="$C10_DIR" SDD_C11="$C11_DIR" SDD_C12="$CONTRACTS_DIR" SDD_STAGE="$STAGE_DIR" node --input-type=module - <<'JS'
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const { SDD_C4: c4, SDD_C5: c5, SDD_C6: c6, SDD_C9: c9, SDD_C10: c10, SDD_C11: c11, SDD_C12: c12, SDD_STAGE: stage } = process.env;
const die = (message) => {
  console.error(`[ERROR] ${message}`);
  process.exit(1);
};
const readJson = (path) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    return die(`no se pudo leer ${path}: ${e.message}`);
  }
};

// Catálogos: el de la 012 es incremental; se fusiona con la unión 004..011 sin pisar ningún código (duplicados prohibidos).
const errorsOf = (dir, label) => (readJson(join(dir, 'errors/error-catalog.json')).errors ?? die(`el catálogo de la ${label} no declara "errors"`));
const union = {};
const counts = {};
for (const [label, dir] of [['004', c4], ['005', c5], ['006', c6], ['009', c9], ['010', c10], ['011', c11]]) {
  const entries = errorsOf(dir, label);
  counts[label] = Object.keys(entries).length;
  for (const code of Object.keys(entries)) {
    if (code in union) die(`código de error duplicado en los catálogos de ${label} y uno anterior: ${code}`);
    union[code] = entries[code];
  }
}
const cat12 = readJson(join(c12, 'errors/error-catalog.json'));
const e12 = cat12.errors ?? die('el catálogo de la 012 no declara "errors"');
for (const code of Object.keys(e12)) {
  if (code in union) die(`código de error duplicado en los catálogos de 012 y uno de 004/005/006/009/010/011: ${code}`);
}
const meta12 = cat12['x-sdd-metadata'] ?? die('el catálogo de la 012 no declara x-sdd-metadata');
for (const code of meta12.inherited ?? []) {
  if (code in union) continue;
  die(`el catálogo de la 012 hereda ${code}, que no existe en los catálogos de la 004, la 005, la 006, la 009, la 010 ni la 011`);
}
const added = [...(meta12.added ?? [])].sort().join(',');
if (added !== Object.keys(e12).sort().join(',')) die('x-sdd-metadata.added del catálogo de la 012 no coincide con sus códigos');
mkdirSync(join(stage, 'errors'), { recursive: true });
writeFileSync(join(stage, 'errors/error-catalog.json'), JSON.stringify({ ...cat12, errors: { ...union, ...e12 } }, null, 2));

// Esquemas: los de la 004 (de los que depende el $ref a common) más los de la 012, con x-sdd-metadata validado.
mkdirSync(join(stage, 'schemas'), { recursive: true });
cpSync(join(c4, 'schemas'), join(stage, 'schemas'), { recursive: true });
const SEMVER = /^\d+\.\d+\.\d+$/;
const STATUS = new Set(['DRAFT', 'REVIEW', 'APPROVED', 'LOCKED']);
const metaOk = (meta) => meta && SEMVER.test(meta.version ?? '') && STATUS.has(meta.status) && Array.isArray(meta.traceability) && meta.traceability.length > 0;
for (const file of readdirSync(join(c12, 'schemas')).filter((f) => f.endsWith('.schema.json')).sort()) {
  const doc = readJson(join(c12, 'schemas', file));
  if (!metaOk(doc['x-sdd-metadata'])) die(`${file}: x-sdd-metadata inválido (se exige version semver, status y traceability no vacía)`);
  delete doc.$ref;
  // `x-sdd-constants`, `x-sdd-normalization` y `x-sdd-field-matrix` documentan constantes (INV-ARCH-006), normalización de texto y la matriz «campos por acción × rol»; Ajv strict no las conoce y solo se quitan (a cualquier profundidad) de la copia de ensayo.
  const DOC_ONLY = new Set(['x-sdd-constants', 'x-sdd-normalization', 'x-sdd-field-matrix']);
  const strip = (node) => {
    if (Array.isArray(node)) node.forEach(strip);
    else if (node !== null && typeof node === 'object') {
      for (const key of Object.keys(node)) {
        if (DOC_ONLY.has(key)) delete node[key];
        else strip(node[key]);
      }
    }
  };
  strip(doc);
  writeFileSync(join(stage, 'schemas', file), JSON.stringify(doc, null, 2));
}

// Máquinas y OpenAPI: solo los de la 012 (x-sdd-metadata válida).
mkdirSync(join(stage, 'state-machines'), { recursive: true });
for (const file of readdirSync(join(c12, 'state-machines')).filter((f) => f.endsWith('.machine.json')).sort()) {
  const doc = readJson(join(c12, 'state-machines', file));
  if (!metaOk(doc['x-sdd-metadata'])) die(`${file}: x-sdd-metadata inválido (se exige version semver, status y traceability no vacía)`);
  writeFileSync(join(stage, 'state-machines', file), JSON.stringify(doc, null, 2));
}
mkdirSync(join(stage, 'openapi'), { recursive: true });
for (const file of readdirSync(join(c12, 'openapi')).filter((f) => f.endsWith('.openapi.yaml'))) {
  const text = readFileSync(join(c12, 'openapi', file), 'utf8').replaceAll('https://argos.local/contracts/schemas/', '../schemas/');
  if (!/x-sdd-metadata:/.test(text) || !/traceability: \[/.test(text)) die(`${file}: sin x-sdd-metadata ni traceability`);
  writeFileSync(join(stage, 'openapi', file), text);
}
console.log(`[SDD Contract Compiler] Catálogos fusionados: ${counts['004']} (004) + ${counts['005']} (005) + ${counts['006']} (006) + ${counts['009']} (009) + ${counts['010']} (010) + ${counts['011']} (011) + ${Object.keys(e12).length} (015) = ${Object.keys(union).length + Object.keys(e12).length} códigos`);
JS
  echo "[SDD Contract Compiler] Regenerando $OUT_DIR/v38 (feature 012)..."
  node scripts/codegen.mjs --contracts "$STAGE_DIR" --out "${OUT_DIR%/}/v38"
  if [[ -n "$(git diff --stat -- src/generated/api 2>/dev/null)" ]]; then
    echo "[ERROR] La compilación de la 012 modificó src/generated/api (INV-ARCH-003)" >&2
    exit 1
  fi
  echo "[SDD Contract Compiler] git diff --stat -- src/generated/api vacío: OK"
  exit 0
fi

if [[ "$FEATURE" == "015" ]]; then
  OUT_DIR="${OUT_DIR:-src/generated}"
  case "${OUT_DIR%/}" in
    src/generated/api|src/generated/errors|src/generated/machines|src/generated/schemas|src/generated/ops|src/generated/v31|src/generated/v33|src/generated/v34|src/generated/v35|src/generated/v36|src/generated/v37|src/generated/v38|src/generated/catalogs|"$PWD/src/generated/api"|"$PWD/src/generated/errors"|"$PWD/src/generated/machines"|"$PWD/src/generated/schemas"|"$PWD/src/generated/ops"|"$PWD/src/generated/v31"|"$PWD/src/generated/v33"|"$PWD/src/generated/v34"|"$PWD/src/generated/v35"|"$PWD/src/generated/v36"|"$PWD/src/generated/v37"|"$PWD/src/generated/v38"|"$PWD/src/generated/catalogs")
      echo "[ERROR] La 015 no puede escribir sobre artefactos de la 002, 003, 004, 005, 006, 009, 010, 011 o 012 ($OUT_DIR); destino admitido: src/generated/ (raíz) o un directorio ajeno" >&2
      exit 2
      ;;
  esac
  C4_DIR="specs/004-catalogos-registros-archivos/contracts"
  C5_DIR="specs/005-album-archivos-clinicos/contracts"
  C6_DIR="specs/006-escena-hogar-pixel-art/contracts"
  C9_DIR="specs/009-aprobacion-admin-correo/contracts"
  C10_DIR="specs/010-tipi-identidad-legal-borde/contracts"
  C11_DIR="specs/011-pulido-portal-hogares-admin/contracts"
  C12_DIR="specs/012-multiduenio-microchip-cuidador/contracts"
  for inherited_dir in "$C4_DIR" "$C5_DIR" "$C6_DIR" "$C9_DIR" "$C10_DIR" "$C11_DIR" "$C12_DIR"; do
    if [[ ! -d "$inherited_dir" ]]; then
      echo "[ERROR] La 015 hereda de la 004, la 005, la 006, la 009, la 010, la 011 y la 012 y falta $inherited_dir" >&2
      exit 1
    fi
  done
  STAGE_DIR="$(mktemp -d)"
  trap 'rm -rf "$STAGE_DIR"' EXIT
  echo "[SDD Contract Compiler] Fusionando catálogos 004 + 005 + 006 + 009 + 010 + 011 + 012 + 015 y preparando ensayo (feature 015)..."
  SDD_C4="$C4_DIR" SDD_C5="$C5_DIR" SDD_C6="$C6_DIR" SDD_C9="$C9_DIR" SDD_C10="$C10_DIR" SDD_C11="$C11_DIR" SDD_C12="$C12_DIR" SDD_C15="$CONTRACTS_DIR" SDD_STAGE="$STAGE_DIR" node --input-type=module - <<'JS'
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const { SDD_C4: c4, SDD_C5: c5, SDD_C6: c6, SDD_C9: c9, SDD_C10: c10, SDD_C11: c11, SDD_C12: c12, SDD_C15: c15, SDD_STAGE: stage } = process.env;
const die = (message) => {
  console.error(`[ERROR] ${message}`);
  process.exit(1);
};
const readJson = (path) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    return die(`no se pudo leer ${path}: ${e.message}`);
  }
};

// Catálogos: el de la 015 es incremental; se fusiona con la unión 004..012 sin pisar ningún código (duplicados prohibidos).
const errorsOf = (dir, label) => (readJson(join(dir, 'errors/error-catalog.json')).errors ?? die(`el catálogo de la ${label} no declara "errors"`));
const union = {};
const counts = {};
for (const [label, dir] of [['004', c4], ['005', c5], ['006', c6], ['009', c9], ['010', c10], ['011', c11], ['012', c12]]) {
  const entries = errorsOf(dir, label);
  counts[label] = Object.keys(entries).length;
  for (const code of Object.keys(entries)) {
    if (code in union) die(`código de error duplicado en los catálogos de ${label} y uno anterior: ${code}`);
    union[code] = entries[code];
  }
}
const cat15 = readJson(join(c15, 'errors/error-catalog.json'));
const e15 = cat15.errors ?? die('el catálogo de la 015 no declara "errors"');
for (const code of Object.keys(e15)) {
  if (code in union) die(`código de error duplicado en los catálogos de 015 y uno de 004/005/006/009/010/011/012: ${code}`);
}
const meta15 = cat15['x-sdd-metadata'] ?? die('el catálogo de la 015 no declara x-sdd-metadata');
for (const code of meta15.inherited ?? []) {
  if (code in union) continue;
  die(`el catálogo de la 015 hereda ${code}, que no existe en los catálogos de la 004, la 005, la 006, la 009, la 010, la 011 ni la 012`);
}
const added = [...(meta15.added ?? [])].sort().join(',');
if (added !== Object.keys(e15).sort().join(',')) die('x-sdd-metadata.added del catálogo de la 015 no coincide con sus códigos');
mkdirSync(join(stage, 'errors'), { recursive: true });
writeFileSync(join(stage, 'errors/error-catalog.json'), JSON.stringify({ ...cat15, errors: { ...union, ...e15 } }, null, 2));

// Esquemas: los de la 004 (de los que depende el $ref a common) más los de la 015, con x-sdd-metadata validado.
mkdirSync(join(stage, 'schemas'), { recursive: true });
cpSync(join(c4, 'schemas'), join(stage, 'schemas'), { recursive: true });
const SEMVER = /^\d+\.\d+\.\d+$/;
const STATUS = new Set(['DRAFT', 'REVIEW', 'APPROVED', 'LOCKED']);
const metaOk = (meta) => meta && SEMVER.test(meta.version ?? '') && STATUS.has(meta.status) && Array.isArray(meta.traceability) && meta.traceability.length > 0;
for (const file of readdirSync(join(c15, 'schemas')).filter((f) => f.endsWith('.schema.json')).sort()) {
  const doc = readJson(join(c15, 'schemas', file));
  if (!metaOk(doc['x-sdd-metadata'])) die(`${file}: x-sdd-metadata inválido (se exige version semver, status y traceability no vacía)`);
  delete doc.$ref;
  // `x-sdd-constants`, `x-sdd-normalization` y `x-sdd-field-matrix` documentan constantes (INV-ARCH-006), normalización de texto y la matriz «campos por acción × rol»; Ajv strict no las conoce y solo se quitan (a cualquier profundidad) de la copia de ensayo.
  const DOC_ONLY = new Set(['x-sdd-constants', 'x-sdd-normalization', 'x-sdd-field-matrix']);
  const strip = (node) => {
    if (Array.isArray(node)) node.forEach(strip);
    else if (node !== null && typeof node === 'object') {
      for (const key of Object.keys(node)) {
        if (DOC_ONLY.has(key)) delete node[key];
        else strip(node[key]);
      }
    }
  };
  strip(doc);
  writeFileSync(join(stage, 'schemas', file), JSON.stringify(doc, null, 2));
}

// Máquinas y OpenAPI: solo los de la 015 (x-sdd-metadata válida).
mkdirSync(join(stage, 'state-machines'), { recursive: true });
for (const file of readdirSync(join(c15, 'state-machines')).filter((f) => f.endsWith('.machine.json')).sort()) {
  const doc = readJson(join(c15, 'state-machines', file));
  if (!metaOk(doc['x-sdd-metadata'])) die(`${file}: x-sdd-metadata inválido (se exige version semver, status y traceability no vacía)`);
  writeFileSync(join(stage, 'state-machines', file), JSON.stringify(doc, null, 2));
}
mkdirSync(join(stage, 'openapi'), { recursive: true });
for (const file of readdirSync(join(c15, 'openapi')).filter((f) => f.endsWith('.openapi.yaml'))) {
  const text = readFileSync(join(c15, 'openapi', file), 'utf8').replaceAll('https://argos.local/contracts/schemas/', '../schemas/');
  if (!/x-sdd-metadata:/.test(text) || !/traceability: \[/.test(text)) die(`${file}: sin x-sdd-metadata ni traceability`);
  writeFileSync(join(stage, 'openapi', file), text);
}
console.log(`[SDD Contract Compiler] Catálogos fusionados: ${counts['004']} (004) + ${counts['005']} (005) + ${counts['006']} (006) + ${counts['009']} (009) + ${counts['010']} (010) + ${counts['011']} (011) + ${counts['012']} (012) + ${Object.keys(e15).length} (015) = ${Object.keys(union).length + Object.keys(e15).length} códigos`);
JS
  echo "[SDD Contract Compiler] Regenerando $OUT_DIR/v39 (feature 015)..."
  node scripts/codegen.mjs --contracts "$STAGE_DIR" --out "${OUT_DIR%/}/v39"
  if [[ -n "$(git diff --stat -- src/generated/api 2>/dev/null)" ]]; then
    echo "[ERROR] La compilación de la 015 modificó src/generated/api (INV-ARCH-003)" >&2
    exit 1
  fi
  echo "[SDD Contract Compiler] git diff --stat -- src/generated/api vacío: OK"
  exit 0
fi

if [[ "$FEATURE" == "016" ]]; then
  OUT_DIR="${OUT_DIR:-src/generated}"
  case "${OUT_DIR%/}" in
    src/generated/api|src/generated/errors|src/generated/machines|src/generated/schemas|src/generated/ops|src/generated/v31|src/generated/v33|src/generated/v34|src/generated/v35|src/generated/v36|src/generated/v37|src/generated/v38|src/generated/v39|src/generated/catalogs|"$PWD/src/generated/api"|"$PWD/src/generated/errors"|"$PWD/src/generated/machines"|"$PWD/src/generated/schemas"|"$PWD/src/generated/ops"|"$PWD/src/generated/v31"|"$PWD/src/generated/v33"|"$PWD/src/generated/v34"|"$PWD/src/generated/v35"|"$PWD/src/generated/v36"|"$PWD/src/generated/v37"|"$PWD/src/generated/v38"|"$PWD/src/generated/v39"|"$PWD/src/generated/catalogs")
      echo "[ERROR] La 016 no puede escribir sobre artefactos de la 002, 003, 004, 005, 006, 009, 010, 011, 012 o 015 ($OUT_DIR); destino admitido: src/generated/ (raíz) o un directorio ajeno" >&2
      exit 2
      ;;
  esac
  C4_DIR="specs/004-catalogos-registros-archivos/contracts"
  C5_DIR="specs/005-album-archivos-clinicos/contracts"
  C6_DIR="specs/006-escena-hogar-pixel-art/contracts"
  C9_DIR="specs/009-aprobacion-admin-correo/contracts"
  C10_DIR="specs/010-tipi-identidad-legal-borde/contracts"
  C11_DIR="specs/011-pulido-portal-hogares-admin/contracts"
  C12_DIR="specs/012-multiduenio-microchip-cuidador/contracts"
  C15_DIR="specs/015-invitaciones-cuidador-qr-admin/contracts"
  for inherited_dir in "$C4_DIR" "$C5_DIR" "$C6_DIR" "$C9_DIR" "$C10_DIR" "$C11_DIR" "$C12_DIR" "$C15_DIR"; do
    if [[ ! -d "$inherited_dir" ]]; then
      echo "[ERROR] La 016 hereda de la 004, la 005, la 006, la 009, la 010, la 011, la 012 y la 015 y falta $inherited_dir" >&2
      exit 1
    fi
  done
  STAGE_DIR="$(mktemp -d)"
  trap 'rm -rf "$STAGE_DIR"' EXIT
  echo "[SDD Contract Compiler] Fusionando catálogos 004 + 005 + 006 + 009 + 010 + 011 + 012 + 015 + 016 y preparando ensayo (feature 016)..."
  SDD_C4="$C4_DIR" SDD_C5="$C5_DIR" SDD_C6="$C6_DIR" SDD_C9="$C9_DIR" SDD_C10="$C10_DIR" SDD_C11="$C11_DIR" SDD_C12="$C12_DIR" SDD_C15="$C15_DIR" SDD_C16="$CONTRACTS_DIR" SDD_STAGE="$STAGE_DIR" node --input-type=module - <<'JS'
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const { SDD_C4: c4, SDD_C5: c5, SDD_C6: c6, SDD_C9: c9, SDD_C10: c10, SDD_C11: c11, SDD_C12: c12, SDD_C15: c15, SDD_C16: c16, SDD_STAGE: stage } = process.env;
const die = (message) => {
  console.error(`[ERROR] ${message}`);
  process.exit(1);
};
const readJson = (path) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    return die(`no se pudo leer ${path}: ${e.message}`);
  }
};

// Catálogos: el de la 016 es incremental; se fusiona con la unión 004..015 sin pisar ningún código (duplicados prohibidos).
const errorsOf = (dir, label) => (readJson(join(dir, 'errors/error-catalog.json')).errors ?? die(`el catálogo de la ${label} no declara "errors"`));
const union = {};
const counts = {};
for (const [label, dir] of [['004', c4], ['005', c5], ['006', c6], ['009', c9], ['010', c10], ['011', c11], ['012', c12], ['015', c15]]) {
  const entries = errorsOf(dir, label);
  counts[label] = Object.keys(entries).length;
  for (const code of Object.keys(entries)) {
    if (code in union) die(`código de error duplicado en los catálogos de ${label} y uno anterior: ${code}`);
    union[code] = entries[code];
  }
}
const cat16 = readJson(join(c16, 'errors/error-catalog.json'));
const e16 = cat16.errors ?? die('el catálogo de la 016 no declara "errors"');
for (const code of Object.keys(e16)) {
  if (code in union) die(`código de error duplicado en los catálogos de 016 y uno de 004/005/006/009/010/011/012/015: ${code}`);
}
const meta16 = cat16['x-sdd-metadata'] ?? die('el catálogo de la 016 no declara x-sdd-metadata');
for (const code of meta16.inherited ?? []) {
  if (code in union) continue;
  die(`el catálogo de la 016 hereda ${code}, que no existe en los catálogos de la 004, la 005, la 006, la 009, la 010, la 011, la 012 ni la 015`);
}
const added = [...(meta16.added ?? [])].sort().join(',');
if (added !== Object.keys(e16).sort().join(',')) die('x-sdd-metadata.added del catálogo de la 016 no coincide con sus códigos');
mkdirSync(join(stage, 'errors'), { recursive: true });
writeFileSync(join(stage, 'errors/error-catalog.json'), JSON.stringify({ ...cat16, errors: { ...union, ...e16 } }, null, 2));

// Esquemas: los de la 004 (de los que depende el $ref a common) más los de la 016, con x-sdd-metadata validado.
mkdirSync(join(stage, 'schemas'), { recursive: true });
cpSync(join(c4, 'schemas'), join(stage, 'schemas'), { recursive: true });
const SEMVER = /^\d+\.\d+\.\d+$/;
const STATUS = new Set(['DRAFT', 'REVIEW', 'APPROVED', 'LOCKED']);
const metaOk = (meta) => meta && SEMVER.test(meta.version ?? '') && STATUS.has(meta.status) && Array.isArray(meta.traceability) && meta.traceability.length > 0;
for (const file of readdirSync(join(c16, 'schemas')).filter((f) => f.endsWith('.schema.json')).sort()) {
  const doc = readJson(join(c16, 'schemas', file));
  if (!metaOk(doc['x-sdd-metadata'])) die(`${file}: x-sdd-metadata inválido (se exige version semver, status y traceability no vacía)`);
  delete doc.$ref;
  // `x-sdd-constants`, `x-sdd-normalization` y `x-sdd-field-matrix` documentan constantes (INV-ARCH-006), normalización de texto y la matriz «campos por acción × rol»; Ajv strict no las conoce y solo se quitan (a cualquier profundidad) de la copia de ensayo.
  const DOC_ONLY = new Set(['x-sdd-constants', 'x-sdd-normalization', 'x-sdd-field-matrix', 'x-sdd-text-policy', 'x-sdd-params-by-type']);
  const strip = (node) => {
    if (Array.isArray(node)) node.forEach(strip);
    else if (node !== null && typeof node === 'object') {
      for (const key of Object.keys(node)) {
        if (DOC_ONLY.has(key)) delete node[key];
        else strip(node[key]);
      }
    }
  };
  strip(doc);
  writeFileSync(join(stage, 'schemas', file), JSON.stringify(doc, null, 2));
}

// Máquinas y OpenAPI: solo los de la 016 (x-sdd-metadata válida).
mkdirSync(join(stage, 'state-machines'), { recursive: true });
for (const file of readdirSync(join(c16, 'state-machines')).filter((f) => f.endsWith('.machine.json')).sort()) {
  const doc = readJson(join(c16, 'state-machines', file));
  if (!metaOk(doc['x-sdd-metadata'])) die(`${file}: x-sdd-metadata inválido (se exige version semver, status y traceability no vacía)`);
  writeFileSync(join(stage, 'state-machines', file), JSON.stringify(doc, null, 2));
}
mkdirSync(join(stage, 'openapi'), { recursive: true });
for (const file of readdirSync(join(c16, 'openapi')).filter((f) => f.endsWith('.openapi.yaml'))) {
  const text = readFileSync(join(c16, 'openapi', file), 'utf8').replaceAll('https://argos.local/contracts/schemas/', '../schemas/');
  if (!/x-sdd-metadata:/.test(text) || !/traceability: \[/.test(text)) die(`${file}: sin x-sdd-metadata ni traceability`);
  writeFileSync(join(stage, 'openapi', file), text);
}
console.log(`[SDD Contract Compiler] Catálogos fusionados: ${counts['004']} (004) + ${counts['005']} (005) + ${counts['006']} (006) + ${counts['009']} (009) + ${counts['010']} (010) + ${counts['011']} (011) + ${counts['012']} (012) + ${counts['015']} (015) + ${Object.keys(e16).length} (016) = ${Object.keys(union).length + Object.keys(e16).length} códigos`);
JS
  echo "[SDD Contract Compiler] Regenerando $OUT_DIR/v40 (feature 016)..."
  node scripts/codegen.mjs --contracts "$STAGE_DIR" --out "${OUT_DIR%/}/v40"
  if [[ -n "$(git diff --stat -- src/generated/api 2>/dev/null)" ]]; then
    echo "[ERROR] La compilación de la 016 modificó src/generated/api (INV-ARCH-003)" >&2
    exit 1
  fi
  echo "[SDD Contract Compiler] git diff --stat -- src/generated/api vacío: OK"
  exit 0
fi

if [[ "$FEATURE" == "017" ]]; then
  OUT_DIR="${OUT_DIR:-src/generated}"
  case "${OUT_DIR%/}" in
    src/generated/api|src/generated/errors|src/generated/machines|src/generated/schemas|src/generated/ops|src/generated/v31|src/generated/v33|src/generated/v34|src/generated/v35|src/generated/v36|src/generated/v37|src/generated/v38|src/generated/v39|src/generated/v40|src/generated/catalogs|"$PWD/src/generated/api"|"$PWD/src/generated/errors"|"$PWD/src/generated/machines"|"$PWD/src/generated/schemas"|"$PWD/src/generated/ops"|"$PWD/src/generated/v31"|"$PWD/src/generated/v33"|"$PWD/src/generated/v34"|"$PWD/src/generated/v35"|"$PWD/src/generated/v36"|"$PWD/src/generated/v37"|"$PWD/src/generated/v38"|"$PWD/src/generated/v39"|"$PWD/src/generated/v40"|"$PWD/src/generated/catalogs")
      echo "[ERROR] La 017 no puede escribir sobre artefactos de la 002..016 ($OUT_DIR); destino admitido: src/generated/ (raíz) o un directorio ajeno" >&2
      exit 2
      ;;
  esac
  INHERITED_DIRS=(
    "specs/004-catalogos-registros-archivos/contracts"
    "specs/005-album-archivos-clinicos/contracts"
    "specs/006-escena-hogar-pixel-art/contracts"
    "specs/009-aprobacion-admin-correo/contracts"
    "specs/010-tipi-identidad-legal-borde/contracts"
    "specs/011-pulido-portal-hogares-admin/contracts"
    "specs/012-multiduenio-microchip-cuidador/contracts"
    "specs/015-invitaciones-cuidador-qr-admin/contracts"
    "specs/016-centro-notificaciones-tipi/contracts"
  )
  for inherited_dir in "${INHERITED_DIRS[@]}"; do
    if [[ ! -d "$inherited_dir" ]]; then
      echo "[ERROR] La 017 hereda de 004, 005, 006, 009, 010, 011, 012, 015 y 016 y falta $inherited_dir" >&2
      exit 1
    fi
  done
  STAGE_DIR="$(mktemp -d)"
  trap 'rm -rf "$STAGE_DIR"' EXIT
  echo "[SDD Contract Compiler] Fusionando catálogos 004..016 + 017 (A2) y preparando ensayo (feature 017)..."
  SDD_INHERITED="$(IFS=:; echo "${INHERITED_DIRS[*]}")" SDD_C17="$CONTRACTS_DIR" SDD_STAGE="$STAGE_DIR" node --input-type=module - <<'JS'
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';

const { SDD_INHERITED: inherited, SDD_C17: c17, SDD_STAGE: stage } = process.env;
const die = (message) => {
  console.error(`[ERROR] ${message}`);
  process.exit(1);
};
const readJson = (path) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    return die(`no se pudo leer ${path}: ${e.message}`);
  }
};
const SEMVER = /^\d+\.\d+\.\d+$/;
const STATUS = new Set(['DRAFT', 'REVIEW', 'APPROVED', 'LOCKED']);
const metaOk = (meta) => meta && SEMVER.test(meta.version ?? '') && STATUS.has(meta.status) && Array.isArray(meta.traceability) && meta.traceability.length > 0;

// Catálogos heredados: unión 004..016 sin pisar ningún código (duplicados prohibidos); el de la 017 (A2) es incremental.
const union = {};
for (const dir of inherited.split(':')) {
  const entries = readJson(join(dir, 'errors/error-catalog.json')).errors ?? die(`el catálogo de ${dir} no declara "errors"`);
  for (const code of Object.keys(entries)) {
    if (code in union) die(`código de error duplicado en los catálogos heredados (${dir}): ${code}`);
    union[code] = entries[code];
  }
}
const cat17 = readJson(join(c17, 'errors/error-catalog.json'));
const e17 = cat17.errors ?? die('el catálogo de la 017 no declara "errors"');
if (Object.keys(e17).length === 0) die('el catálogo de la 017 no declara códigos');
for (const code of Object.keys(e17)) {
  if (code in union) die(`código de error de la 017 duplicado con uno de 004..016: ${code}`);
  if (!/^ERR-[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+$/.test(code)) die(`código de error de la 017 con forma inválida: ${code}`);
}
if (!metaOk(cat17['x-sdd-metadata'])) die('el catálogo de la 017 tiene x-sdd-metadata inválido (se exige version semver, status y traceability no vacía)');
for (const code of cat17['x-sdd-metadata'].inherited ?? []) {
  if (!(code in union)) die(`el catálogo de la 017 hereda ${code}, que no existe en los catálogos de 004..016`);
}
mkdirSync(join(stage, 'errors'), { recursive: true });
writeFileSync(join(stage, 'errors/error-catalog.json'), JSON.stringify({ ...cat17, errors: { ...union, ...e17 } }, null, 2));

// Esquemas: los de la 004 (resuelven $ref a common) más scene-limits (A2), con x-sdd-metadata validado y additionalProperties false en todo objeto.
mkdirSync(join(stage, 'schemas'), { recursive: true });
cpSync(join(inherited.split(':')[0], 'schemas'), join(stage, 'schemas'), { recursive: true });
const DOC_ONLY = new Set(['x-sdd-constants', 'x-sdd-normalization', 'x-sdd-field-matrix', 'x-sdd-text-policy', 'x-sdd-params-by-type']);
const strip = (node) => {
  if (Array.isArray(node)) node.forEach(strip);
  else if (node !== null && typeof node === 'object') {
    for (const key of Object.keys(node)) {
      if (DOC_ONLY.has(key)) delete node[key];
      else strip(node[key]);
    }
  }
};
// T2319: los contratos propios de 017 (A2, C y D) se validan y compilan solo por este script; los de C y D resuelven $ref hacia 004.
const OWN_SCHEMAS = ['scene-limits.schema.json', 'symptom-time.schema.json', 'backup-envelope-v34.schema.json'];
const stagedIds = new Set();
const checkRefs = (node, file) => {
  if (Array.isArray(node)) node.forEach((n) => checkRefs(n, file));
  else if (node !== null && typeof node === 'object') {
    if (typeof node.$ref === 'string' && node.$ref.startsWith('https://argos.local/contracts/schemas/')) {
      const [target, pointer = ''] = node.$ref.slice('https://argos.local/contracts/schemas/'.length).split('#');
      let tdoc;
      if (OWN_SCHEMAS.includes(target)) tdoc = readJson(join(c17, 'schemas', target));
      else tdoc = readJson(join(inherited.split(':')[0], 'schemas', target));
      let cur = tdoc;
      for (const seg of pointer.split('/').filter(Boolean)) {
        cur = cur?.[seg.replace(/~1/g, '/').replace(/~0/g, '~')];
      }
      if (cur === undefined) die(`${file}: $ref no resoluble ${node.$ref}`);
    }
    for (const v of Object.values(node)) checkRefs(v, file);
  }
};
for (const file of OWN_SCHEMAS) {
  const doc = readJson(join(c17, 'schemas', file));
  if (!metaOk(doc['x-sdd-metadata'])) die(`${file}: x-sdd-metadata inválido (se exige version semver, status y traceability no vacía)`);
  const open = [];
  const walk = (node, path) => {
    if (Array.isArray(node)) node.forEach((n, i) => walk(n, `${path}/${i}`));
    else if (node !== null && typeof node === 'object') {
      if (node.type === 'object' && node.properties && node.additionalProperties !== false) open.push(path || '/');
      // if/then/else son condiciones parciales sobre el objeto cerrado que las contiene (no definen forma propia).
      for (const [k, v] of Object.entries(node)) if (!['if', 'then', 'else'].includes(k)) walk(v, `${path}/${k}`);
    }
  };
  walk(doc, '');
  if (open.length > 0) die(`${file}: objetos con propiedades sin additionalProperties:false en ${open.join(', ')}`);
  if (stagedIds.has(doc.$id)) die(`${file}: $id duplicado ${doc.$id}`);
  stagedIds.add(doc.$id);
  checkRefs(doc, file);
  delete doc.$ref;
  strip(doc);
  writeFileSync(join(stage, 'schemas', file), JSON.stringify(doc, null, 2));
}

// Máquinas: la 017 no define ninguna (directorio vacío para el generador).
mkdirSync(join(stage, 'state-machines'), { recursive: true });

// OpenAPI: YAML bien formado, x-sdd-metadata, y todo error 4xx/5xx referencia Problem/ProblemDetails o cita un código ERR-* del catálogo fusionado.
mkdirSync(join(stage, 'openapi'), { recursive: true });
const rawYaml = readFileSync(join(c17, 'openapi/scene-limits.openapi.yaml'), 'utf8');
const rawHp = readFileSync(join(c17, 'openapi/households-pets.openapi.yaml'), 'utf8');
let api;
let apiHp;
try {
  api = parseYaml(rawYaml);
} catch (e) {
  die(`scene-limits.openapi.yaml mal formado: ${e.message}`);
}
try {
  apiHp = parseYaml(rawHp);
} catch (e) {
  die(`households-pets.openapi.yaml mal formado: ${e.message}`);
}
for (const [name, raw] of [['scene-limits.openapi.yaml', rawYaml], ['households-pets.openapi.yaml', rawHp]]) {
  if (!/x-sdd-metadata:/.test(raw) || !/traceability: \[/.test(raw)) die(`${name}: sin x-sdd-metadata ni traceability`);
}
if (!metaOk(api.info?.['x-sdd-metadata'])) die('scene-limits.openapi.yaml: x-sdd-metadata inválido');
if (!metaOk(apiHp.info?.['x-sdd-metadata'])) die('households-pets.openapi.yaml: x-sdd-metadata inválido');
const allCodes = new Set([...Object.keys(union), ...Object.keys(e17)]);
let errorResponses = 0;
const openObjects = [];
const walkOpen = (node, path) => {
  if (Array.isArray(node)) node.forEach((n, i) => walkOpen(n, `${path}/${i}`));
  else if (node !== null && typeof node === 'object') {
    if (node.type === 'object' && node.properties && node.additionalProperties !== false) openObjects.push(path);
    for (const [k, v] of Object.entries(node)) walkOpen(v, `${path}/${k}`);
  }
};
walkOpen(apiHp.components?.schemas ?? {}, 'households-pets/components/schemas');
if (openObjects.length > 0) die(`households-pets.openapi.yaml: objetos sin additionalProperties:false en ${openObjects.join(', ')}`);
checkRefs(apiHp, 'households-pets.openapi.yaml');
for (const [route, item] of [...Object.entries(api.paths ?? {}), ...Object.entries(apiHp.paths ?? {})]) {
  for (const [method, op] of Object.entries(item)) {
    if (typeof op !== 'object' || op === null || !op.responses) continue;
    for (const [status, resp] of Object.entries(op.responses)) {
      if (!/^[45]\d\d$/.test(status)) continue;
      errorResponses += 1;
      const ref = resp.$ref ?? '';
      if (/#\/components\/responses\/(?:Problem|ProblemDetails)$/.test(ref)) continue;
      const cited = String(resp.description ?? '').match(/ERR-[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+/g) ?? [];
      if (cited.length === 0) die(`${method.toUpperCase()} ${route} ${status}: el error no referencia Problem/ProblemDetails ni cita un código ERR-* del catálogo`);
      for (const code of cited) if (!allCodes.has(code)) die(`${method.toUpperCase()} ${route} ${status}: cita ${code}, ausente del catálogo fusionado 004..017`);
    }
  }
}
// Un único OpenAPI compilado (codegen lee uno solo): scene-limits (A2) + households-pets (C) fusionados sin pisar rutas, operaciones ni componentes.
const merged = structuredClone(api);
const opIds = new Set();
for (const item of Object.values(merged.paths ?? {})) for (const op of Object.values(item)) if (op?.operationId) opIds.add(op.operationId);
for (const [route, item] of Object.entries(apiHp.paths ?? {})) {
  if (route in merged.paths) die(`households-pets.openapi.yaml: ruta duplicada con scene-limits: ${route}`);
  for (const op of Object.values(item)) {
    if (op?.operationId) {
      if (opIds.has(op.operationId)) die(`households-pets.openapi.yaml: operationId duplicado: ${op.operationId}`);
      opIds.add(op.operationId);
    }
  }
  merged.paths[route] = item;
}
merged.components ??= {};
for (const [section, entries] of Object.entries(apiHp.components ?? {})) {
  merged.components[section] ??= {};
  for (const [name, value] of Object.entries(entries)) {
    const sameShape = (a, b) => JSON.stringify({ ...a, description: undefined }) === JSON.stringify({ ...b, description: undefined });
    if (name in merged.components[section]) {
      // Solo se admite compartir esquemas de seguridad y parámetros idénticos (salvo la descripción); el resto no puede colisionar.
      if (!['securitySchemes', 'parameters'].includes(section) || !sameShape(merged.components[section][name], value)) {
        die(`households-pets.openapi.yaml: componente ${section}.${name} en conflicto con scene-limits`);
      }
      continue;
    }
    merged.components[section][name] = value;
  }
}
// $ref entre archivos hacia el OpenAPI de 004 (HouseholdView): se resuelve aquí (verificando que existe) y se incorpora el cierre transitivo de sus componentes locales.
const XREF = /^(?:\.\.\/)+004-catalogos-registros-archivos\/contracts\/openapi\/pet-tracker-api\.openapi\.yaml#\/components\/schemas\/([A-Za-z0-9_]+)$/;
const api004 = parseYaml(readFileSync(join(inherited.split(':')[0], 'openapi/pet-tracker-api.openapi.yaml'), 'utf8'));
const pulled = new Set();
const pull = (name) => {
  if (pulled.has(name)) return;
  const def = api004.components?.schemas?.[name];
  if (def === undefined) die(`households-pets.openapi.yaml: $ref hacia 004 no resoluble: components/schemas/${name}`);
  pulled.add(name);
  merged.components.schemas ??= {};
  if (name in merged.components.schemas && JSON.stringify(merged.components.schemas[name]) !== JSON.stringify(def)) die(`households-pets.openapi.yaml: componente schemas.${name} (004) en conflicto`);
  merged.components.schemas[name] = structuredClone(def);
  const visit = (node) => {
    if (Array.isArray(node)) node.forEach(visit);
    else if (node !== null && typeof node === 'object') {
      if (typeof node.$ref === 'string') {
        const local = node.$ref.match(/^#\/components\/schemas\/([A-Za-z0-9_]+)$/);
        if (local) pull(local[1]);
      }
      Object.values(node).forEach(visit);
    }
  };
  visit(def);
};
const rewriteXref = (node) => {
  if (Array.isArray(node)) node.forEach(rewriteXref);
  else if (node !== null && typeof node === 'object') {
    if (typeof node.$ref === 'string') {
      const m = node.$ref.match(XREF);
      if (m) {
        pull(m[1]);
        node.$ref = `#/components/schemas/${m[1]}`;
      }
    }
    Object.values(node).forEach(rewriteXref);
  }
};
rewriteXref(merged.paths);
const mergedText = stringifyYaml(JSON.parse(JSON.stringify(merged).replaceAll('https://argos.local/contracts/schemas/', '../schemas/')));
writeFileSync(join(stage, 'openapi/scene-limits.openapi.yaml'), mergedText);
console.log(`[SDD Contract Compiler] Catálogos fusionados 004..016: ${Object.keys(union).length} + ${Object.keys(e17).length} (017 A2) = ${Object.keys(union).length + Object.keys(e17).length} códigos; ${errorResponses} respuestas de error del OpenAPI A2 validadas`);
JS
  echo "[SDD Contract Compiler] Regenerando $OUT_DIR/v41 (feature 017, bloque A2)..."
  node scripts/codegen.mjs --contracts "$STAGE_DIR" --out "${OUT_DIR%/}/v41"
  if [[ -n "$(git diff --stat -- src/generated/api 2>/dev/null)" ]]; then
    echo "[ERROR] La compilación de la 017 modificó src/generated/api (INV-ARCH-003)" >&2
    exit 1
  fi
  echo "[SDD Contract Compiler] git diff --stat -- src/generated/api vacío: OK"
  exit 0
fi

if [[ "$FEATURE" == "020" ]]; then
  OUT_DIR="${OUT_DIR:-src/generated}"
  case "${OUT_DIR%/}" in
    src/generated/api|src/generated/errors|src/generated/machines|src/generated/schemas|src/generated/ops|src/generated/v31|src/generated/v33|src/generated/v34|src/generated/v35|src/generated/v36|src/generated/v37|src/generated/v38|src/generated/v39|src/generated/v40|src/generated/v41|src/generated/catalogs|"$PWD/src/generated/api"|"$PWD/src/generated/errors"|"$PWD/src/generated/machines"|"$PWD/src/generated/schemas"|"$PWD/src/generated/ops"|"$PWD/src/generated/v31"|"$PWD/src/generated/v33"|"$PWD/src/generated/v34"|"$PWD/src/generated/v35"|"$PWD/src/generated/v36"|"$PWD/src/generated/v37"|"$PWD/src/generated/v38"|"$PWD/src/generated/v39"|"$PWD/src/generated/v40"|"$PWD/src/generated/v41"|"$PWD/src/generated/catalogs")
      echo "[ERROR] La 020 no puede escribir sobre artefactos de la 002..017 ($OUT_DIR); destino admitido: src/generated/ (raíz) o un directorio ajeno" >&2
      exit 2
      ;;
  esac
  INHERITED_DIRS=(
    "specs/004-catalogos-registros-archivos/contracts"
    "specs/005-album-archivos-clinicos/contracts"
    "specs/006-escena-hogar-pixel-art/contracts"
    "specs/009-aprobacion-admin-correo/contracts"
    "specs/010-tipi-identidad-legal-borde/contracts"
    "specs/011-pulido-portal-hogares-admin/contracts"
    "specs/012-multiduenio-microchip-cuidador/contracts"
    "specs/015-invitaciones-cuidador-qr-admin/contracts"
    "specs/016-centro-notificaciones-tipi/contracts"
    "specs/017-pulido-post-pruebas-reales/contracts"
  )
  for inherited_dir in "${INHERITED_DIRS[@]}"; do
    if [[ ! -d "$inherited_dir" ]]; then
      echo "[ERROR] La 020 hereda de 004, 005, 006, 009, 010, 011, 012, 015, 016 y 017 y falta $inherited_dir" >&2
      exit 1
    fi
  done
  STAGE_DIR="$(mktemp -d)"
  trap 'rm -rf "$STAGE_DIR"' EXIT
  echo "[SDD Contract Compiler] Fusionando catálogos 004..017 + 020 y preparando ensayo (feature 020)..."
  SDD_INHERITED="$(IFS=:; echo "${INHERITED_DIRS[*]}")" SDD_C20="$CONTRACTS_DIR" SDD_STAGE="$STAGE_DIR" node --input-type=module - <<'JS'
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';

// T2709 (NFR-020-004): compila los contratos de 020 que NO dependen de Q20-01 (T2801: symptom-time-zone y el sobre 3.5.0 ya se compilan aquí) a v42.
const { SDD_INHERITED: inherited, SDD_C20: c20, SDD_STAGE: stage } = process.env;
const dirs = inherited.split(':');
const c4 = dirs[0];
const c12 = dirs.find((d) => d.includes('012-'));
const c17 = dirs.find((d) => d.includes('017-'));
const die = (message) => {
  console.error(`[ERROR] ${message}`);
  process.exit(1);
};
const readJson = (path) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    return die(`no se pudo leer ${path}: ${e.message}`);
  }
};
const SEMVER = /^\d+\.\d+\.\d+$/;
const STATUS = new Set(['DRAFT', 'REVIEW', 'APPROVED', 'LOCKED']);
const metaOk = (meta) => meta && SEMVER.test(meta.version ?? '') && STATUS.has(meta.status) && Array.isArray(meta.traceability) && meta.traceability.length > 0;
const SCHEMA_BASE = 'https://argos.local/contracts/schemas/';

// Catálogos heredados: unión 004..017 (mapas código->entrada) sin pisar ningún código; el de la 020 es una LISTA incremental (errors[].code) y se normaliza al mapa del generador.
const union = {};
for (const dir of dirs) {
  const entries = readJson(join(dir, 'errors/error-catalog.json')).errors ?? die(`el catálogo de ${dir} no declara "errors"`);
  for (const code of Object.keys(entries)) {
    if (code in union) die(`código de error duplicado en los catálogos heredados (${dir}): ${code}`);
    union[code] = entries[code];
  }
}
const cat20 = readJson(join(c20, 'errors/error-catalog.json'));
if (!Array.isArray(cat20.errors) || cat20.errors.length === 0) die('el catálogo de la 020 debe declarar "errors" como lista no vacía');
if (!metaOk(cat20['x-sdd-metadata'])) die('el catálogo de la 020 tiene x-sdd-metadata inválido (se exige version semver, status y traceability no vacía)');
const e20 = {};
for (const entry of cat20.errors) {
  const { code } = entry;
  if (typeof code !== 'string' || !/^ERR-[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+$/.test(code)) die(`código de error de la 020 con forma inválida: ${String(code)}`);
  if (code in union || code in e20) die(`código de error de la 020 duplicado: ${code}`);
  if (!Number.isInteger(entry.http_status) || typeof entry.title !== 'string' || typeof entry.detailTemplate !== 'string') die(`${code}: se exige http_status entero, title y detailTemplate`);
  if (!Array.isArray(entry.traceability) || entry.traceability.length === 0) die(`${code}: traceability vacía`);
  e20[code] = {
    type: `urn:argos:error:${code}`,
    status: entry.http_status,
    title: entry.title,
    invariantRef: entry.traceability.find((id) => id.startsWith('INV-')) ?? entry.traceability[0],
    detailTemplate: entry.detailTemplate,
    requirementRef: entry.traceability.join(', '),
  };
}
for (const code of cat20['x-sdd-metadata'].inherited ?? []) if (!(code in union)) die(`el catálogo de la 020 hereda ${code}, que no existe en 004..017`);
const allCodes = new Set([...Object.keys(union), ...Object.keys(e20)]);
mkdirSync(join(stage, 'errors'), { recursive: true });
writeFileSync(join(stage, 'errors/error-catalog.json'), JSON.stringify({ ...cat20, errors: { ...union, ...e20 } }, null, 2));

// Esquemas: los de la 004 (resuelven $ref a common/identity) + los de 012 que 020 cita + los propios de 020, con x-sdd-metadata validado y objetos cerrados.
mkdirSync(join(stage, 'schemas'), { recursive: true });
cpSync(join(c4, 'schemas'), join(stage, 'schemas'), { recursive: true });
const KEEP = new Set(['x-sdd-metadata', 'x-sdd-status', 'x-sdd-error']);
const strip = (node) => {
  if (Array.isArray(node)) node.forEach(strip);
  else if (node !== null && typeof node === 'object') {
    for (const key of Object.keys(node)) {
      if (key.startsWith('x-sdd-') && !KEEP.has(key)) delete node[key];
      else strip(node[key]);
    }
  }
};
const OWN_SCHEMAS = ['scene-eligibility.schema.json', 'emergency-photo.schema.json', 'invite-by-email.schema.json', 'symptom-time-zone.schema.json', 'backup-envelope-v35.schema.json'];
const stagedIds = new Set();
const refTargets = (node, out) => {
  if (Array.isArray(node)) node.forEach((n) => refTargets(n, out));
  else if (node !== null && typeof node === 'object') {
    if (typeof node.$ref === 'string' && node.$ref.startsWith(SCHEMA_BASE)) out.add(node.$ref.slice(SCHEMA_BASE.length));
    for (const v of Object.values(node)) refTargets(v, out);
  }
};
const schemaDocOf = (target) => {
  const name = target.split('#')[0];
  if (OWN_SCHEMAS.includes(name)) return readJson(join(c20, 'schemas', name));
  if (existsSync(join(c4, 'schemas', name))) return readJson(join(c4, 'schemas', name));
  if (existsSync(join(c12, 'schemas', name))) return readJson(join(c12, 'schemas', name));
  if (existsSync(join(c17, 'schemas', name))) return readJson(join(c17, 'schemas', name));
  return die(`$ref hacia un esquema desconocido: ${name}`);
};
const checkRefs = (node, file) => {
  const targets = new Set();
  refTargets(node, targets);
  for (const target of targets) {
    const [, pointer = ''] = target.split('#');
    let cur = schemaDocOf(target);
    for (const seg of pointer.split('/').filter(Boolean)) cur = cur?.[seg.replace(/~1/g, '/').replace(/~0/g, '~')];
    if (cur === undefined) die(`${file}: $ref no resoluble ${SCHEMA_BASE}${target}`);
  }
};
// json-schema-to-typescript no declara el tipo de un $ref que apunta DENTRO de un $defs (`#/$defs/A/properties/p`): el ensayo lo reemplaza por el destino equivalente
// cuando esa propiedad es solo un alias local (`{ $ref: '#/$defs/Y' }` -> `<archivo>#/$defs/Y`); semántica idéntica, contratos de origen intactos.
const flattenDeepRefs = (node) => {
  if (Array.isArray(node)) node.forEach(flattenDeepRefs);
  else if (node !== null && typeof node === 'object') {
    if (typeof node.$ref === 'string' && node.$ref.startsWith(SCHEMA_BASE) && /#\/\$defs\/[^/]+\/properties\/[^/]+$/.test(node.$ref)) {
      const [target, pointer] = node.$ref.slice(SCHEMA_BASE.length).split('#');
      let cur = schemaDocOf(target);
      for (const seg of pointer.split('/').filter(Boolean)) cur = cur?.[seg];
      if (typeof cur?.$ref === 'string' && cur.$ref.startsWith('#/$defs/') && cur.$ref.split('/').length === 3) node.$ref = `${SCHEMA_BASE}${target}${cur.$ref}`;
    }
    for (const v of Object.values(node)) flattenDeepRefs(v);
  }
};
const stageSchema = (name, doc) => {
  delete doc.$ref;
  if (OWN_SCHEMAS.includes(name)) flattenDeepRefs(doc);
  strip(doc);
  writeFileSync(join(stage, 'schemas', name), JSON.stringify(doc, null, 2));
};
const pending = [];
for (const file of OWN_SCHEMAS) {
  const doc = readJson(join(c20, 'schemas', file));
  if (!metaOk(doc['x-sdd-metadata'])) die(`${file}: x-sdd-metadata inválido (se exige version semver, status y traceability no vacía)`);
  const open = [];
  const walk = (node, path) => {
    if (Array.isArray(node)) node.forEach((n, i) => walk(n, `${path}/${i}`));
    else if (node !== null && typeof node === 'object') {
      if (node.type === 'object' && node.properties && node.additionalProperties !== false) open.push(path || '/');
      for (const [k, v] of Object.entries(node)) if (!['if', 'then', 'else'].includes(k)) walk(v, `${path}/${k}`);
    }
  };
  walk(doc, '');
  if (open.length > 0) die(`${file}: objetos con propiedades sin additionalProperties:false en ${open.join(', ')}`);
  if (stagedIds.has(doc.$id)) die(`${file}: $id duplicado ${doc.$id}`);
  stagedIds.add(doc.$id);
  checkRefs(doc, file);
  const targets = new Set();
  refTargets(doc, targets);
  for (const t of targets) pending.push(t.split('#')[0]);
  stageSchema(file, doc);
}
// Máquinas: la 020 no define ninguna.
mkdirSync(join(stage, 'state-machines'), { recursive: true });

// OpenAPI: YAML bien formado, x-sdd-metadata y todo 4xx/5xx referencia una respuesta común o cita un código ERR-* del catálogo fusionado (o es el ProblemDetails/404 uniforme documentado).
mkdirSync(join(stage, 'openapi'), { recursive: true });
const FILES = ['emergency-photo.openapi.yaml', 'about-photo-delete.openapi.yaml', 'country-hint.openapi.yaml', 'invite-by-email.openapi.yaml'];
let errorResponses = 0;
const merged = { openapi: '3.1.0', jsonSchemaDialect: 'https://json-schema.org/draft/2020-12/schema', info: null, servers: [{ url: '/api' }], paths: {}, components: {} };
const opIds = new Set();
const sameShape = (a, b) => JSON.stringify({ ...a, description: undefined }) === JSON.stringify({ ...b, description: undefined });
for (const file of FILES) {
  const raw = readFileSync(join(c20, 'openapi', file), 'utf8');
  if (!/x-sdd-metadata:/.test(raw) || !/traceability: \[/.test(raw)) die(`${file}: sin x-sdd-metadata ni traceability`);
  let api;
  try {
    api = parseYaml(raw);
  } catch (e) {
    die(`${file} mal formado: ${e.message}`);
  }
  if (!metaOk(api.info?.['x-sdd-metadata'])) die(`${file}: x-sdd-metadata inválido`);
  if (merged.info === null) merged.info = { title: 'Argos API - contratos de la feature 020', version: api.info['x-sdd-metadata'].version, 'x-sdd-metadata': { version: '0.1.0', status: 'DRAFT', traceability: ['NFR-020-004'] } };
  checkRefs(api, file);
  const apiTargets = new Set();
  refTargets(api, apiTargets);
  for (const t of apiTargets) pending.push(t.split('#')[0]);
  for (const [route, item] of Object.entries(api.paths ?? {})) {
    if (route in merged.paths) die(`${file}: ruta duplicada entre contratos de la 020: ${route}`);
    for (const [method, op] of Object.entries(item)) {
      if (typeof op !== 'object' || op === null || Array.isArray(op) || !op.responses) continue;
      if (op.operationId) {
        if (opIds.has(op.operationId)) die(`${file}: operationId duplicado: ${op.operationId}`);
        opIds.add(op.operationId);
      }
      for (const [status, resp] of Object.entries(op.responses)) {
        if (!/^[45]\d\d$/.test(status)) continue;
        errorResponses += 1;
        const ref = resp.$ref ?? '';
        if (/#\/components\/responses\/(?:Problem|ProblemDetails|Uniform\d{3})$/.test(ref)) continue;
        const description = String(resp.description ?? '');
        const cited = description.match(/ERR-[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+/g) ?? [];
        if (cited.length === 0 && !/ProblemDetails|uniforme/i.test(description)) die(`${method.toUpperCase()} ${route} ${status}: el error no referencia una respuesta común ni cita un código ERR-* ni es ProblemDetails/uniforme`);
        for (const code of cited) if (!allCodes.has(code)) die(`${method.toUpperCase()} ${route} ${status}: cita ${code}, ausente del catálogo fusionado 004..017 + 020`);
      }
    }
    merged.paths[route] = item;
  }
  for (const [section, entries] of Object.entries(api.components ?? {})) {
    merged.components[section] ??= {};
    for (const [name, value] of Object.entries(entries)) {
      if (name in merged.components[section]) {
        if (!['securitySchemes', 'parameters', 'responses'].includes(section) || !sameShape(merged.components[section][name], value)) die(`${file}: componente ${section}.${name} en conflicto`);
        continue;
      }
      merged.components[section][name] = value;
    }
  }
  if (api.components?.securitySchemes === undefined && api.security !== undefined) merged.security = api.security;
}
// Esquemas de 012 (y su cierre transitivo hacia 012) citados por los esquemas y los OpenAPI de 020: se copian solo para resolver los $ref.
const done = new Set(OWN_SCHEMAS);
while (pending.length > 0) {
  const name = pending.pop();
  if (done.has(name) || existsSync(join(c4, 'schemas', name))) continue;
  done.add(name);
  const doc = readJson(join(existsSync(join(c12, 'schemas', name)) ? c12 : c17, 'schemas', name));
  const targets = new Set();
  refTargets(doc, targets);
  for (const t of targets) pending.push(t.split('#')[0]);
  stageSchema(name, doc);
}

// El generador exige components.parameters.CsrfHeader (cliente con CSRF_HEADER_NAME/VALUE); los OpenAPI de 020 declaran X-Argos-Request en línea, así que el ensayo añade el parámetro común idéntico al del resto de features.
merged.components.parameters ??= {};
merged.components.parameters.CsrfHeader ??= { name: 'X-Argos-Request', in: 'header', required: true, description: 'Marca anti-CSRF común a todas las features.', schema: { type: 'string', const: '1' } };
const mergedText = stringifyYaml(JSON.parse(JSON.stringify(merged).replaceAll(SCHEMA_BASE, '../schemas/')));
writeFileSync(join(stage, 'openapi/feature-020.openapi.yaml'), mergedText);
console.log(`[SDD Contract Compiler] Catálogos fusionados 004..017: ${Object.keys(union).length} + ${Object.keys(e20).length} (020) = ${Object.keys(union).length + Object.keys(e20).length} códigos; ${errorResponses} respuestas de error de los OpenAPI 020 validadas`);
JS
  echo "[SDD Contract Compiler] Regenerando $OUT_DIR/v42 (feature 020, sin Q20-01)..."
  node scripts/codegen.mjs --contracts "$STAGE_DIR" --out "${OUT_DIR%/}/v42"
  if [[ -n "$(git diff --stat -- src/generated/api 2>/dev/null)" ]]; then
    echo "[ERROR] La compilación de la 020 modificó src/generated/api (INV-ARCH-003)" >&2
    exit 1
  fi
  echo "[SDD Contract Compiler] git diff --stat -- src/generated/api vacío: OK"
  exit 0
fi

if [[ "$FEATURE" == "021" ]]; then
  OUT_DIR="${OUT_DIR:-src/generated}"
  case "${OUT_DIR%/}" in
    src/generated/api|src/generated/errors|src/generated/machines|src/generated/schemas|src/generated/ops|src/generated/v31|src/generated/v33|src/generated/v34|src/generated/v35|src/generated/v36|src/generated/v37|src/generated/v38|src/generated/v39|src/generated/v40|src/generated/v41|src/generated/v42|src/generated/catalogs|"$PWD/src/generated/api"|"$PWD/src/generated/errors"|"$PWD/src/generated/machines"|"$PWD/src/generated/schemas"|"$PWD/src/generated/ops"|"$PWD/src/generated/v31"|"$PWD/src/generated/v33"|"$PWD/src/generated/v34"|"$PWD/src/generated/v35"|"$PWD/src/generated/v36"|"$PWD/src/generated/v37"|"$PWD/src/generated/v38"|"$PWD/src/generated/v39"|"$PWD/src/generated/v40"|"$PWD/src/generated/v41"|"$PWD/src/generated/v42"|"$PWD/src/generated/catalogs")
      echo "[ERROR] La 021 no puede escribir sobre artefactos de la 002..020 ($OUT_DIR); destino admitido: src/generated/ (raíz) o un directorio ajeno" >&2
      exit 2
      ;;
  esac
  INHERITED_DIRS=(
    "specs/004-catalogos-registros-archivos/contracts"
    "specs/005-album-archivos-clinicos/contracts"
    "specs/006-escena-hogar-pixel-art/contracts"
    "specs/009-aprobacion-admin-correo/contracts"
    "specs/010-tipi-identidad-legal-borde/contracts"
    "specs/011-pulido-portal-hogares-admin/contracts"
    "specs/012-multiduenio-microchip-cuidador/contracts"
    "specs/015-invitaciones-cuidador-qr-admin/contracts"
    "specs/016-centro-notificaciones-tipi/contracts"
    "specs/017-pulido-post-pruebas-reales/contracts"
    "specs/020-pulido-ux-qr-localizacion/contracts"
  )
  for inherited_dir in "${INHERITED_DIRS[@]}"; do
    if [[ ! -d "$inherited_dir" ]]; then
      echo "[ERROR] La 021 hereda de 004, 005, 006, 009, 010, 011, 012, 015, 016, 017 y 020 y falta $inherited_dir" >&2
      exit 1
    fi
  done
  STAGE_DIR="$(mktemp -d)"
  trap 'rm -rf "$STAGE_DIR"' EXIT
  echo "[SDD Contract Compiler] Fusionando catálogos 004..020 + 021 y preparando ensayo (feature 021)..."
  SDD_INHERITED="$(IFS=:; echo "${INHERITED_DIRS[*]}")" SDD_C21="$CONTRACTS_DIR" SDD_STAGE="$STAGE_DIR" node --input-type=module - <<'JS'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';

// T3111 (NFR-021-005 enmendado, H-M021q-02 opción 1): compila los contratos incrementales de la 021 (terms-acceptance, avatar-focus, admin-profile, admin-credentials) a v43; los catálogos de 020 y de 021 son LISTAS (errors[].code) y se normalizan al mapa del generador.
const { SDD_INHERITED: inherited, SDD_C21: c21, SDD_STAGE: stage } = process.env;
const dirs = inherited.split(':');
const c4 = dirs[0];
const die = (message) => {
  console.error(`[ERROR] ${message}`);
  process.exit(1);
};
const readJson = (path) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    return die(`no se pudo leer ${path}: ${e.message}`);
  }
};
const SEMVER = /^\d+\.\d+\.\d+$/;
const STATUS = new Set(['DRAFT', 'REVIEW', 'APPROVED', 'LOCKED']);
const metaOk = (meta) => meta && SEMVER.test(meta.version ?? '') && STATUS.has(meta.status) && Array.isArray(meta.traceability) && meta.traceability.length > 0;
const SCHEMA_BASE = 'https://argos.local/contracts/schemas/';

// Catálogos heredados: unión 004..020 (mapas código->entrada; el de la 020 es una LISTA y se normaliza igual que los de la 021) sin pisar ningún código.
const normalizeEntry = (entry) => ({
  type: `urn:argos:error:${entry.code}`,
  status: entry.http_status,
  title: entry.title,
  invariantRef: entry.traceability.find((id) => id.startsWith('INV-')) ?? entry.traceability[0],
  detailTemplate: entry.detailTemplate,
  requirementRef: entry.traceability.join(', '),
});
const CODE_SHAPE = /^ERR-[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+$/;
const union = {};
for (const dir of dirs) {
  const raw = readJson(join(dir, 'errors/error-catalog.json')).errors ?? die(`el catálogo de ${dir} no declara "errors"`);
  const entries = Array.isArray(raw) ? Object.fromEntries(raw.map((entry) => [entry.code, normalizeEntry(entry)])) : raw;
  for (const code of Object.keys(entries)) {
    if (code in union) die(`código de error duplicado en los catálogos heredados (${dir}): ${code}`);
    union[code] = entries[code];
  }
}
// Catálogos propios de la 021: todo errors/*.json del directorio (listas incrementales, cada uno con x-sdd-metadata válido).
const e21 = {};
const inheritedClaims = [];
for (const file of readdirSync(join(c21, 'errors')).filter((f) => f.endsWith('.json')).sort()) {
  const cat = readJson(join(c21, 'errors', file));
  if (!Array.isArray(cat.errors) || cat.errors.length === 0) die(`${file}: el catálogo de la 021 debe declarar "errors" como lista no vacía`);
  if (!metaOk(cat['x-sdd-metadata'])) die(`${file}: x-sdd-metadata inválido (se exige version semver, status y traceability no vacía)`);
  for (const entry of cat.errors) {
    const { code } = entry;
    if (typeof code !== 'string' || !CODE_SHAPE.test(code)) die(`${file}: código de error con forma inválida: ${String(code)}`);
    if (code in union || code in e21) die(`${file}: código de error de la 021 duplicado: ${code}`);
    if (!Number.isInteger(entry.http_status) || typeof entry.title !== 'string' || typeof entry.detailTemplate !== 'string') die(`${code}: se exige http_status entero, title y detailTemplate`);
    if (!Array.isArray(entry.traceability) || entry.traceability.length === 0) die(`${code}: traceability vacía`);
    e21[code] = normalizeEntry(entry);
  }
  inheritedClaims.push(...(cat['x-sdd-metadata'].inherited ?? []));
}
if (Object.keys(e21).length === 0) die('la 021 no declara ningún catálogo de errores');
for (const code of inheritedClaims) if (!(code in union)) die(`un catálogo de la 021 hereda ${code}, que no existe en 004..020`);
const allCodes = new Set([...Object.keys(union), ...Object.keys(e21)]);
mkdirSync(join(stage, 'errors'), { recursive: true });
writeFileSync(join(stage, 'errors/error-catalog.json'), JSON.stringify({ title: 'ArgosDeterministicErrorCatalogMerged021', 'x-sdd-metadata': { version: '0.1.0', status: 'DRAFT', traceability: ['NFR-021-005'] }, errors: { ...union, ...e21 } }, null, 2));

// Esquemas: los de la 004 (resuelven $ref a common/identity) + los de 012 que 021 cita + los propios de 021, con x-sdd-metadata validado y objetos cerrados.
mkdirSync(join(stage, 'schemas'), { recursive: true });
cpSync(join(c4, 'schemas'), join(stage, 'schemas'), { recursive: true });
const KEEP = new Set(['x-sdd-metadata', 'x-sdd-status', 'x-sdd-error']);
const strip = (node) => {
  if (Array.isArray(node)) node.forEach(strip);
  else if (node !== null && typeof node === 'object') {
    for (const key of Object.keys(node)) {
      if (key.startsWith('x-sdd-') && !KEEP.has(key)) delete node[key];
      else strip(node[key]);
    }
  }
};
const OWN_SCHEMAS = ['terms-acceptance.schema.json', 'avatar-focus.schema.json', 'admin-profile.schema.json', 'admin-credentials.schema.json', 'admin-notifications.schema.json'];
const stagedIds = new Set();
const refTargets = (node, out) => {
  if (Array.isArray(node)) node.forEach((n) => refTargets(n, out));
  else if (node !== null && typeof node === 'object') {
    if (typeof node.$ref === 'string' && node.$ref.startsWith(SCHEMA_BASE)) out.add(node.$ref.slice(SCHEMA_BASE.length));
    for (const v of Object.values(node)) refTargets(v, out);
  }
};
const schemaDocOf = (target) => {
  const name = target.split('#')[0];
  if (OWN_SCHEMAS.includes(name)) return readJson(join(c21, 'schemas', name));
  // Cualquier feature heredada (004..020) en su orden; el primer archivo con ese nombre resuelve el $ref.
  const owner = dirs.find((d) => existsSync(join(d, 'schemas', name)));
  if (owner !== undefined) return readJson(join(owner, 'schemas', name));
  return die(`$ref hacia un esquema desconocido: ${name}`);
};
const checkRefs = (node, file) => {
  const targets = new Set();
  refTargets(node, targets);
  for (const target of targets) {
    const [, pointer = ''] = target.split('#');
    let cur = schemaDocOf(target);
    for (const seg of pointer.split('/').filter(Boolean)) cur = cur?.[seg.replace(/~1/g, '/').replace(/~0/g, '~')];
    if (cur === undefined) die(`${file}: $ref no resoluble ${SCHEMA_BASE}${target}`);
  }
};
// json-schema-to-typescript no declara el tipo de un $ref que apunta DENTRO de un $defs (`#/$defs/A/properties/p`): el ensayo lo reemplaza por el destino equivalente
// cuando esa propiedad es solo un alias local (`{ $ref: '#/$defs/Y' }` -> `<archivo>#/$defs/Y`); semántica idéntica, contratos de origen intactos.
const flattenDeepRefs = (node) => {
  if (Array.isArray(node)) node.forEach(flattenDeepRefs);
  else if (node !== null && typeof node === 'object') {
    if (typeof node.$ref === 'string' && node.$ref.startsWith(SCHEMA_BASE) && /#\/\$defs\/[^/]+\/properties\/[^/]+$/.test(node.$ref)) {
      const [target, pointer] = node.$ref.slice(SCHEMA_BASE.length).split('#');
      let cur = schemaDocOf(target);
      for (const seg of pointer.split('/').filter(Boolean)) cur = cur?.[seg];
      if (typeof cur?.$ref === 'string' && cur.$ref.startsWith('#/$defs/') && cur.$ref.split('/').length === 3) node.$ref = `${SCHEMA_BASE}${target}${cur.$ref}`;
    }
    for (const v of Object.values(node)) flattenDeepRefs(v);
  }
};
const stageSchema = (name, doc) => {
  delete doc.$ref;
  if (OWN_SCHEMAS.includes(name)) flattenDeepRefs(doc);
  strip(doc);
  writeFileSync(join(stage, 'schemas', name), JSON.stringify(doc, null, 2));
};
const pending = [];
for (const file of OWN_SCHEMAS) {
  const doc = readJson(join(c21, 'schemas', file));
  if (!metaOk(doc['x-sdd-metadata'])) die(`${file}: x-sdd-metadata inválido (se exige version semver, status y traceability no vacía)`);
  const open = [];
  const walk = (node, path) => {
    if (Array.isArray(node)) node.forEach((n, i) => walk(n, `${path}/${i}`));
    else if (node !== null && typeof node === 'object') {
      if (node.type === 'object' && node.properties && node.additionalProperties !== false) open.push(path || '/');
      for (const [k, v] of Object.entries(node)) if (!['if', 'then', 'else'].includes(k)) walk(v, `${path}/${k}`);
    }
  };
  walk(doc, '');
  if (open.length > 0) die(`${file}: objetos con propiedades sin additionalProperties:false en ${open.join(', ')}`);
  if (stagedIds.has(doc.$id)) die(`${file}: $id duplicado ${doc.$id}`);
  stagedIds.add(doc.$id);
  checkRefs(doc, file);
  const targets = new Set();
  refTargets(doc, targets);
  for (const t of targets) pending.push(t.split('#')[0]);
  stageSchema(file, doc);
}
// Máquinas: la 021 no define ninguna.
mkdirSync(join(stage, 'state-machines'), { recursive: true });

// OpenAPI: YAML bien formado, x-sdd-metadata y todo 4xx/5xx referencia una respuesta común o cita un código ERR-* del catálogo fusionado (o es el ProblemDetails/404 uniforme documentado).
mkdirSync(join(stage, 'openapi'), { recursive: true });
const FILES = ['terms-acceptance.openapi.yaml', 'avatar-focus.openapi.yaml', 'admin-profile.openapi.yaml', 'admin-credentials.openapi.yaml', 'admin-notifications.openapi.yaml'];
let errorResponses = 0;
const merged = { openapi: '3.1.0', jsonSchemaDialect: 'https://json-schema.org/draft/2020-12/schema', info: null, servers: [{ url: '/api' }], paths: {}, components: {} };
const opIds = new Set();
const sameShape = (a, b) => JSON.stringify({ ...a, description: undefined }) === JSON.stringify({ ...b, description: undefined });
for (const file of FILES) {
  const raw = readFileSync(join(c21, 'openapi', file), 'utf8');
  if (!/x-sdd-metadata:/.test(raw) || !/traceability: \[/.test(raw)) die(`${file}: sin x-sdd-metadata ni traceability`);
  let api;
  try {
    api = parseYaml(raw);
  } catch (e) {
    die(`${file} mal formado: ${e.message}`);
  }
  if (!metaOk(api.info?.['x-sdd-metadata'])) die(`${file}: x-sdd-metadata inválido`);
  if (merged.info === null) merged.info = { title: 'Argos API - contratos de la feature 021', version: api.info['x-sdd-metadata'].version, 'x-sdd-metadata': { version: '0.1.0', status: 'DRAFT', traceability: ['NFR-021-005'] } };
  checkRefs(api, file);
  const apiTargets = new Set();
  refTargets(api, apiTargets);
  for (const t of apiTargets) pending.push(t.split('#')[0]);
  for (const [route, item] of Object.entries(api.paths ?? {})) {
    if (route in merged.paths) die(`${file}: ruta duplicada entre contratos de la 021: ${route}`);
    for (const [method, op] of Object.entries(item)) {
      if (typeof op !== 'object' || op === null || Array.isArray(op) || !op.responses) continue;
      if (op.operationId) {
        if (opIds.has(op.operationId)) die(`${file}: operationId duplicado: ${op.operationId}`);
        opIds.add(op.operationId);
      }
      for (const [status, resp] of Object.entries(op.responses)) {
        if (!/^[45]\d\d$/.test(status)) continue;
        errorResponses += 1;
        const ref = resp.$ref ?? '';
        if (/#\/components\/responses\/(?:Problem|ProblemDetails|Uniform\d{3})$/.test(ref)) continue;
        const description = String(resp.description ?? '');
        const cited = description.match(/ERR-[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+/g) ?? [];
        if (cited.length === 0 && !/ProblemDetails|uniforme/i.test(description)) die(`${method.toUpperCase()} ${route} ${status}: el error no referencia una respuesta común ni cita un código ERR-* ni es ProblemDetails/uniforme`);
        for (const code of cited) if (!allCodes.has(code)) die(`${method.toUpperCase()} ${route} ${status}: cita ${code}, ausente del catálogo fusionado 004..020 + 021`);
      }
    }
    merged.paths[route] = item;
  }
  for (const [section, entries] of Object.entries(api.components ?? {})) {
    merged.components[section] ??= {};
    for (const [name, value] of Object.entries(entries)) {
      if (name in merged.components[section]) {
        if (!['securitySchemes', 'parameters', 'responses', 'schemas'].includes(section) || !sameShape(merged.components[section][name], value)) die(`${file}: componente ${section}.${name} en conflicto`);
        continue;
      }
      merged.components[section][name] = value;
    }
  }
  if (api.components?.securitySchemes === undefined && api.security !== undefined) merged.security = api.security;
}
// Esquemas de 012 (y su cierre transitivo hacia 012) citados por los esquemas y los OpenAPI de 021: se copian solo para resolver los $ref.
const done = new Set(OWN_SCHEMAS);
while (pending.length > 0) {
  const name = pending.pop();
  if (done.has(name) || existsSync(join(c4, 'schemas', name))) continue;
  done.add(name);
  const doc = readJson(join(dirs.find((d) => existsSync(join(d, 'schemas', name))) ?? die(`$ref hacia un esquema desconocido: ${name}`), 'schemas', name));
  const targets = new Set();
  refTargets(doc, targets);
  for (const t of targets) pending.push(t.split('#')[0]);
  stageSchema(name, doc);
}

// El generador exige components.parameters.CsrfHeader (cliente con CSRF_HEADER_NAME/VALUE); los OpenAPI de 021 declaran X-Argos-Request en línea, así que el ensayo añade el parámetro común idéntico al del resto de features.
merged.components.parameters ??= {};
merged.components.parameters.CsrfHeader ??= { name: 'X-Argos-Request', in: 'header', required: true, description: 'Marca anti-CSRF común a todas las features.', schema: { type: 'string', const: '1' } };
const mergedText = stringifyYaml(JSON.parse(JSON.stringify(merged).replaceAll(SCHEMA_BASE, '../schemas/')));
writeFileSync(join(stage, 'openapi/feature-021.openapi.yaml'), mergedText);
console.log(`[SDD Contract Compiler] Catálogos fusionados 004..020: ${Object.keys(union).length} + ${Object.keys(e21).length} (021) = ${Object.keys(union).length + Object.keys(e21).length} códigos; ${errorResponses} respuestas de error de los OpenAPI 021 validadas`);
JS
  echo "[SDD Contract Compiler] Regenerando $OUT_DIR/v43 (feature 021)..."
  node scripts/codegen.mjs --contracts "$STAGE_DIR" --out "${OUT_DIR%/}/v43"
  if [[ -n "$(git diff --stat -- src/generated/api 2>/dev/null)" ]]; then
    echo "[ERROR] La compilación de la 021 modificó src/generated/api (INV-ARCH-003)" >&2
    exit 1
  fi
  echo "[SDD Contract Compiler] git diff --stat -- src/generated/api vacío: OK"
  exit 0
fi

if [[ "$FEATURE" == "022" ]]; then
  # T3263/T3303 (REQ-IAD22-001, REQ-SUG22-001): compila ai-assistant 0.1.0 (APPROVED, T3262) y suggestions 0.1.0 (APPROVED, T3301) a <out>/v44. about-cache (DRAFT) no se compila hasta su aprobación.
  OUT_DIR="${OUT_DIR:-src/generated}"
  case "${OUT_DIR%/}" in
    src/generated/api|src/generated/errors|src/generated/machines|src/generated/schemas|src/generated/ops|src/generated/v31|src/generated/v33|src/generated/v34|src/generated/v35|src/generated/v36|src/generated/v37|src/generated/v38|src/generated/v39|src/generated/v40|src/generated/v41|src/generated/v42|src/generated/v43|src/generated/catalogs|"$PWD/src/generated/api"|"$PWD/src/generated/errors"|"$PWD/src/generated/machines"|"$PWD/src/generated/schemas"|"$PWD/src/generated/ops"|"$PWD/src/generated/catalogs")
      echo "[ERROR] La 022 no puede escribir sobre artefactos de la 002..021 ($OUT_DIR); destino admitido: src/generated/ (raíz) o un directorio ajeno" >&2
      exit 2
      ;;
  esac
  INHERITED_DIRS=(
    "specs/004-catalogos-registros-archivos/contracts"
    "specs/005-album-archivos-clinicos/contracts"
    "specs/006-escena-hogar-pixel-art/contracts"
    "specs/009-aprobacion-admin-correo/contracts"
    "specs/010-tipi-identidad-legal-borde/contracts"
    "specs/011-pulido-portal-hogares-admin/contracts"
    "specs/012-multiduenio-microchip-cuidador/contracts"
    "specs/015-invitaciones-cuidador-qr-admin/contracts"
    "specs/016-centro-notificaciones-tipi/contracts"
    "specs/017-pulido-post-pruebas-reales/contracts"
    "specs/020-pulido-ux-qr-localizacion/contracts"
  )
  for inherited_dir in "${INHERITED_DIRS[@]}"; do
    if [[ ! -d "$inherited_dir" ]]; then
      echo "[ERROR] La 022 hereda de 004..020 y falta $inherited_dir" >&2
      exit 1
    fi
  done
  STAGE_DIR="$(mktemp -d)"
  trap 'rm -rf "$STAGE_DIR"' EXIT
  echo "[SDD Contract Compiler] Fusionando catálogos 004..020 + 022 y preparando ensayo (feature 022)..."
  SDD_INHERITED="$(IFS=:; echo "${INHERITED_DIRS[*]}")" SDD_C22="$CONTRACTS_DIR" SDD_STAGE="$STAGE_DIR" node --input-type=module - <<'JS'
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';

// T3263: el catálogo ERR-AI-* vive en info.x-sdd-error-catalog del OpenAPI (mapa código->entrada, ya en la forma del generador salvo invariantRef); los de 020 son LISTAS y se normalizan.
const { SDD_INHERITED: inherited, SDD_C22: c22, SDD_STAGE: stage } = process.env;
const dirs = inherited.split(':');
const c4 = dirs[0];
const die = (message) => {
  console.error(`[ERROR] ${message}`);
  process.exit(1);
};
const readJson = (path) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    return die(`no se pudo leer ${path}: ${e.message}`);
  }
};
const SEMVER = /^\d+\.\d+\.\d+$/;
const STATUS = new Set(['DRAFT', 'REVIEW', 'APPROVED', 'LOCKED']);
const metaOk = (meta) => meta && SEMVER.test(meta.version ?? '') && STATUS.has(meta.status) && Array.isArray(meta.traceability) && meta.traceability.length > 0;
const SCHEMA_BASE = 'https://argos.local/contracts/schemas/';
const CODE_SHAPE = /^ERR-[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+$/;
const normalizeEntry = (entry) => ({
  type: `urn:argos:error:${entry.code}`,
  status: entry.http_status,
  title: entry.title,
  invariantRef: entry.traceability.find((id) => id.startsWith('INV-')) ?? entry.traceability[0],
  detailTemplate: entry.detailTemplate,
  requirementRef: entry.traceability.join(', '),
});
const union = {};
for (const dir of dirs) {
  const raw = readJson(join(dir, 'errors/error-catalog.json')).errors ?? die(`el catálogo de ${dir} no declara "errors"`);
  const entries = Array.isArray(raw) ? Object.fromEntries(raw.map((entry) => [entry.code, normalizeEntry(entry)])) : raw;
  for (const code of Object.keys(entries)) {
    if (code in union) die(`código de error duplicado en los catálogos heredados (${dir}): ${code}`);
    union[code] = entries[code];
  }
}

// T3303: tres documentos incrementales (ai-assistant 0.1.0, suggestions 0.1.0 y su enmienda aditiva 0.2.0), todos APPROVED/LOCKED. ai-assistant-0.2.0, about-cache y las enmiendas de admin (DRAFT) no se compilan.
const FILES = ['openapi/ai-assistant.openapi.yaml', 'openapi/suggestions-0.1.0.openapi.yaml', 'openapi/suggestions-0.2.0.openapi.yaml', 'openapi/suggestions-0.3.0.openapi.yaml', 'openapi/suggestions-0.4.0.openapi.yaml', 'openapi/suggestions-0.5.0.openapi.yaml', 'openapi/ai-assistant-0.3.0.openapi.yaml', 'openapi/ai-assistant-0.4.0.openapi.yaml', 'openapi/ai-consent-0.2.0.openapi.yaml', 'openapi/suggestions-0.6.0.openapi.yaml'];
const loaded = FILES.map((file) => {
  const raw = readFileSync(join(c22, file), 'utf8');
  if (!/x-sdd-metadata:/.test(raw) || !/traceability: \[/.test(raw)) die(`${file}: sin x-sdd-metadata ni traceability`);
  let doc;
  try {
    doc = parseYaml(raw);
  } catch (e) {
    return die(`${file} mal formado: ${e.message}`);
  }
  const m = doc.info?.['x-sdd-metadata'];
  if (!metaOk(m)) die(`${file}: x-sdd-metadata inválido`);
  if (m.status !== 'APPROVED' && m.status !== 'LOCKED') die(`${file} ${m.version} está ${m.status}: solo se compila APPROVED o LOCKED`);
  return { file, api: doc, meta: m };
});
const meta = loaded[0].meta;

// Catálogo propio (ERR-AI-*, ERR-SUG-*) más los heredados que declara cada documento.
const e22 = {};
for (const { file, api: doc } of loaded) {
  const own = doc.info['x-sdd-error-catalog'] ?? die(`${file}: falta info.x-sdd-error-catalog`);
  const before = Object.keys(e22).length;
  for (const [code, entry] of Object.entries(own.errors ?? {})) {
    if (!CODE_SHAPE.test(code)) die(`código de error con forma inválida: ${code}`);
    if (code in union || code in e22) die(`código de error de la 022 duplicado: ${code}`);
    // T3443 (E1): suggestions 0.6.0 declara `detail` (sin `type` ni `requirementRef`): se normaliza a la forma del generador con la trazabilidad del propio documento.
    const norm = { ...entry, type: entry.type ?? `urn:argos:error:${code}`, detailTemplate: entry.detailTemplate ?? entry.detail, requirementRef: entry.requirementRef ?? (doc.info['x-sdd-metadata']?.traceability ?? []).join(', ') };
    if (!Number.isInteger(norm.status) || typeof norm.title !== 'string' || typeof norm.detailTemplate !== 'string' || typeof norm.requirementRef !== 'string' || norm.requirementRef === '') die(`${code}: se exige status entero, title, detailTemplate y requirementRef`);
    e22[code] = { type: norm.type, status: norm.status, title: norm.title, invariantRef: norm.requirementRef.split(',')[0].trim(), detailTemplate: norm.detailTemplate, requirementRef: norm.requirementRef };
  }
  // 0.4.0 (T3420): una enmienda aditiva sin errores propios es valida si hereda al menos uno (solo `publicDescription`, que reutiliza ERR-SCHEMA-VALIDATION-FAILED / ERR-SUG-ADMIN-FORBIDDEN).
  if (Object.keys(e22).length === before && (own.inherited ?? []).length === 0) die(`${file} no declara ningún código de error propio ni hereda ninguno`);
  for (const code of own.inherited ?? []) if (!(code in union) && !(code in e22)) die(`${file} hereda ${code}, que no existe en 004..020 ni en documentos previos de la 022`);
}
const allCodes = new Set([...Object.keys(union), ...Object.keys(e22)]);
mkdirSync(join(stage, 'errors'), { recursive: true });
writeFileSync(join(stage, 'errors/error-catalog.json'), JSON.stringify({ title: 'ArgosDeterministicErrorCatalogMerged022', 'x-sdd-metadata': { version: '0.1.0', status: 'DRAFT', traceability: ['REQ-IAD22-001'] }, errors: { ...union, ...e22 } }, null, 2));

// Esquemas: solo los de la 004 (ProblemDetails/common); la 022 no define esquemas JSON propios. Máquinas: ninguna.
mkdirSync(join(stage, 'schemas'), { recursive: true });
cpSync(join(c4, 'schemas'), join(stage, 'schemas'), { recursive: true });
mkdirSync(join(stage, 'state-machines'), { recursive: true });

// OpenAPI: todo 4xx/5xx referencia una respuesta común local con ERR-* citado, o cita un ERR-* del catálogo fusionado, o es ProblemDetails/uniforme.
mkdirSync(join(stage, 'openapi'), { recursive: true });
const opIds = new Set();
let errorResponses = 0;
for (const { api } of loaded) for (const [route, item] of Object.entries(api.paths ?? {})) {
  for (const [method, op] of Object.entries(item)) {
    if (typeof op !== 'object' || op === null || Array.isArray(op) || !op.responses) continue;
    if (op['x-sdd-change'] === 'MODIFIED') continue; // T3443: operacion documental de una enmienda aprobada; su cambio de esquema se aplica abajo con x-sdd-schema-patch (los archivos APPROVED no se editan)
    if (op.operationId) {
      if (opIds.has(op.operationId)) die(`operationId duplicado: ${op.operationId}`);
      opIds.add(op.operationId);
    }
    for (const [status, resp0] of Object.entries(op.responses)) {
      if (!/^[45]\d\d$/.test(status)) continue;
      errorResponses += 1;
      const localName = typeof resp0.$ref === 'string' && resp0.$ref.startsWith('#/components/responses/') ? resp0.$ref.slice('#/components/responses/'.length) : null;
      const resp = localName !== null ? (api.components?.responses?.[localName] ?? die(`${method.toUpperCase()} ${route} ${status}: respuesta común ${localName} inexistente`)) : resp0;
      const description = String(resp.description ?? '');
      const cited = description.match(/ERR-[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+/g) ?? [];
      if (cited.length === 0 && !/ProblemDetails|uniforme/i.test(description)) die(`${method.toUpperCase()} ${route} ${status}: el error no cita un código ERR-* ni es ProblemDetails/uniforme`);
      for (const code of cited) if (!allCodes.has(code)) die(`${method.toUpperCase()} ${route} ${status}: cita ${code}, ausente del catálogo fusionado 004..020 + 022`);
    }
  }
}
const refTargets = (node, out) => {
  if (Array.isArray(node)) node.forEach((n) => refTargets(n, out));
  else if (node !== null && typeof node === 'object') {
    if (typeof node.$ref === 'string' && node.$ref.startsWith(SCHEMA_BASE)) out.add(node.$ref.slice(SCHEMA_BASE.length));
    for (const v of Object.values(node)) refTargets(v, out);
  }
};
const targets = new Set();
for (const { api } of loaded) refTargets(api, targets);
for (const target of targets) {
  const [name, pointer = ''] = target.split('#');
  let cur = readJson(join(c4, 'schemas', name));
  for (const seg of pointer.split('/').filter(Boolean)) cur = cur?.[seg];
  if (cur === undefined) die(`$ref no resoluble ${SCHEMA_BASE}${target}`);
}
// Fusión: rutas y nombres de componentes no pueden repetirse salvo que sean idénticos (ArgosRequest, Unauthenticated, sessionCookie).
const api = loaded[0].api;
const mergedPaths = {};
const mergedComponents = {};
const mergedTags = [];
for (const { file, api: doc } of loaded) {
  for (const [route, item] of Object.entries(doc.paths ?? {})) {
    // T3443 (E1): una operacion `x-sdd-change: MODIFIED` sobre una ruta ya definida es documental; el cambio se integra en el esquema base (como 0.5.0). Si la ruta ya existe solo se admiten operaciones MODIFIED.
    if (route in mergedPaths) {
      const onlyModified = Object.values(item).every((op) => op !== null && typeof op === 'object' && op['x-sdd-change'] === 'MODIFIED');
      if (!onlyModified) die(`ruta duplicada entre documentos de la 022: ${route} (${file})`);
      continue;
    }
    mergedPaths[route] = item;
  }
  for (const [kind, group] of Object.entries(doc.components ?? {})) {
    mergedComponents[kind] ??= {};
    for (const [name, def] of Object.entries(group)) {
      const norm = (d) => JSON.stringify(kind === 'securitySchemes' || kind === 'responses' ? { ...d, description: undefined } : d);  // T3443: la descripcion de una respuesta comun (Problem) puede variar por documento
      if (name in mergedComponents[kind] && norm(mergedComponents[kind][name]) !== norm(def)) die(`componente ${kind}.${name} difiere entre documentos de la 022 (${file})`);
      mergedComponents[kind][name] = def;
    }
  }
  for (const tag of doc.tags ?? []) if (!mergedTags.some((t) => t.name === tag.name)) mergedTags.push(tag);
}
// T3443 (E1): aplica los x-sdd-schema-patch de las enmiendas aprobadas (info u operacion) sobre los esquemas base SIN editar los archivos APPROVED: add_properties (solo si falta) y deprecate_properties.
const applyPatches = (patches) => {
  for (const [schemaName, patch] of Object.entries(patches ?? {})) {
    const target = mergedComponents.schemas?.[schemaName] ?? die(`x-sdd-schema-patch: el esquema ${schemaName} no existe`);
    for (const [prop, def] of Object.entries(patch.add_properties ?? {})) {
      target.properties ??= {};
      if (!(prop in target.properties)) target.properties[prop] = def;
    }
    for (const prop of patch.deprecate_properties ?? []) {
      if (!(target.properties && prop in target.properties)) die(`x-sdd-schema-patch: ${schemaName}.${prop} no existe`);
      target.properties[prop] = { ...target.properties[prop], deprecated: true };
    }
  }
};
for (const { api: doc } of loaded) {
  applyPatches(doc.info?.['x-sdd-schema-patch']);
  for (const item of Object.values(doc.paths ?? {})) for (const op of Object.values(item)) if (op !== null && typeof op === 'object') applyPatches(op['x-sdd-schema-patch']);
}
const merged = { openapi: '3.1.0', jsonSchemaDialect: api.jsonSchemaDialect, info: { title: 'Argos API - contratos de la feature 022', version: meta.version, 'x-sdd-metadata': { version: '0.1.0', status: 'DRAFT', traceability: ['REQ-IAD22-001', 'REQ-SUG22-001'] } }, servers: api.servers, security: api.security, tags: mergedTags, paths: mergedPaths, components: mergedComponents };
merged.components.parameters ??= {};
merged.components.parameters.CsrfHeader ??= { name: 'X-Argos-Request', in: 'header', required: true, description: 'Marca anti-CSRF común a todas las features.', schema: { type: 'string', const: '1' } };
writeFileSync(join(stage, 'openapi/feature-022.openapi.yaml'), stringifyYaml(JSON.parse(JSON.stringify(merged).replaceAll(SCHEMA_BASE, '../schemas/'))));
console.log(`[SDD Contract Compiler] Catálogos fusionados 004..020: ${Object.keys(union).length} + ${Object.keys(e22).length} (022) = ${Object.keys(union).length + Object.keys(e22).length} códigos; ${errorResponses} respuestas de error del OpenAPI 022 validadas`);
JS
  echo "[SDD Contract Compiler] Regenerando $OUT_DIR/v44 (feature 022)..."
  node scripts/codegen.mjs --contracts "$STAGE_DIR" --out "${OUT_DIR%/}/v44"
  if [[ -n "$(git diff --stat -- src/generated/api 2>/dev/null)" ]]; then
    echo "[ERROR] La compilación de la 022 modificó src/generated/api (INV-ARCH-003)" >&2
    exit 1
  fi
  echo "[SDD Contract Compiler] git diff --stat -- src/generated/api vacío: OK"
  exit 0
fi

if [[ "$FEATURE" == "023" || "$FEATURE" == "024" ]]; then
  # T3908 (024): misma fusión de catálogos 004..023 y compilación aparte de los OpenAPI APPROVED de 024 a <out>/v47 (nunca v46 ni anteriores).
  # T3817 (REQ-AUT23-009, REQ-AUT23-014, INV-023-001): compila auth-registration 0.4.0 (APPROVED, T3816) y errors/error-catalog.json 0.2.1 (APPROVED, T3823; 0.2.0 por T3799) a <out>/v45. El resto de OpenAPI de la 023 (DRAFT) no se compila.
  OUT_DIR="${OUT_DIR:-src/generated}"
  case "${OUT_DIR%/}" in
    src/generated/api|src/generated/errors|src/generated/machines|src/generated/schemas|src/generated/ops|src/generated/catalogs|src/generated/v31|src/generated/v33|src/generated/v34|src/generated/v35|src/generated/v36|src/generated/v37|src/generated/v38|src/generated/v39|src/generated/v40|src/generated/v41|src/generated/v42|src/generated/v43|src/generated/v44|src/generated/v45|src/generated/v46|src/generated/v47|"$PWD/src/generated/api"|"$PWD/src/generated/errors"|"$PWD/src/generated/machines"|"$PWD/src/generated/schemas"|"$PWD/src/generated/ops"|"$PWD/src/generated/catalogs"|"$PWD/src/generated/v31"|"$PWD/src/generated/v33"|"$PWD/src/generated/v34"|"$PWD/src/generated/v35"|"$PWD/src/generated/v36"|"$PWD/src/generated/v37"|"$PWD/src/generated/v38"|"$PWD/src/generated/v39"|"$PWD/src/generated/v40"|"$PWD/src/generated/v41"|"$PWD/src/generated/v42"|"$PWD/src/generated/v43"|"$PWD/src/generated/v44"|"$PWD/src/generated/v45"|"$PWD/src/generated/v46"|"$PWD/src/generated/v47")
      echo "[ERROR] La $FEATURE no puede escribir sobre artefactos de la 002..023 ($OUT_DIR); destino admitido: src/generated/ (raíz) o un directorio ajeno" >&2
      exit 2
      ;;
  esac
  INHERITED_DIRS=(
    "specs/004-catalogos-registros-archivos/contracts"
    "specs/005-album-archivos-clinicos/contracts"
    "specs/006-escena-hogar-pixel-art/contracts"
    "specs/009-aprobacion-admin-correo/contracts"
    "specs/010-tipi-identidad-legal-borde/contracts"
    "specs/011-pulido-portal-hogares-admin/contracts"
    "specs/012-multiduenio-microchip-cuidador/contracts"
    "specs/015-invitaciones-cuidador-qr-admin/contracts"
    "specs/016-centro-notificaciones-tipi/contracts"
    "specs/017-pulido-post-pruebas-reales/contracts"
    "specs/020-pulido-ux-qr-localizacion/contracts"
  )
  for inherited_dir in "${INHERITED_DIRS[@]}"; do
    if [[ ! -d "$inherited_dir" ]]; then
      echo "[ERROR] La 023 hereda de 004..020 y falta $inherited_dir" >&2
      exit 1
    fi
  done
  C21_DIR="specs/021-fotos-invitaciones-pulido-residual/contracts"
  C22_DIR="specs/022-integracion-llm-ia-pulido/contracts"
  if [[ "$FEATURE" == "024" ]]; then
    C23_DIR="specs/023-invitaciones-carne-novedades-pulido/contracts"
    [[ -d "$C23_DIR" ]] || { echo "[ERROR] La 024 hereda el catálogo de la 023 y falta $C23_DIR" >&2; exit 1; }
  fi
  for extra_dir in "$C21_DIR" "$C22_DIR"; do
    if [[ ! -d "$extra_dir" ]]; then
      echo "[ERROR] La 023 hereda de 021 y 022 y falta $extra_dir" >&2
      exit 1
    fi
  done
  STAGE_DIR="$(mktemp -d)"
  trap 'rm -rf "$STAGE_DIR"' EXIT
  echo "[SDD Contract Compiler] Fusionando catálogos 004..020 + 021 + 022 + 023 y preparando ensayo (feature 023)..."
  SDD_INHERITED="$(IFS=:; echo "${INHERITED_DIRS[*]}")" SDD_C21="$C21_DIR" SDD_C22="$C22_DIR" SDD_C23="${C23_DIR:-$CONTRACTS_DIR}" SDD_C24="$CONTRACTS_DIR" SDD_FEATURE="$FEATURE" SDD_STAGE="$STAGE_DIR" node --input-type=module - <<'JS'
import { cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';

// T3817: catálogo fusionado = 004..020 + 021 + 022 + 023, sin renombrar ni pisar códigos (un duplicado detiene la compilación nombrando los dos orígenes).
const { SDD_INHERITED: inherited, SDD_C21: c21, SDD_C22: c22, SDD_C23: c23, SDD_C24: c24, SDD_FEATURE: feature, SDD_STAGE: stage } = process.env;
const dirs = inherited.split(':');
const c4 = dirs[0];
const die = (message) => {
  console.error(`[ERROR] ${message}`);
  process.exit(1);
};
const readJson = (path) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    return die(`no se pudo leer ${path}: ${e.message}`);
  }
};
const SEMVER = /^\d+\.\d+\.\d+$/;
const STATUS = new Set(['DRAFT', 'REVIEW', 'APPROVED', 'LOCKED']);
const metaOk = (meta) => meta && SEMVER.test(meta.version ?? '') && STATUS.has(meta.status) && Array.isArray(meta.traceability) && meta.traceability.length > 0;
const onlyApproved = (label, meta) => {
  if (meta.status !== 'APPROVED' && meta.status !== 'LOCKED') die(`${label} ${meta.version} está ${meta.status}: solo se compila APPROVED o LOCKED`);
};
const SCHEMA_BASE = 'https://argos.local/contracts/schemas/';
const CODE_SHAPE = /^ERR-[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+$/;
const normalizeEntry = (entry) => ({
  type: `urn:argos:error:${entry.code}`,
  status: entry.http_status,
  title: entry.title,
  invariantRef: entry.traceability.find((id) => id.startsWith('INV-')) ?? entry.traceability[0],
  detailTemplate: entry.detailTemplate,
  requirementRef: entry.traceability.join(', '),
});
const union = {};
const origin = {};
const add = (code, entry, from) => {
  if (code in union) die(`código de error duplicado: ${code} (${origin[code]} y ${from})`);
  union[code] = entry;
  origin[code] = from;
};
// 004..020 (el de la 020 es una LISTA y se normaliza).
for (const dir of dirs) {
  const raw = readJson(join(dir, 'errors/error-catalog.json')).errors ?? die(`el catálogo de ${dir} no declara "errors"`);
  const entries = Array.isArray(raw) ? Object.fromEntries(raw.map((entry) => [entry.code, normalizeEntry(entry)])) : raw;
  for (const [code, entry] of Object.entries(entries)) add(code, entry, dir);
}
// 021: todo errors/*.json (listas incrementales con x-sdd-metadata válido).
for (const file of readdirSync(join(c21, 'errors')).filter((f) => f.endsWith('.json')).sort()) {
  const cat = readJson(join(c21, 'errors', file));
  if (!Array.isArray(cat.errors) || cat.errors.length === 0) die(`021/${file}: el catálogo debe declarar "errors" como lista no vacía`);
  if (!metaOk(cat['x-sdd-metadata'])) die(`021/${file}: x-sdd-metadata inválido`);
  for (const entry of cat.errors) {
    if (typeof entry.code !== 'string' || !CODE_SHAPE.test(entry.code)) die(`021/${file}: código de error con forma inválida: ${String(entry.code)}`);
    if (!Number.isInteger(entry.http_status) || typeof entry.title !== 'string' || typeof entry.detailTemplate !== 'string') die(`${entry.code}: se exige http_status entero, title y detailTemplate`);
    if (!Array.isArray(entry.traceability) || entry.traceability.length === 0) die(`${entry.code}: traceability vacía`);
    add(entry.code, normalizeEntry(entry), `${c21}/errors/${file}`);
  }
}
// 022: info.x-sdd-error-catalog de los OpenAPI APPROVED (misma lista y misma normalización que la rama 022).
const FILES22 = ['openapi/ai-assistant.openapi.yaml', 'openapi/suggestions-0.1.0.openapi.yaml', 'openapi/suggestions-0.2.0.openapi.yaml', 'openapi/suggestions-0.3.0.openapi.yaml', 'openapi/suggestions-0.4.0.openapi.yaml', 'openapi/suggestions-0.5.0.openapi.yaml', 'openapi/ai-assistant-0.3.0.openapi.yaml', 'openapi/ai-assistant-0.4.0.openapi.yaml', 'openapi/ai-consent-0.2.0.openapi.yaml', 'openapi/suggestions-0.6.0.openapi.yaml'];
for (const file of FILES22) {
  let doc;
  try {
    doc = parseYaml(readFileSync(join(c22, file), 'utf8'));
  } catch (e) {
    die(`022/${file} mal formado: ${e.message}`);
  }
  const m = doc.info?.['x-sdd-metadata'];
  if (!metaOk(m)) die(`022/${file}: x-sdd-metadata inválido`);
  onlyApproved(`022/${file}`, m);
  const own = doc.info['x-sdd-error-catalog'] ?? die(`022/${file}: falta info.x-sdd-error-catalog`);
  for (const [code, entry] of Object.entries(own.errors ?? {})) {
    if (!CODE_SHAPE.test(code)) die(`código de error con forma inválida: ${code}`);
    const norm = { ...entry, type: entry.type ?? `urn:argos:error:${code}`, detailTemplate: entry.detailTemplate ?? entry.detail, requirementRef: entry.requirementRef ?? (m.traceability ?? []).join(', ') };
    if (!Number.isInteger(norm.status) || typeof norm.title !== 'string' || typeof norm.detailTemplate !== 'string' || typeof norm.requirementRef !== 'string' || norm.requirementRef === '') die(`${code}: se exige status entero, title, detailTemplate y requirementRef`);
    add(code, { type: norm.type, status: norm.status, title: norm.title, invariantRef: norm.requirementRef.split(',')[0].trim(), detailTemplate: norm.detailTemplate, requirementRef: norm.requirementRef }, `${c22}/${file}`);
  }
}
// 023: errors/error-catalog.json (lista APPROVED/LOCKED).
const cat23 = readJson(join(c23, 'errors/error-catalog.json'));
if (!metaOk(cat23['x-sdd-metadata'])) die('023/errors/error-catalog.json: x-sdd-metadata inválido (se exige version semver, status y traceability no vacía)');
onlyApproved('023/errors/error-catalog.json', cat23['x-sdd-metadata']);
if (!Array.isArray(cat23.errors) || cat23.errors.length === 0) die('023/errors/error-catalog.json: "errors" debe ser una lista no vacía');
let own23 = 0;
for (const entry of cat23.errors) {
  if (typeof entry.code !== 'string' || !CODE_SHAPE.test(entry.code)) die(`023: código de error con forma inválida: ${String(entry.code)}`);
  if (!Number.isInteger(entry.http_status) || typeof entry.title !== 'string' || entry.title === '' || typeof entry.detailTemplate !== 'string' || entry.detailTemplate === '') die(`${entry.code}: se exige http_status entero, title y detailTemplate no vacíos`);
  if (!Array.isArray(entry.traceability) || entry.traceability.length === 0) die(`${entry.code}: traceability vacía`);
  add(entry.code, normalizeEntry(entry), `${c23}/errors/error-catalog.json`);
  own23 += 1;
}
// T3607 (error-catalog 0.2.2 APPROVED): `textOverrides` sustituye SOLO el texto de plantillas ya fusionadas (p. ej. de OpenAPI 022); codigos, estados HTTP, titulos y campos no cambian. 0.2.2 no puede cambiar los codigos propios de 0.2.1.
const cat23b = readJson(join(c23, 'errors/error-catalog-0.2.2.json'));
const meta23b = cat23b['x-sdd-metadata'];
if (!metaOk(meta23b)) die('023/errors/error-catalog-0.2.2.json: x-sdd-metadata inválido');
onlyApproved('023/errors/error-catalog-0.2.2.json', meta23b);
if (meta23b.supersedes !== cat23['x-sdd-metadata'].version) die(`error-catalog 0.2.2 debe sustituir a ${cat23['x-sdd-metadata'].version}`);
if (JSON.stringify(cat23b.errors.map((e) => e.code)) !== JSON.stringify(cat23.errors.map((e) => e.code))) die('error-catalog 0.2.2: los códigos propios deben ser idénticos a 0.2.1');
// T3828 (error-catalog 0.2.3 APPROVED): agrega ERR-VET-LINK-CAP-REACHED; sustituye a 0.2.2 conservando sus 13 codigos y sus textOverrides identicos.
const cat23c = readJson(join(c23, 'errors/error-catalog-0.2.3.json'));
const meta23c = cat23c['x-sdd-metadata'];
if (!metaOk(meta23c)) die('023/errors/error-catalog-0.2.3.json: x-sdd-metadata inválido');
onlyApproved('023/errors/error-catalog-0.2.3.json', meta23c);
if (meta23c.supersedes !== meta23b.version) die(`error-catalog 0.2.3 debe sustituir a ${meta23b.version}`);
if (JSON.stringify(cat23c.textOverrides ?? []) !== JSON.stringify(cat23b.textOverrides ?? [])) die('error-catalog 0.2.3: los textOverrides deben ser idénticos a 0.2.2');
const knownOwn = new Set(cat23.errors.map((e) => e.code));
for (const code of knownOwn) if (!cat23c.errors.some((e) => e.code === code)) die(`error-catalog 0.2.3: falta el código ${code} de 0.2.1`);
for (const entry of cat23c.errors) {
  if (knownOwn.has(entry.code)) {
    if (JSON.stringify(normalizeEntry(entry)) !== JSON.stringify(normalizeEntry(cat23.errors.find((e) => e.code === entry.code)))) die(`error-catalog 0.2.3: ${entry.code} difiere de 0.2.1`);
    continue;
  }
  if (typeof entry.code !== 'string' || !CODE_SHAPE.test(entry.code)) die(`023: código de error con forma inválida: ${String(entry.code)}`);
  if (!Number.isInteger(entry.http_status) || typeof entry.title !== 'string' || entry.title === '' || typeof entry.detailTemplate !== 'string' || entry.detailTemplate === '') die(`${entry.code}: se exige http_status entero, title y detailTemplate no vacíos`);
  if (!Array.isArray(entry.traceability) || entry.traceability.length === 0) die(`${entry.code}: traceability vacía`);
  add(entry.code, normalizeEntry(entry), `${c23}/errors/error-catalog-0.2.3.json`);
  own23 += 1;
}
// T3618 D-4 (error-catalog 0.2.4 APPROVED): ERR-AI-QUOTA-EXCEEDED gana plantillas por ventana (`detailTemplateByWindow`, `globalDetailTemplateByWindow`); el selector por ventana lo aplica el use case. Codigos, estados HTTP y titulos son los de 0.2.3 y el texto DAY (respaldo) no cambia, asi que el catalogo compilado conserva los textOverrides de 0.2.2.
const cat23d = readJson(join(c23, 'errors/error-catalog-0.2.4.json'));
const meta23d = cat23d['x-sdd-metadata'];
if (!metaOk(meta23d)) die('023/errors/error-catalog-0.2.4.json: x-sdd-metadata inválido');
onlyApproved('023/errors/error-catalog-0.2.4.json', meta23d);
if (meta23d.supersedes !== meta23c.version) die(`error-catalog 0.2.4 debe sustituir a ${meta23c.version}`);
if (JSON.stringify(cat23d.errors.map((e) => e.code)) !== JSON.stringify(cat23c.errors.map((e) => e.code))) die('error-catalog 0.2.4: los códigos propios deben ser idénticos a 0.2.3');
for (const entry of cat23d.errors) if (JSON.stringify(normalizeEntry(entry)) !== JSON.stringify(normalizeEntry(cat23c.errors.find((e) => e.code === entry.code)))) die(`error-catalog 0.2.4: ${entry.code} difiere de 0.2.3`);
// R1 (T3737, error-catalog 0.2.6 APPROVED): enmienda de 0.2.4 que agrega ERR-AUTH23-RESET-TOKEN-INVALID y ERR-EML23-UNSUBSCRIBE-INVALID (0.2.5 no se emite). Conserva los codigos de 0.2.4 identicos y sus textOverrides.
const cat23e = readJson(join(c23, 'errors/error-catalog-0.2.6.json'));
const meta23e = cat23e['x-sdd-metadata'];
if (!metaOk(meta23e)) die('023/errors/error-catalog-0.2.6.json: x-sdd-metadata inválido');
onlyApproved('023/errors/error-catalog-0.2.6.json', meta23e);
if (JSON.stringify(cat23e.textOverrides ?? []) !== JSON.stringify(cat23d.textOverrides ?? [])) die('error-catalog 0.2.6: los textOverrides deben ser idénticos a 0.2.4');
const knownOwn24 = new Set(cat23d.errors.map((e) => e.code));
for (const code of knownOwn24) if (!cat23e.errors.some((e) => e.code === code)) die(`error-catalog 0.2.6: falta el código ${code} de 0.2.4`);
for (const entry of cat23e.errors) {
  if (knownOwn24.has(entry.code)) {
    if (JSON.stringify(normalizeEntry(entry)) !== JSON.stringify(normalizeEntry(cat23d.errors.find((e) => e.code === entry.code)))) die(`error-catalog 0.2.6: ${entry.code} difiere de 0.2.4`);
    continue;
  }
  if (typeof entry.code !== 'string' || !CODE_SHAPE.test(entry.code)) die(`023: código de error con forma inválida: ${String(entry.code)}`);
  if (!Number.isInteger(entry.http_status) || typeof entry.title !== 'string' || entry.title === '' || typeof entry.detailTemplate !== 'string' || entry.detailTemplate === '') die(`${entry.code}: se exige http_status entero, title y detailTemplate no vacíos`);
  if (!Array.isArray(entry.traceability) || entry.traceability.length === 0) die(`${entry.code}: traceability vacía`);
  add(entry.code, normalizeEntry(entry), `${c23}/errors/error-catalog-0.2.6.json`);
  own23 += 1;
}
let overridden = 0;
for (const ov of cat23b.textOverrides ?? []) {
  const target = union[ov.code] ?? die(`textOverrides: ${ov.code} ausente del catálogo fusionado`);
  if (ov.field !== 'detailTemplate' && ov.field !== 'globalDetailTemplate') die(`textOverrides ${ov.code}: campo no admitido ${String(ov.field)}`);
  if (typeof ov.from !== 'string' || typeof ov.to !== 'string' || ov.from === '') die(`textOverrides ${ov.code}: se exige from y to`);
  // globalDetailTemplate no lo emite la normalizacion: solo se aplica si la entrada fusionada lo trae.
  if (typeof target[ov.field] !== 'string') {
    if (ov.field === 'globalDetailTemplate') continue;
    die(`textOverrides ${ov.code}: la plantilla ${ov.field} no existe`);
  }
  if (!target[ov.field].includes(ov.from)) die(`textOverrides ${ov.code}.${ov.field}: no contiene «${ov.from}»`);
  const next = target[ov.field].replaceAll(ov.from, ov.to);
  if (typeof ov[ov.field] === 'string' && ov[ov.field] !== next) die(`textOverrides ${ov.code}.${ov.field}: el texto resultante difiere del declarado`);
  target[ov.field] = next;
  overridden += 1;
}
console.log(`[SDD Contract Compiler] error-catalog ${meta23e.version}: ${overridden} plantillas sustituidas por textOverrides`);
// T3908 (024): catálogo incremental APPROVED de la 024 (errors/error-catalog.json); códigos nuevos, duplicados prohibidos.
let own24 = 0;
if (feature === '024') {
  // T3942: el catálogo 0.2.1 (APPROVED, copia las 5 entradas de 0.1.0 y añade ERR-USR24-LAST-SUPER-ADMIN) sustituye a 0.1.0 cuando existe.
  // 0.2.2 (APPROVED, ENMIENDA-BLOQUE-D-024) copia las 6 entradas de 0.2.1 y añade ERR-CRD24-GOOGLE-NOT-LINKED.
  const CAT24_FILES = readdirSync(join(c24, 'errors'));
  const CAT24_FILE = CAT24_FILES.includes('error-catalog-0.2.2.json') ? 'errors/error-catalog-0.2.2.json' : CAT24_FILES.includes('error-catalog-0.2.1.json') ? 'errors/error-catalog-0.2.1.json' : 'errors/error-catalog.json';
  const cat24 = readJson(join(c24, CAT24_FILE));
  if (!metaOk(cat24['x-sdd-metadata'])) die('024/errors/error-catalog.json: x-sdd-metadata inválido');
  onlyApproved('024/errors/error-catalog.json', cat24['x-sdd-metadata']);
  if (!Array.isArray(cat24.errors) || cat24.errors.length === 0) die('024/errors/error-catalog.json: "errors" debe ser una lista no vacía');
  for (const entry of cat24.errors) {
    if (typeof entry.code !== 'string' || !CODE_SHAPE.test(entry.code)) die(`024: código de error con forma inválida: ${String(entry.code)}`);
    if (!Number.isInteger(entry.http_status) || typeof entry.title !== 'string' || entry.title === '' || typeof entry.detailTemplate !== 'string' || entry.detailTemplate === '') die(`${entry.code}: se exige http_status entero, title y detailTemplate no vacíos`);
    if (!Array.isArray(entry.traceability) || entry.traceability.length === 0) die(`${entry.code}: traceability vacía`);
    add(entry.code, normalizeEntry(entry), `${c24}/${CAT24_FILE}`);
    own24 += 1;
  }
}
mkdirSync(join(stage, 'errors'), { recursive: true });
writeFileSync(join(stage, 'errors/error-catalog.json'), JSON.stringify({ title: 'ArgosDeterministicErrorCatalogMerged023', 'x-sdd-metadata': { version: meta23e.version, status: 'APPROVED', traceability: ['REQ-AUT23-009'] }, errors: union }, null, 2));

// Esquemas: solo los de la 004 (ProblemDetails/common); la 023 no define esquemas JSON propios. Máquinas: ninguna.
mkdirSync(join(stage, 'schemas'), { recursive: true });
cpSync(join(c4, 'schemas'), join(stage, 'schemas'), { recursive: true });
mkdirSync(join(stage, 'state-machines'), { recursive: true });

// OpenAPI APPROVED de la 023: auth-registration 0.4.0, ai-assistant 0.5.1 (T3824; reemplaza a getAssistantStatus de 0.1.0 y supera a 0.5.0, que no se compila) y admin-parameters 1.14.0 (T3532); Bloque F (orden de Neo 2026-12-11): email-invitations 0.1.1 (reemplaza a 0.1.0, que no se compila) y admin-parameters 1.15.4 (4 claves de invitaciones).
mkdirSync(join(stage, 'openapi'), { recursive: true });
// Modo REEMPLAZA (T3579/T3825-T3827): un archivo marcado en REPLACES23 sustituye las rutas, operationId y componentes ya fusionados por una versión anterior (auth-registration 0.5.0 sobre 0.4.0, admin-governance 0.4.1 sobre 0.4.0, admin-users 0.1.2 sobre 0.1.0/0.1.1; 0.4.1 y 0.1.2 son documentos completos, así que las versiones previas de admin no se listan y solo auth-registration 0.5.0 pisa de verdad /auth/login de 0.4.0). Los 4xx genéricos de /admin sin código de catálogo son válidos (contrato APPROVED). Fuera de ese conjunto, una ruta u operationId repetido sigue deteniendo la compilación.
const FILES24 = ['openapi/admin-users-0.2.0.openapi.yaml', 'openapi/admin-usage-stats-0.1.0.openapi.yaml', 'openapi/account-credentials-0.1.1.openapi.yaml', 'openapi/email-transactional-0.1.5.openapi.yaml', 'openapi/auth-registration-status-0.1.0.openapi.yaml'];
const FILES23 = feature === '024' ? FILES24 : ['openapi/auth-registration-0.1.0.openapi.yaml', 'openapi/auth-registration-0.5.0.openapi.yaml', 'openapi/ai-assistant-0.5.3.openapi.yaml', 'openapi/admin-parameters-1.14.0.openapi.yaml', 'openapi/admin-parameters-1.15.0.openapi.yaml', 'openapi/admin-governance-0.4.1.openapi.yaml', 'openapi/admin-users-0.1.3.openapi.yaml', 'openapi/email-invitations-0.1.1.openapi.yaml', 'openapi/admin-parameters-1.15.4.openapi.yaml', 'openapi/email-invitations-0.1.2.openapi.yaml', 'openapi/admin-parameters-1.15.5.openapi.yaml', 'openapi/admin-registrations-1.8.1.openapi.yaml', 'openapi/auth-password-reset-0.1.0.openapi.yaml', 'openapi/auth-registration-0.6.0.openapi.yaml', 'openapi/email-transactional-0.1.4.openapi.yaml', 'openapi/email-provider-webhooks-0.1.0.openapi.yaml', 'openapi/email-subscriptions-0.1.0.openapi.yaml', 'openapi/notification-email-preferences-0.1.0.openapi.yaml', 'openapi/emergency-finder-contact-0.2.1.openapi.yaml', 'openapi/admin-parameters-1.16.0.openapi.yaml', 'openapi/admin-novedades-notice-0.1.0.openapi.yaml', 'openapi/account-email-verification-0.1.0.openapi.yaml'];
const REPLACES23 = new Set(['openapi/auth-registration-0.6.0.openapi.yaml', 'openapi/auth-registration-0.5.0.openapi.yaml', 'openapi/admin-parameters-1.15.0.openapi.yaml', 'openapi/admin-governance-0.4.1.openapi.yaml', 'openapi/admin-users-0.1.3.openapi.yaml']);
const routeOps = {};
const opIds = new Set();
const targets = new Set();
let errorResponses = 0;
const refTargets = (node, out) => {
  if (Array.isArray(node)) node.forEach((n) => refTargets(n, out));
  else if (node !== null && typeof node === 'object') {
    if (typeof node.$ref === 'string' && node.$ref.startsWith(SCHEMA_BASE)) out.add(node.$ref.slice(SCHEMA_BASE.length));
    for (const v of Object.values(node)) refTargets(v, out);
  }
};
const merged = { openapi: undefined, paths: {}, components: { schemas: {}, securitySchemes: {}, parameters: {}, responses: {} } };
const traceability = new Set();
let baseVersion;
for (const FILE of FILES23) {
  const raw = readFileSync(join(feature === '024' ? c24 : c23, FILE), 'utf8');
  if (!/x-sdd-metadata:/.test(raw) || !/traceability: \[/.test(raw)) die(`${FILE}: sin x-sdd-metadata ni traceability`);
  let api;
  try {
    api = parseYaml(raw);
  } catch (e) {
    die(`${FILE} mal formado: ${e.message}`);
  }
  const meta = api.info?.['x-sdd-metadata'];
  if (!metaOk(meta)) die(`${FILE}: x-sdd-metadata inválido`);
  onlyApproved(FILE, meta);
  if (api.info.version !== meta.version) die(`${FILE}: info.version (${api.info.version}) difiere de x-sdd-metadata.version (${meta.version})`);
  baseVersion ??= meta.version;
  for (const id of meta.traceability) traceability.add(id);
  const replaces = feature === '023' && REPLACES23.has(FILE);
  for (const [route, item] of Object.entries(api.paths ?? {})) {
    if (replaces && route in merged.paths) {
      for (const id of routeOps[route] ?? []) opIds.delete(id);
      delete merged.paths[route];
    }
    routeOps[route] = [];
    for (const [method, op] of Object.entries(item)) {
      if (typeof op !== 'object' || op === null || Array.isArray(op) || !op.responses) continue;
      if (op.operationId) {
        routeOps[route].push(op.operationId);
        if (opIds.has(op.operationId)) die(`operationId duplicado: ${op.operationId} (${FILE})`);
        opIds.add(op.operationId);
      }
      for (const [status, resp] of Object.entries(op.responses)) {
        if (!/^[45]\d\d$/.test(status)) continue;
        errorResponses += 1;
        const respDef = typeof resp.$ref === 'string' && resp.$ref.startsWith('#/components/responses/') ? (api.components?.responses?.[resp.$ref.slice('#/components/responses/'.length)] ?? resp) : resp;
        const description = String(respDef.description ?? '');
        const cited = description.match(/ERR-[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+/g) ?? [];
        if (cited.length === 0 && status !== '413' && !(feature === '024' && /^4\d\d$/.test(status) && description.trim() !== '') && !/ProblemDetails|uniforme/i.test(description) && !((route.startsWith('/admin/') || route === '/account/email/verification') && /^4\d\d$/.test(status) && description.trim() !== '')) die(`${method.toUpperCase()} ${route} ${status}: el error no cita un código ERR-* ni es ProblemDetails/uniforme`);
        for (const code of cited) if (!(code in union)) die(`${method.toUpperCase()} ${route} ${status}: cita ${code}, ausente del catálogo fusionado 004..023`);
      }
    }
    if (route in merged.paths) die(`ruta duplicada entre contratos de la 023: ${route} (${FILE})`);
    merged.paths[route] = item;
  }
  for (const section of ['schemas', 'securitySchemes', 'parameters', 'responses']) {
    for (const [name, def] of Object.entries(api.components?.[section] ?? {})) {
      // Una definición idéntica repetida (p. ej. sessionCookie) se acepta; una distinta con el mismo nombre detiene la compilación.
      if (!replaces && name in merged.components[section] && JSON.stringify(merged.components[section][name]) !== JSON.stringify(def)) die(`components.${section}.${name} difiere entre contratos de la 023 (${FILE})`);
      merged.components[section][name] = def;
    }
  }
  merged.openapi ??= api.openapi;
  merged.jsonSchemaDialect ??= api.jsonSchemaDialect;
  merged.servers ??= api.servers;
  merged.security ??= api.security;
  refTargets(api, targets);
}
for (const target of targets) {
  const [name, pointer = ''] = target.split('#');
  let cur = readJson(join(c4, 'schemas', name));
  for (const seg of pointer.split('/').filter(Boolean)) cur = cur?.[seg];
  if (cur === undefined) die(`$ref no resoluble ${SCHEMA_BASE}${target}`);
}
merged.info = { title: feature === '024' ? 'Argos API - contratos de la feature 024 (admin-users 0.2.0, admin-usage-stats 0.1.0, account-credentials 0.1.0, email-transactional 0.1.5, auth-registration-status 0.1.0)' : 'Argos API - contratos de la feature 023 (auth-registration 0.5.0, ai-assistant 0.5.1, admin-parameters 1.15.0, admin-governance 0.4.1, admin-users 0.1.2, email-invitations 0.1.2, admin-parameters 1.15.5, admin-registrations 1.8.1, auth-password-reset 0.1.0)', version: baseVersion, 'x-sdd-metadata': { version: baseVersion, status: 'APPROVED', traceability: [...traceability] } };
merged.components.parameters.CsrfHeader ??= { name: 'X-Argos-Request', in: 'header', required: true, description: 'Marca anti-CSRF común a todas las features.', schema: { type: 'string', const: '1' } };
writeFileSync(join(stage, `openapi/feature-${feature}.openapi.yaml`), stringifyYaml(JSON.parse(JSON.stringify(merged).replaceAll(SCHEMA_BASE, '../schemas/'))));
console.log(`[SDD Contract Compiler] Catálogos fusionados 004..022: ${Object.keys(union).length - own23 - own24} + ${own23} (023) + ${own24} (024) = ${Object.keys(union).length} códigos; ${errorResponses} respuestas de error del OpenAPI 023 validadas`);
JS
  if [[ "$FEATURE" == "024" ]]; then OUT_SUB="v47"; else OUT_SUB="v46"; fi
  echo "[SDD Contract Compiler] Regenerando $OUT_DIR/$OUT_SUB (feature $FEATURE)..."
  node scripts/codegen.mjs --contracts "$STAGE_DIR" --out "${OUT_DIR%/}/$OUT_SUB"
  if [[ -n "$(git diff --stat -- src/generated/api 2>/dev/null)" ]]; then
    echo "[ERROR] La compilación de la $FEATURE modificó src/generated/api (INV-ARCH-003)" >&2
    exit 1
  fi
  echo "[SDD Contract Compiler] git diff --stat -- src/generated/api vacío: OK"
  exit 0
fi


CODEGEN_ARGS=( --contracts "$CONTRACTS_DIR")
if [[ -n "$OUT_DIR" ]]; then
  CODEGEN_ARGS+=(--out "$OUT_DIR")
  echo "[SDD Contract Compiler] Regenerando en $OUT_DIR..."
else
  echo "[SDD Contract Compiler] Regenerando src/generated/..."
fi
# 001 y 002 regeneran la raíz del destino: se apartan los directorios que compilan otras features y se restauran después.
TARGET_DIR="${OUT_DIR:-src/generated}"
KEEP_DIR="$(mktemp -d)"
trap 'rm -rf "$KEEP_DIR"' EXIT
for foreign in ops catalogs v31 v33 v34 v35 v36 v37 v38 v39 v40 v41 v42 v43 v44 v45 v46 v47; do
  if [[ -d "$TARGET_DIR/$foreign" ]]; then
    mv "$TARGET_DIR/$foreign" "$KEEP_DIR/$foreign"
  fi
done
restore_foreign() {
  mkdir -p "$TARGET_DIR"
  for foreign in ops catalogs v31 v33 v34 v35 v36 v37 v38 v39 v40 v41 v42 v43 v44 v45 v46 v47; do
    if [[ -d "$KEEP_DIR/$foreign" ]]; then
      rm -rf "${TARGET_DIR:?}/$foreign"
      mv "$KEEP_DIR/$foreign" "$TARGET_DIR/$foreign"
    fi
  done
}
if ! node scripts/codegen.mjs "${CODEGEN_ARGS[@]}"; then
  restore_foreign
  exit 1
fi
restore_foreign
