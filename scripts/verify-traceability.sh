#!/usr/bin/env bash
# Compuerta de trazabilidad (Lineage IDs) y pureza de capas.
# Constitución, principio II (INV-ARCH-001, INV-ARCH-002, INV-ARCH-006), principio III (IDs vigentes y retirados)
# y principio IV (compuerta por tarea).
#
# Uso:
#   bash scripts/verify-traceability.sh              compuerta final: todos los IDs vigentes
#   bash scripts/verify-traceability.sh --task T###  compuerta por tarea: IDs citados en la línea "- [ ] T### ..." de tasks.md
#   bash scripts/verify-traceability.sh --feature NNN [--task T###]  feature a verificar (001 por defecto; 002 lee specs/002-*)
#
# Un ID cuenta como trazado solo si aparece en un @implements de src/ fuera de src/generated/
# y en el título de un it/test de tests/. Los comentarios sueltos y los títulos de describe no cuentan.
# En la compuerta por tarea se listan todos los archivos que declaran cada ID (primera línea de cada archivo);
# basta con que aparezca en al menos uno de src/ y en al menos uno de tests/.
# IDs vigentes = spec + contracts/ de la feature (REQ/INV/STATE) + constitución, principios II y III + códigos de
# error-catalog.json, menos los retirados del principio III.
# Feature 002 (T204): spec, contratos y tasks.md de specs/002-*; los IDs admiten dígitos en el segmento (REQ-AUTH2-001);
# quedan fuera de los vigentes los que la tabla «Trazabilidad con la Feature 001» marca como reemplazados o absorbidos
# y los retirados de la constitución; los rangos del principio III (001) no se toman hasta la enmienda 3.2.0.
# Feature 004 (T514): como la 003, reconoce además NFR y SC; sus IDs propios son REQ-(ESP|RAZ|FRM|MDC|SIN|BOR|LOG|PET4|GCS|ARC|AVA|ALB|IMP),
# INV-(RAZ|SIN|REG|LOG|PET4|GCS|ARC|AVA|ALB), NFR-ALM y SC-CAT/SC-ALM; en la compuerta por tarea expande los rangos de IDs
# escritos como `SC-CAT-016..021` (O-1 de /mouse); los IDs propios de la 003 citados en su spec no se le exigen; la evidencia de
# código es informativa (SDD_STRICT_EVIDENCE=1 la vuelve bloqueante) y se exige spec→tasks.md 1:1 de los IDs propios.
# Feature 005 (T709): como la 004, reconoce NFR y SC y rangos `SC-005-001..006`; admite el segmento numérico `005` (INV-005-001,
# NFR-005-001, SC-005-001); sus IDs propios son REQ-(ALB5|CAN|CLI5|PRM|SUM|VET), INV-005, NFR-005, SC-005 y STATE-SHARE; exige
# spec→tasks.md 1:1 de los IDs propios y la evidencia de código es BLOQUEANTE (src/ con @implements y título it/test): sin
# src/ ni tests/ de la 005 la compuerta final falla, es lo esperado hasta implementar. Los IDs de 003 y 004 que su spec cita
# (p. ej. REQ-CLD-007, REQ-SIN-003) se exigen como cualquier otro: los cubren T764a y T779a con sus títulos, sin excepciones.
# Feature 006 (T802, N2-08): como la 005, reconoce NFR y SC, rangos `SC-ESC6-001..103` (sin tope fijo en código: el patrón es de tres dígitos; enmienda N2-13 para `gemini-api`) y el segmento alfanumérico `ESC6`, y suma el
# prefijo EDGE; sus IDs propios son REQ|INV|NFR|SC|EDGE-ESC6-NNN, STATE-SCENE-NNN y ERR-SCENE-*. Exige spec→tasks.md 1:1 de los IDs
# propios (incluidos los códigos del catálogo incremental) y que toda tarea consultada con --task cite al menos un ID. Los IDs de
# 002..005 que su spec cita se aceptan en la compuerta por tarea. La evidencia de código es INFORMATIVA hasta implementar la feature
# (SDD_STRICT_EVIDENCE=1 la vuelve bloqueante, compuerta de cierre), de modo que sobre el paquete DRAFT sale con 0.
# Feature 010: mismo patrón que la 006 (prefijos NFR/SC/EDGE, rangos y segmento numérico `010` o alfanumérico `TIP10|EDG10|LEG10|MEN10|ACE10`);
# sus IDs propios son REQ|INV|NFR|EDGE-(TIP10|EDG10|LEG10|MEN10|ACE10|010)-NNN y SC-010-NNN. Las decisiones `D10-NN` NO son REQ: no
# casan con el patrón de IDs y no exigen evidencia de código. Evidencia de código INFORMATIVA hasta implementar (SDD_STRICT_EVIDENCE=1 la vuelve bloqueante).
# Feature 012 (T1609): igual que la 011 con sus prefijos (ver OWNED_012); exige contracts/errors/error-catalog.json.
# Feature 013 (T1801, decisión de Neo 2026-11-28, opción b): feature sin cambios de contrato (contracts/README.md); queda EXENTA del
# catálogo de errores propio (contracts/errors/error-catalog.json), que no se crea ni se exige; exención acotada a 013 y 014 (NO_OWN_CATALOG).
# Feature 013 reutiliza la rama de la 006 (evidencia de código informativa hasta implementar) con OWNED_013.
# Feature 016 (T2201): igual que la 015 con sus prefijos (ver OWNED_016); exige contracts/errors/error-catalog.json.
# Feature 017 (T2301): igual que la 013/014 con OWNED_017; T2401 levanta NO_OWN_CATALOG solo para el bloque A2 (catálogo 0.1.0 DRAFT obligatorio, 5 códigos ERR-SCENE-*); evidencia de código informativa hasta el cierre (SDD_STRICT_EVIDENCE=1 solo en el cierre). Exclusión acotada (EXCLUDED_BY_DECISION, Neo Nivel 2, 2026-12-01): solo NFR-017-001 y SC-017-011 (procesos [GOV] sin ancla en src/), igual que 015/016.
# Feature 020 (T2705): igual que la 017 con OWNED_020 (REQ-(UXM20|RSP20|QRF20|MED20|LOC20|CLI20|VER20)-NNN, (NFR|EDGE|SC|INV)-020-NNN) y catálogo propio de 1 código (ERR-SCENE-NO-PETS, T2709); el catálogo de 020 es una lista (`errors[].code`), los demás son mapas: se aceptan ambas formas. Evidencia de código informativa hasta el cierre (SDD_STRICT_EVIDENCE=1 solo en el cierre). Exclusión cerrada de 12 IDs de proceso por decisión de Neo (2026-12-03).
# Feature 011: mismo patrón que la 006/010 (prefijos NFR/SC/EDGE, rangos y segmento numérico `011` o alfanumérico `ADM11|HOG11|IA11|VET11|ALB11|PRF11`);
# sus IDs propios son REQ|INV-(ADM11|HOG11|IA11|VET11|ALB11|PRF11)-NNN, (NFR|EDGE|SC)-011-NNN, STATE-ADM11-NNN y ERR-(ADM11|HOG11|IA11|VET11|ALB11|PRF11)-*.
# Las decisiones `D11-NN` NO son REQ. Evidencia de código INFORMATIVA hasta implementar (SDD_STRICT_EVIDENCE=1 la vuelve bloqueante).
# IDs retirados: fallan la compuerta final; en la compuerta por tarea se avisan (RETIRED WARN) sin fallar.
#
# Salida: 0 = cumple; 1 = incumple; 2 = uso inválido o fuente ausente.
set -euo pipefail

TASK_ID=""
FEATURE="001"
while [[ $# -gt 0 ]]; do
  case "$1" in
    --feature)
      if [[ $# -lt 2 || ! "$2" =~ ^[0-9]{3}$ ]]; then
        echo "[SDD Traceability Gate] Uso: --feature NNN (tres dígitos, p. ej. 001 a 006, 009, 010, 011, 012, 013, 014, 015, 016, 017, 018, 019, 020, 021, 022, 023 o 024)" >&2
        exit 2
      fi
      FEATURE="$2"
      shift 2
      ;;
    --task)
      if [[ $# -lt 2 || ! "$2" =~ ^T[0-9]{3,4}[a-z]?$ ]]; then
        echo "[SDD Traceability Gate] Uso: --task T### o T#### (o T###a)" >&2
        exit 2
      fi
      TASK_ID="$2"
      shift 2
      ;;
    *)
      echo "[SDD Traceability Gate] Argumento desconocido: $1" >&2
      exit 2
      ;;
  esac
done

FEATURE_DIR=""
for candidate in specs/"$FEATURE"-*/; do
  if [[ -d "$candidate" ]]; then
    FEATURE_DIR="${candidate%/}"
    break
  fi
done
if [[ -z "$FEATURE_DIR" ]]; then
  echo "[SDD Traceability Gate] Feature desconocida: $FEATURE (no existe specs/$FEATURE-*/)" >&2
  exit 2
fi

export SDD_TASK_ID="$TASK_ID"
export SDD_FEATURE="$FEATURE"
export SDD_FEATURE_DIR="$FEATURE_DIR"
exec node --input-type=module - <<'JS'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const feature = process.env.SDD_FEATURE ?? '001';
const featureDir = process.env.SDD_FEATURE_DIR ?? 'specs/001-pet-health-tracker';
const SPEC = `${featureDir}/spec.md`;
const CONSTITUTION = '.specify/memory/constitution.md';
const TASKS = `${featureDir}/tasks.md`;
const CONTRACTS = `${featureDir}/contracts`;
const CATALOG = `${featureDir}/contracts/errors/error-catalog.json`;
// 013 (T1801): sin catálogo de errores propio (no hay cambios de contrato); exención acotada a 013 y 014 (T1900); la 015 sí tiene catálogo propio.
// 017 (T2401, Q17-A2-07 = A, AD-17-22): la exención se levanta SOLO para el bloque A2; el catálogo 0.1.0 DRAFT de 017 es obligatorio.
// 022 (T3201): sin catálogo propio hasta que existan contratos firmados; evidencia informativa hasta el cierre.
const NO_OWN_CATALOG = feature === '013' || feature === '014' || feature === '018' || feature === '019' || feature === '021' || feature === '022';
// 018 (D-1, Neo Nivel 2, Logos iter 124): feature sin contratos declarados; el directorio contracts/ es OPCIONAL (solo se exige si existe).
// 019 (T2604): igual que 018 (sin contratos ni catálogo propios; evidencia de código informativa hasta el cierre).
// 021 (T2910): 0 contratos nuevos (NFR-021-005); contracts/ opcional y sin catálogo propio, como 018/019.
// 022 (T3201): contratos DRAFT planificados (contracts/README.md); contracts/ opcional hasta que existan YAML firmados.
const CONTRACTS_OPTIONAL = feature === '018' || feature === '019' || feature === '021' || feature === '022' || feature === '023' || feature === '024';
const CODE_EXT = /\.(?:ts|tsx|js|jsx|mjs|cjs)$/;
// Feature 003 (T406): además de REQ/INV/STATE, reconoce los prefijos NFR-CLD y SC-CLD (y REQ-CLD/PG/IAC/CICD/SEC, ya cubiertos).
// 001 y 002 conservan el patrón original para no cambiar sus IDs exigidos.
const CLOUD = feature === '003';
// Feature 004 (T514): prefijos NFR/SC y rangos; sus IDs propios y los de la 003 (que su spec solo cita) se distinguen aquí.
const FEAT4 = feature === '004';
// Feature 005 (T709): ver cabecera. No relaja nada de 001..004; solo añade reconocimiento de prefijos propios.
const FEAT5 = feature === '005';
// Feature 006 (T802): ver cabecera. Solo añade reconocimiento de prefijos propios (EDGE) y la rama de 1:1; 001..005 no cambian.
// Feature 010 y 011: reutilizan la rama de la 006 (patrón de IDs con EDGE/SC/rangos, 1:1 spec→tasks, evidencia informativa) con sus propios IDs.
const FEAT10 = feature === '010';
const FEAT11 = feature === '011';
const FEAT12 = feature === '012';
const FEAT13 = feature === '013';
const FEAT14 = feature === '014';
const FEAT15 = feature === '015';
const FEAT16 = feature === '016';
// Feature 017 (T2301): sin catálogo ni contratos propios (Q17-01..05 = A, catálogo exento por Neo); reutiliza la rama FEAT6 con evidencia informativa hasta el cierre.
const FEAT17 = feature === '017';
// Feature 018 (D-1): sin catálogo ni contratos propios; reutiliza la rama FEAT6 con OWNED_018 y evidencia informativa hasta el cierre.
const FEAT18 = feature === '018';
// Feature 019 (T2604): reutiliza la rama FEAT6 con OWNED_019; sin exclusiones por decisión hasta que Neo/oracle fije la lista cerrada de IDs de proceso.
const FEAT19 = feature === '019';
// Feature 020 (T2705): reutiliza la rama FEAT6 con OWNED_020 y catálogo propio de 1 código; evidencia de código informativa hasta el cierre.
const FEAT20 = feature === '020';
// Feature 021 (T2910): reutiliza la rama FEAT6 con OWNED_021; sin catálogo ni contratos; evidencia de código informativa hasta el cierre (SDD_STRICT_EVIDENCE=1 en T3001).
const FEAT21 = feature === '021';
// Feature 022 (T3201): reutiliza la rama FEAT6 con OWNED_022; sin catálogo propio hasta contratos firmados.
const FEAT22 = feature === '022';
// Feature 023 (T3502): reutiliza la rama FEAT6 con OWNED_023; catálogo propio (contracts/errors/error-catalog.json) cuando exista; evidencia de código informativa hasta el cierre (SDD_STRICT_EVIDENCE=1 solo en el cierre).
const FEAT23 = feature === '023';
// Feature 024 (T3901): reutiliza la rama FEAT6 con OWNED_024; catálogo propio (contracts/errors/error-catalog.json); evidencia de código informativa hasta el cierre (SDD_STRICT_EVIDENCE=1 solo en el cierre).
const FEAT24 = feature === '024';
const FEAT6 = feature === '006' || FEAT10 || FEAT11 || FEAT12 || FEAT13 || FEAT14 || FEAT15 || FEAT16 || FEAT17 || FEAT18 || FEAT19 || FEAT20 || FEAT21 || FEAT22 || FEAT23 || FEAT24;
const OWNED_011 =
  /^(?:(?:REQ|INV)-(?:ADM11|HOG11|IA11|VET11|ALB11|PRF11)|(?:NFR|EDGE|SC)-011|STATE-ADM11)-\d{3}$|^ERR-(?:ADM11|HOG11|IA11|VET11|ALB11|PRF11)-[A-Z0-9]+(?:-[A-Z0-9]+)*$/;
// Feature 012 (T1609): mismo patrón que la 011; IDs propios REQ|INV-(OWN12|CAR12|QR12|CHP12|VET12)-NNN, (NFR|EDGE|SC)-012-NNN,
// STATE-(CHIPCLAIM12|OWNAPR12|COOWN12)-NNN y ERR-(OWN12|CAR12|QR12|CHP12|VET12)-*.
const OWNED_012 =
  /^(?:(?:REQ|INV)-(?:OWN12|CAR12|QR12|CHP12|VET12)|(?:NFR|EDGE|SC)-012|STATE-(?:CHIPCLAIM12|OWNAPR12|COOWN12))-\d{3}$|^ERR-(?:OWN12|CAR12|QR12|CHP12|VET12)-[A-Z0-9]+(?:-[A-Z0-9]+)*$/;
// Feature 013 (T1801): IDs propios REQ|INV-(LEG13|ADM13|TIP13|NAV13)-NNN y (NFR|EDGE|SC)-013-NNN; sin ERR-* (no hay catálogo propio).
const OWNED_013 = /^(?:(?:REQ|INV)-(?:LEG13|ADM13|TIP13|NAV13)|(?:NFR|EDGE|SC)-013)-\d{3}$/;
// Feature 014 (T1900): IDs propios REQ|INV-(NAV14|REG14|CUI14|CON14)-NNN y (NFR|EDGE|SC)-014-NNN; sin ERR-*.
const OWNED_014 = /^(?:(?:REQ|INV)-(?:NAV14|REG14|CUI14|CON14)|(?:NFR|EDGE|SC)-014)-\d{3}$/;
// Feature 015 (T2001): IDs propios REQ|INV-(SES15|QR15|INV15|CUI15|ENL15|ADM15|PUB15)-NNN, (NFR|EDGE|SC)-015-NNN,
// STATE-(CARELINK15|ADMSOLO15)-NNN y ERR-(SES15|INV15|ENL15|ADM15|PUB15)-* del catálogo propio.
const OWNED_015 =
  /^(?:(?:REQ|INV)-(?:SES15|QR15|INV15|CUI15|ENL15|ADM15|PUB15)|(?:NFR|EDGE|SC)-015|STATE-(?:CARELINK15|ADMSOLO15))-\d{3}$|^ERR-(?:SES15|INV15|ENL15|ADM15|PUB15)-[A-Z0-9]+(?:-[A-Z0-9]+)*$/;
// Feature 016 (T2201): IDs propios REQ|INV-(NOT16|EMI16|PRE16|RET16|SOL16)-NNN, (NFR|EDGE|SC)-016-NNN, STATE-NOTIF16-NNN y
// ERR-(NOT16|PRE16)-* del catálogo propio.
const OWNED_016 =
  /^(?:(?:REQ|INV)-(?:NOT16|EMI16|PRE16|RET16|SOL16)|(?:NFR|EDGE|SC)-016|STATE-NOTIF16)-\d{3}$|^ERR-(?:NOT16|PRE16)-[A-Z0-9]+(?:-[A-Z0-9]+)*$/;
const OWNED_010 = /^(?:(?:REQ|INV|NFR)-(?:TIP10|EDG10|LEG10|MEN10|ACE10)|(?:EDGE|SC)-010)-\d{3}$/;
const OWNED_006 = /^(?:(?:REQ|INV|NFR|SC|EDGE)-ESC6-\d{3}|STATE-SCENE-\d{3}|ERR-SCENE-[A-Z0-9]+(?:-[A-Z0-9]+)*)$/;
const OWNED_005 =
  /^(?:REQ-(?:ALB5|CAN|CLI5|PRM|SUM|VET)|INV-005|NFR-005|SC-005|STATE-SHARE)-\d{3}$/;
const OWNED_004 =
  /^(?:REQ-(?:ALB|ARC|AVA|BOR|ESP|FRM|GCS|IMP|LOG|MDC|PET4|RAZ|SIN)|INV-(?:ALB|ARC|AVA|GCS|LOG|PET4|RAZ|REG|SIN)|NFR-ALM|SC-(?:CAT|ALM))-\d{3}$/;
// IDs propios de la 003. La constitución 3.3.0 (principio II) los cita, pero no son exigibles a la 001 ni a la 002.
const OWNED_003 = /^(?:REQ-(?:CLD|PG|IAC|CICD|SEC)|NFR-CLD|SC-CLD)-\d{3}$/;
// Feature 017 (T2301): IDs propios REQ|INV-(BUG17|TAB17|MPT17|PAR17|MED17|UXC17|PRF17|CUI17|OPS17)-NNN y (NFR|EDGE|SC)-017-NNN.
// T2401 (Q17-A2-07 = A, AD-17-22): el catálogo A2 (errors/error-catalog.json) aporta 5 códigos propios ERR-SCENE-* por causa de bloqueo, exigidos 1:1 en tasks.md.
// Feature 018 (D-1): IDs propios REQ-(COV18|IAC18|SEC18)-NNN y (NFR|EDGE|SC)-018-NNN; sin ERR-* (sin catálogo propio).
// Feature 020 (T2705): IDs propios REQ-(UXM20|RSP20|QRF20|MED20|LOC20|CLI20|VER20)-NNN, (NFR|EDGE|SC|INV)-020-NNN y ERR-SCENE-NO-PETS (catálogo propio, 1 código).
const OWNED_020 = /^(?:REQ-(?:UXM20|RSP20|QRF20|MED20|LOC20|CLI20|VER20)|(?:NFR|EDGE|SC|INV)-020)-\d{3}$|^ERR-SCENE-NO-PETS$/;
// Feature 021 (T2910; delta T3006): IDs propios REQ-(CUI21|CAD21|FOT21|SAN21|DEU21|VER21|UXM21|PER21|ADM21|PRF21|REG21|CIC21|BUG21)-NNN y (NFR|EDGE|SC|INV)-021-NNN.
const OWNED_021 = /^(?:REQ-(?:CUI21|CAD21|FOT21|SAN21|DEU21|VER21|UXM21|PER21|ADM21|PRF21|REG21|CIC21|BUG21)|(?:NFR|EDGE|SC|INV)-021)-\d{3}$/;
// Feature 022 (T3201): IDs propios REQ-(BUG22|FOT22|PUL22|MAN22|IAD22|SUG22|VET22|VER22)-NNN y (NFR|EDGE|SC|INV)-022-NNN.
const OWNED_022 = /^(?:REQ-(?:BUG22|FOT22|PUL22|MAN22|IAD22|SUG22|VET22|VER22)|(?:NFR|EDGE|SC|INV)-022)-\d{3}$/;
// Feature 023 (T3502): IDs propios REQ-(AUT23|CUP23|USR23|ADM23|UXP23|INV23|QRC23|CAR23|FOT23|NOV23|SUG23)-NNN, (NFR|EDGE|SC|INV)-023-NNN y ERR-<prefijo 23>-* del catálogo propio.
const OWNED_023 = /^(?:REQ-(?:AUT23|CUP23|USR23|ADM23|UXP23|INV23|QRC23|CAR23|FOT23|NOV23|SUG23)|(?:NFR|EDGE|SC|INV)-023)-\d{3}$|^ERR-(?:AUT23|CUP23|USR23|ADM23|UXP23|INV23|QRC23|CAR23|FOT23|NOV23|SUG23)-[A-Z0-9]+(?:-[A-Z0-9]+)*$/;
// Feature 024 (T3901): IDs propios REQ-(CTA24|USR24|ACC24|CRD24|OAU24|PAR24|UXC24|UXS24|ABO24|NAV24|NOV24|CAR24|EST24|COS24|SEC24)-NNN, (NFR|EDGE|SC|INV)-024-NNN y ERR-<prefijo 24>-* del catálogo propio.
const OWNED_024 = /^(?:REQ-(?:CTA24|USR24|ACC24|CRD24|OAU24|PAR24|UXC24|UXS24|ABO24|NAV24|NOV24|CAR24|EST24|COS24|SEC24)|(?:NFR|EDGE|SC|INV)-024)-\d{3}$|^ERR-(?:CTA24|USR24|ACC24|CRD24|OAU24|PAR24|UXC24|UXS24|ABO24|NAV24|NOV24|CAR24|EST24|COS24|SEC24)-[A-Z0-9]+(?:-[A-Z0-9]+)*$/;
const OWNED_019 = /^(?:REQ-(?:VIS19|BRA19|MAS19|ACC19|PUB19|SEC19|ADM19|VER19)|(?:NFR|EDGE|SC)-019)-\d{3}$/;
const OWNED_018 = /^(?:REQ-(?:COV18|IAC18|SEC18)|(?:NFR|EDGE|SC)-018)-\d{3}$/;
const OWNED_017 =
  /^(?:(?:REQ|INV)-(?:BUG17|TAB17|MPT17|PAR17|MED17|UXC17|PRF17|CUI17|OPS17)|(?:NFR|EDGE|SC)-017)-\d{3}$|^ERR-SCENE-(?:SPEND-CAP-REACHED|COOLDOWN-ACTIVE|FAILED-LIMIT|CLOSED-LIMIT|ACTOR-LIMIT)$/;
const NUM_ID = FEAT6
  ? /\b(?:REQ|INV|STATE|NFR|SC|EDGE)-(?:[A-Z][A-Z0-9]*|\d{3})(?:-[A-Z][A-Z0-9]*)*-\d{3}\b/g
  : FEAT5
  ? /\b(?:REQ|INV|STATE|NFR|SC)-(?:[A-Z][A-Z0-9]*|\d{3})(?:-[A-Z][A-Z0-9]*)*-\d{3}\b/g
  : CLOUD || FEAT4
  ? /\b(?:REQ|INV|STATE|NFR|SC)-[A-Z][A-Z0-9]*(?:-[A-Z][A-Z0-9]*)*-\d{3}\b/g
  : /\b(?:REQ|INV|STATE)-[A-Z][A-Z0-9]*(?:-[A-Z][A-Z0-9]*)*-\d{3}\b/g;
const ERR_ID = /\bERR-[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+\b/g;
// 011 (T1524): ERR_ID admite dígitos tras la primera letra del primer segmento (T2102, 015: ERR-ADM15-*); ERR_ID_011/012 conservan prefijos propios y este patrón solo se usa en la rama 1:1 de la 011 (OWNED_011 ya declara esos prefijos).
const ERR_ID_011 = /\bERR-(?:ADM11|HOG11|IA11|VET11|ALB11|PRF11)(?:-[A-Z0-9]+)+\b/g;
const ERR_ID_012 = /\bERR-(?:OWN12|CAR12|QR12|CHP12|VET12)(?:-[A-Z0-9]+)+\b/g;
const ERR_ID_015 = /\bERR-(?:SES15|INV15|ENL15|ADM15|PUB15)(?:-[A-Z0-9]+)+\b/g;
const ERR_ID_016 = /\bERR-(?:NOT16|PRE16)(?:-[A-Z0-9]+)+\b/g;
const taskId = process.env.SDD_TASK_ID ?? '';

const out = (line) => console.log(line);
const err = (line) => console.error(line);
const usage = (message) => {
  err(`[SDD Traceability Gate] ${message}`);
  process.exit(2);
};

// La 003 no tiene catálogo propio de errores: reutiliza el de la 002 (contracts/README.md); su catálogo es opcional.
for (const path of CONTRACTS_OPTIONAL ? [SPEC, CONSTITUTION, TASKS] : CLOUD ? [SPEC, CONSTITUTION, TASKS, CONTRACTS] : NO_OWN_CATALOG ? [SPEC, CONSTITUTION, TASKS, CONTRACTS] : [SPEC, CONSTITUTION, TASKS, CONTRACTS, CATALOG]) {
  if (!existsSync(path)) usage(`Fuente ausente: ${path}`);
}

// Feature 004: `SC-CAT-016..021` equivale a SC-CAT-016, SC-CAT-017, ..., SC-CAT-021 (solo en 004; 001..003 no cambian).
const RANGE = FEAT6
  ? /\b((?:REQ|INV|STATE|NFR|SC|EDGE)-(?:[A-Z][A-Z0-9]*|\d{3})(?:-[A-Z][A-Z0-9]*)*-)(\d{3})\.\.(\d{3})\b/g
  : FEAT5
  ? /\b((?:REQ|INV|STATE|NFR|SC)-(?:[A-Z][A-Z0-9]*|\d{3})(?:-[A-Z][A-Z0-9]*)*-)(\d{3})\.\.(\d{3})\b/g
  : /\b((?:REQ|INV|STATE|NFR|SC)-[A-Z][A-Z0-9]*(?:-[A-Z][A-Z0-9]*)*-)(\d{3})\.\.(\d{3})\b/g;
const rangeIds = (text) => {
  const ids = [];
  if (!FEAT4 && !FEAT5 && !FEAT6) return ids;
  for (const m of text.matchAll(RANGE)) {
    for (let n = Number(m[2]); n <= Number(m[3]); n += 1) ids.push(`${m[1]}${String(n).padStart(3, '0')}`);
  }
  return ids;
};
const idsIn = (text) => [...(text.match(NUM_ID) ?? []), ...rangeIds(text), ...(text.match(ERR_ID) ?? [])];
const walk = (dir, skip = () => false) => {
  if (!existsSync(dir)) return [];
  const files = [];
  for (const entry of readdirSync(dir).sort()) {
    const full = join(dir, entry);
    if (skip(full)) continue;
    if (statSync(full).isDirectory()) files.push(...walk(full, skip));
    else files.push(full);
  }
  return files;
};
const lineOf = (text, index) => text.slice(0, index).split('\n').length;
const isCommentLine = (line) => /^\s*(?:\/\/|\/\*|\*)/.test(line);
// Cuerpo de un principio de la constitución: desde "### <romano>. " hasta el siguiente encabezado "###" o "##".
const section = (lines, roman) => {
  const start = lines.findIndex((l) => l.startsWith(`### ${roman}. `));
  if (start === -1) return [];
  const end = lines.findIndex((l, i) => i > start && (l.startsWith('### ') || l.startsWith('## ')));
  return lines.slice(start, end === -1 ? undefined : end);
};

// ---------------------------------------------------------------------------
// 1. IDs vigentes y retirados
// ---------------------------------------------------------------------------
const constitutionLines = readFileSync(CONSTITUTION, 'utf8').split('\n');
const retiredLine = constitutionLines.find((l) => l.includes('IDs retirados'));
if (!retiredLine) usage(`No se encontró la línea "IDs retirados" en ${CONSTITUTION} (principio III)`);
const retired = new Set(idsIn(retiredLine));

const candidates = new Set();
// La 004 solo cita los IDs de la 003 (REQ-CLD/PG/IAC/CICD/SEC, SC-CLD): no son exigibles a su compuerta.
const taken = (id) => !(FEAT4 && OWNED_003.test(id));
for (const id of readFileSync(SPEC, 'utf8').match(NUM_ID) ?? []) if (taken(id)) candidates.add(id);
for (const file of walk(CONTRACTS)) {
  for (const id of readFileSync(file, 'utf8').match(NUM_ID) ?? []) if (taken(id)) candidates.add(id);
}
for (const line of section(constitutionLines, 'II')) {
  for (const id of line.match(NUM_ID) ?? []) if (CLOUD || !OWNED_003.test(id)) candidates.add(id);
}
// Tabla «Trazabilidad con la Feature 001» de la spec (features posteriores): los IDs de la primera columna cuya
// segunda columna dice «Reemplazad...» o «...absorbid...» dejan de ser vigentes (siguen existiendo en la 001).
const superseded = new Set();
// En modo 001 la tabla se lee de la spec 002 y solo cuentan los 5 IDs sustituidos aprobados por Neo (D-A).
const SUPERSEDED_BY_002 = new Set(['REQ-AUTH-001', 'REQ-AUTH-002', 'INV-AUTH-002', 'INV-AUTH-004', 'REQ-HOUSE-002']);
const SPEC_002 = 'specs/002-plataforma-v21/spec.md';
if (feature !== '001' || existsSync(SPEC_002)) {
  const specLines = readFileSync(feature === '001' ? SPEC_002 : SPEC, 'utf8').split('\n');
  const head = specLines.findIndex((l) => /^#{2,4}\s+Trazabilidad con la Feature 001\b/.test(l));
  if (head !== -1) {
    for (const row of specLines.slice(head + 1)) {
      if (/^#{1,4}\s/.test(row)) break;
      const cells = row.split('|').map((c) => c.trim());
      if (cells.length < 4 || !/^(?:Reemplazad|.*absorbid)/i.test(cells[2])) continue;
      for (const id of cells[1].match(NUM_ID) ?? []) if (feature !== '001' || SUPERSEDED_BY_002.has(id)) superseded.add(id);
    }
  }
}

// Los rangos del principio III describen los IDs de la 001; la 002 los toma de su spec y de sus contratos (T204a).
for (const line of feature === '001' ? section(constitutionLines, 'III') : []) {
  if (line === retiredLine) continue;
  for (const id of line.match(NUM_ID) ?? []) candidates.add(id);
  for (const m of line.matchAll(/`((?:REQ|INV|STATE)-[A-Z]+(?:-[A-Z]+)*-)(\d{3})`\.\.`(\d{3})`/g)) {
    for (let n = Number(m[2]); n <= Number(m[3]); n += 1) candidates.add(`${m[1]}${String(n).padStart(3, '0')}`);
  }
}
let catalogCodes;
try {
  if ((CLOUD || NO_OWN_CATALOG) && !existsSync(CATALOG)) catalogCodes = [];
  else {
    // Mapa código→entrada (004..019) o lista de entradas con `code` (020, T2705).
    const catalogErrors = JSON.parse(readFileSync(CATALOG, 'utf8')).errors ?? {};
    catalogCodes = Array.isArray(catalogErrors) ? catalogErrors.map((entry) => entry.code).filter((code) => typeof code === 'string') : Object.keys(catalogErrors);
  }
} catch (e) {
  usage(`No se pudo leer ${CATALOG}: ${e.message}`);
}
// Errores que el catálogo de una feature posterior retira (x-sdd-metadata.removed) cuentan como retirados.
if (feature !== '001') {
  try {
    if (existsSync(CATALOG)) for (const code of JSON.parse(readFileSync(CATALOG, 'utf8'))['x-sdd-metadata']?.removed ?? []) retired.add(code);
  } catch {
    // el error de lectura ya se informó arriba
  }
}
for (const code of catalogCodes) candidates.add(code);
// IDs EXCLUIDOS de la compuerta por decision de producto o por condicion no disparada, con justificacion escrita (Logos 64, punto 4). No son
// «retirados» de la constitucion: siguen existiendo en la spec. Reactivar solo si la condicion se cumple (se quita la entrada y la compuerta los exige).
const EXCLUDED_BY_DECISION = new Map(
  feature === '007'
    ? [
        ['REQ-REG7-003', 'Opcion A descartada por Neo (M7-09): sin tarea por diseno; no se implementa ni se prueba.'],
        ['REQ-FEC7-006', 'Condicional a EDGE-007-018 / T1036: sin evidencia de fallo de keydown en WebKit/Android; reactivar solo si /seraph (T1060) detecta el fallo.'],
      ]
    : feature === '008'
      ? [
          ...[
            ['REQ-SSO8-002', 'Diferido a 009 por D8-01/D8-04=C y M8-01 (spec.md «Diferido a 009»): registro con correo y verificacion.'],
            ['REQ-SSO8-006', 'Diferido a 009 por D8-01/D8-04=C y M8-01 (spec.md «Diferido a 009»): EmailSenderPort.'],
            ['REQ-VIN8-005', 'Diferido a 009 por D8-01 y M8-03 (spec.md «Diferido a 009»): desvincular y ultimo metodo.'],
            ['INV-VIN8-004', 'Diferido a 009 por D8-01 (spec.md «Diferido a 009»): «verificar no vincula», llega con el correo real.'],
            ['STATE-ACCT8-001', 'Diferido a 009 por D8-01/D8-02 (spec.md «Diferido a 009», Bloque C #18): maquina de aprobacion de cuenta.'],
            ['INV-ADM8-001', 'Diferido a 009 por D8-01/D8-03/D8-07 (spec.md «Diferido a 009», Bloque D #19): portal /admin.'],
          ],
          ...[1, 2, 3, 4, 5].map((n) => [`REQ-APR8-00${n}`, 'Diferido a 009 por D8-01/D8-02 (spec.md «Diferido a 009», Bloque C #18): aprobacion de registro.']),
          ...[1, 2, 3, 4, 5, 6].map((n) => [`REQ-ADM8-00${n}`, 'Diferido a 009 por D8-01/D8-03/D8-07 (spec.md «Diferido a 009», Bloque D #19): portal /admin.']),
          ...[1, 2, 3, 4].map((n) => [`REQ-PRM8-00${n}`, 'Diferido a 009 por D8-01/D8-08 (spec.md «Diferido a 009», Bloque E #20): tope de fotos, depende de /admin.']),
          ['REQ-INV8-002', 'DESCARTADO (no pasa a 009) por D8-10=A (spec.md Bloque J y «Diferido a 009»): sin busqueda por correo; REQ-HOUSE2-001 intacta.'],
        ]
      : feature === '009'
        ? [
            ['REQ-APR9-006', 'DIFERIDO sin fase por D9-01 = A (spec.md REQ-APR9-006): sin EmailSenderPort; lo sustituye el contador de /admin (REQ-APR9-005).'],
            // Decision de Neo (Nivel 2, Logos 2026-11-23): REQ-APR9-008 es un requisito retirado, solo quedan notas historicas; no se exige evidencia.
            ['REQ-APR9-008', 'RETIRADO por decision de Neo (Nivel 2, Logos 2026-11-23): requisito retirado, solo notas historicas (spec.md REQ-APR9-008).'],
            ['REQ-SSO8-002', 'Fuera de alcance de 009 (spec.md «Fuera de alcance»): registro con correo verificado, diferido de 008.'],
            ['REQ-SSO8-006', 'Fuera de alcance de 009 (spec.md «Fuera de alcance»): EmailSenderPort, diferido de 008.'],
            ['REQ-VIN8-005', 'Fuera de alcance de 009 (spec.md «Fuera de alcance»): desvincular y ultimo metodo; T1130 se acota al borrado de cuenta.'],
            ['REQ-APR8-001', 'Diferido de 008 y reemplazado por REQ-APR9-001 (aprobacion de registro, spec.md Bloque C).'],
            ['STATE-ACCT8-001', 'Diferido de 008 y reemplazado por STATE-ACCT9-001 (contracts/state-machines/account-registration.machine.json).'],
          ]
        : feature === '015'
          ? [
              // Decision de Neo (Nivel 2, claude/decisiones-neo-015-2026-11-29.md, adenda DECISIÓN 1 = A): NFR-015-006 y SC-015-053 son requisitos de
              // proceso/gobernanza (sin codigo en src/): no hay artefacto de runtime que probar. Exclusion explicita y acotada a la feature 015; no es global.
              ['NFR-015-006', 'EXCLUIDO por decision de Neo (Nivel 2, decisiones-neo-015, adenda DECISION 1 = A): requisito de proceso/gobernanza, sin codigo en src/.'],
              ['SC-015-053', 'EXCLUIDO por decision de Neo (Nivel 2, decisiones-neo-015, adenda DECISION 1 = A): criterio de proceso/gobernanza, sin codigo en src/.'],
            ]
          : feature === '016'
            ? [
                // T2288 (Neo, Nivel 2, Logos 2026-11-30; acta oracle-016-cierre ALTA-2): NFR-016-003 y SC-016-025 son requisitos de
                // proceso/gobernanza (sin artefacto de runtime en src/). Mismo precedente que 015. Exclusion acotada a --feature 016 y solo a estos dos IDs.
                ['NFR-016-003', 'EXCLUIDO por decision de Neo (Nivel 2, T2288): requisito de proceso/gobernanza, sin codigo en src/.'],
                ['SC-016-025', 'EXCLUIDO por decision de Neo (Nivel 2, T2288): criterio de proceso/gobernanza, sin codigo en src/.'],
              ]
            : feature === '017'
              ? [
                  // T2393 (Neo, Nivel 2, Logos 2026-12-01): NFR-017-001 y SC-017-011 son requisitos de proceso/gobernanza (gates por etapa y
                  // cierre estricto; sin artefacto de runtime en src/). Mismo precedente que 015/016. Exclusion acotada a --feature 017 y solo a estos dos IDs.
                  ['NFR-017-001', 'EXCLUIDO por decisión de Neo (Nivel 2, 2026-12-01): gate de proceso [GOV] sin ancla en src/; test de cierre existente'],
                  ['SC-017-011', 'EXCLUIDO por decisión de Neo (Nivel 2, 2026-12-01): gate de proceso [GOV] sin ancla en src/; test de cierre existente'],
                ]
              : feature === '018'
                ? [
                    // T2501 (Neo, Nivel 2, Logos 2026-12-02): lista cerrada de requisitos de proceso/gobernanza o de infraestructura/operacion
                    // sin ancla en src/. Mismo mecanismo que 015/016/017. Exclusion acotada a --feature 018 y solo a esta lista cerrada de IDs de auditoria/proceso (18).
                    ...['NFR-018-002', 'SC-018-007', 'REQ-IAC18-008', 'REQ-SEC18-009', 'NFR-018-003', 'EDGE-018-001', 'EDGE-018-002', 'EDGE-018-003', 'EDGE-018-005', 'EDGE-018-006', 'EDGE-018-013', 'NFR-018-001', 'NFR-018-004', 'REQ-SEC18-004', 'REQ-SEC18-008', 'SC-018-004', 'SC-018-005', 'SC-018-008'].map((id) => [
                      id,
                      'EXCLUIDO por decisión de Neo (Nivel 2, 2026-12-02, T2501): lista cerrada de 018 sin ancla en src/; verificado por otros medios.',
                    ]),
                  ]
                : feature === '019'
                  ? [
                      // Cierre 019 (decision de Morpheus por lineamientos, no de Neo; precedente 018 a28a1a2): lista cerrada de 7 IDs de proceso/auditoria
                      // sin ancla en src/ (gates por etapa, actas /sati, axe-core y responsividad por e2e fuera de vitest, cierre de compuertas).
                      // Exclusion acotada a --feature 019; los IDs funcionales llevan @implements en src/ y titulo de prueba.
                      ...['NFR-019-001', 'NFR-019-002', 'REQ-VER19-001', 'REQ-VER19-002', 'SC-019-001', 'SC-019-006', 'SC-019-007'].map((id) => [
                        id,
                        ['REQ-VER19-001', 'REQ-VER19-002', 'SC-019-006'].includes(id)
                          ? 'excepción acotada: verificación de responsividad (320/768/1024/1280) y accesibilidad axe WCAG 2.1 AA mediante script manual claude/evidencia-019-cierre/responsive-a11y.ts; resultados en claude/evidencia-019-cierre/ y claude/evidencia-019-oracle-axe/ (0 serias/críticas en web y admin, desborde 0). Pendiente de anclaje en tests/ en una feature posterior.'
                          : 'EXCLUIDO por decisión de Morpheus (cierre 019): ID de proceso/auditoría sin ancla en src/; verificado por actas, e2e (responsive-a11y.ts) y compuertas de cierre.',
                      ]),
                    ]
                  : feature === '020'
                    ? [
                        // Cierre 020 (decision de Neo, Nivel 2, 2026-12-03, respuesta 3): lista cerrada de 12 IDs de proceso/medicion sin ancla en src/ (gates por etapa,
                        // version, mediciones de responsividad/axe por script manual, actas). Todos los IDs funcionales llevan @implements en src/ y titulo de prueba.
                        ...['NFR-020-001', 'NFR-020-002', 'REQ-VER20-001', 'REQ-VER20-002', 'REQ-VER20-003', 'SC-020-001', 'SC-020-002', 'SC-020-003', 'SC-020-004', 'SC-020-005', 'SC-020-006', 'SC-020-007'].map((id) => [
                          id,
                          'EXCLUIDO por decision de Neo (Nivel 2, 2026-12-03): ID de proceso/medicion sin ancla en src/; verificado por mediciones (claude/evidencia-020-cierre/), actas y compuertas de cierre.',
                        ]),
                      ]
                    : feature === '023'
                      ? [
                          // Cierre 023 (orden de Neo, Nivel 2, 2026-12-11): lista cerrada de 4 IDs de proceso [GOV]/[HUM] sin ancla en src/ (pruebas locales
                          // antes de gates, test:gate una sola vez, dependencias con veredicto y firma, prototipos aprobados por Neo). Exclusion acotada a --feature 023;
                          // todos los IDs de producto y codigo llevan @implements en src/ y titulo de prueba.
                          ...['NFR-023-001', 'NFR-023-002', 'NFR-023-003', 'NFR-023-004'].map((id) => [
                            id,
                            'EXCLUIDO por decision de Neo (Nivel 2, 2026-12-11): ID de proceso [GOV]/[HUM] sin ancla en src/; verificado por actas, gates de etapa y firma de Neo.',
                          ]),
                        ]
                      : feature === '024'
                        ? [
                            // Cierre 024 (orden de Neo, Nivel 2, 2026-12-14). EDGE-024-006 y EDGE-024-024: RETIRADOS por D24-04 = A (sin bloqueo de correo tras baja).
                            // NFR-024-001/002/003/005 y SC-024-014: lista cerrada de IDs de proceso [GOV]/[HUM] sin ancla en src/ (igual que NFR-023-001..004).
                            ['EDGE-024-006', 'RETIRADO por D24-04 = A (Neo, 2026-12-14): no hay bloqueo de correo tras la baja; ID conservado solo para trazabilidad.'],
                            ['EDGE-024-024', 'RETIRADO por D24-04 = A (Neo, 2026-12-14): sin bloqueo de correo no hay bypass por alta con Google; ID conservado solo para trazabilidad.'],
                            ...['NFR-024-001', 'NFR-024-002', 'NFR-024-003', 'NFR-024-005', 'SC-024-014'].map((id) => [
                              id,
                              'EXCLUIDO por decision de Neo (Nivel 2, 2026-12-14): ID de proceso [GOV]/[HUM] sin ancla en src/; verificado por gates de etapa, actas y firma de Neo.',
                            ]),
                          ]
                        : [],
);
const current = new Set([...candidates].filter((id) => !retired.has(id) && !superseded.has(id) && !EXCLUDED_BY_DECISION.has(id)).sort());

// ---------------------------------------------------------------------------
// 2. IDs exigidos (compuerta final o por tarea)
// ---------------------------------------------------------------------------
let required;
let failed = false;
if (taskId === '') {
  required = [...current];
  out(
    superseded.size === 0 && feature === '001'
      ? `[SDD Traceability Gate] Modo: compuerta final (${required.length} IDs vigentes; ${retired.size} retirados excluidos)`
      : `[SDD Traceability Gate] Modo: compuerta final, feature ${feature} (${required.length} IDs vigentes; ${retired.size} retirados y ${superseded.size} reemplazados excluidos${EXCLUDED_BY_DECISION.size === 0 ? '' : `; ${EXCLUDED_BY_DECISION.size} excluidos por decision`})`,
  );
  for (const [id, why] of EXCLUDED_BY_DECISION) out(`  EXCLUDED  ${id}  ${why}`);
} else {
  const rows = readFileSync(TASKS, 'utf8').split('\n');
  const row = rows.find((l) => new RegExp(`^- \\[[ xX]\\] ${taskId} `).test(l));
  if (!row) usage(`${taskId} no existe en ${TASKS}`);
  if (/todos los IDs vigentes/i.test(row)) {
    required = [...current];
  } else {
    required = [...new Set(idsIn(row))];
    if (FEAT6 && required.length === 0) {
      err(`[TRACEABILITY FAIL] ${taskId} no cita ningún ID: la línea de la tarea no tiene trazabilidad (sin ningún ID REQ/INV/NFR/SC/EDGE/STATE/ERR)`);
      failed = true;
    }
    for (const id of required) {
      if (!current.has(id) && !EXCLUDED_BY_DECISION.has(id)) {
        err(`[TRACEABILITY FAIL] ${id}: citado en ${taskId} pero no es un ID vigente (${retired.has(id) ? 'retirado' : superseded.has(id) ? 'reemplazado' : 'desconocido'})`);
        failed = true;
      }
    }
  }
  required = required.filter((id) => !EXCLUDED_BY_DECISION.has(id)); // excluidos por decision: no se exige evidencia (ver su justificacion arriba)
  out(`[SDD Traceability Gate] Modo: compuerta por tarea ${taskId} (${required.length} IDs)`);
}

// ---------------------------------------------------------------------------
// 3. Evidencia en src/ y tests/
// ---------------------------------------------------------------------------
const isGenerated = (path) => path === join('src', 'generated') || path.startsWith(join('src', 'generated') + '/');
// Primera aparición de cada ID por archivo: Map<id, Map<archivo, "archivo:línea">>.
const record = (map, id, file, line) => {
  if (!map.has(id)) map.set(id, new Map());
  const byFile = map.get(id);
  if (!byFile.has(file)) byFile.set(file, `${file}:${line}`);
};
const first = (map, id) => map.get(id)?.values().next().value;
const all = (map, id) => [...(map.get(id)?.values() ?? [])].join(', ');
const implemented = new Map();
const looseInSrc = new Map();
const inGenerated = new Map();
const srcFiles = walk('src').filter((f) => CODE_EXT.test(f));
for (const file of srcFiles) {
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    const ids = idsIn(line);
    if (ids.length === 0) return;
    const target = isGenerated(file) ? inGenerated : /@implements\b/.test(line) ? implemented : looseInSrc;
    const scope = target === implemented ? idsIn(line.slice(line.indexOf('@implements'))) : ids;
    for (const id of scope) record(target, id, file, i + 1);
  });
}

const TITLE = (fn) => new RegExp(`(?<![\\w.$])(?:${fn})(?:\\.[A-Za-z]+(?:\\([^)]*\\))?)*\\s*\\(\\s*(['"\`])((?:\\\\.|(?!\\1)[\\s\\S])*?)\\1`, 'g');
const tested = new Map();
const inDescribe = new Map();
const testFiles = walk('tests').filter((f) => CODE_EXT.test(f));
for (const file of testFiles) {
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(TITLE('it|test'))) {
    for (const id of idsIn(m[2])) record(tested, id, file, lineOf(text, m.index));
  }
  for (const m of text.matchAll(TITLE('describe'))) {
    for (const id of idsIn(m[2])) record(inDescribe, id, file, lineOf(text, m.index));
  }
}

// Feature 003: sus IDs REQ-IAC/CICD/SEC/NFR/SC se evidencian también en terraform/, workflows y simulacros, no solo en src/
// con @implements. Mientras no se implemente (Phase 2..9), la compuerta exige 1:1 spec→tasks.md y trata la evidencia de
// código como informativa; SDD_STRICT_EVIDENCE=1 la vuelve bloqueante (compuerta de cierre de la feature).
const strictEvidence = !(CLOUD || FEAT4 || FEAT6) || process.env.SDD_STRICT_EVIDENCE === '1';
if (CLOUD) {
  const tasksText = readFileSync(TASKS, 'utf8');
  const owned = required.filter((id) => OWNED_003.test(id)).length;
  const orphans = required.filter((id) => OWNED_003.test(id) && !tasksText.includes(id));
  for (const id of orphans) err(`  FAIL  ${id}  huérfano: no aparece en ${TASKS} (spec→tasks 1:1)`);
  if (orphans.length > 0) failed = true;
  out(`[SDD Traceability Gate] Spec→tasks 1:1: ${owned - orphans.length}/${owned} IDs propios de la 003 mapeados en tasks.md (${strictEvidence ? 'evidencia de código bloqueante' : 'evidencia de código informativa'})`);
}
if (FEAT4) {
  // Spec→tasks 1:1 de los IDs propios de la 004; los rangos de tasks.md (`SC-ALM-003..010`) cuentan expandidos.
  const tasksText = readFileSync(TASKS, 'utf8');
  const inTasks = new Set([...(tasksText.match(NUM_ID) ?? []), ...rangeIds(tasksText)]);
  const ownedIds = [...new Set(readFileSync(SPEC, 'utf8').match(NUM_ID) ?? [])].filter((id) => OWNED_004.test(id));
  const orphans = ownedIds.filter((id) => !inTasks.has(id));
  for (const id of orphans) err(`  FAIL  ${id}  huérfano: no aparece en ${TASKS} (spec→tasks 1:1)`);
  if (orphans.length > 0) failed = true;
  out(`[SDD Traceability Gate] Spec→tasks 1:1: ${ownedIds.length - orphans.length}/${ownedIds.length} IDs propios de la 004 mapeados en tasks.md (${strictEvidence ? 'evidencia de código bloqueante' : 'evidencia de código informativa'})`);
}
if (FEAT5) {
  // Spec→tasks 1:1 de los IDs propios de la 005 (como la 004); los rangos de tasks.md cuentan expandidos.
  const tasksText = readFileSync(TASKS, 'utf8');
  const inTasks = new Set([...(tasksText.match(NUM_ID) ?? []), ...rangeIds(tasksText)]);
  const ownedIds = [...new Set([...(readFileSync(SPEC, 'utf8').match(NUM_ID) ?? []), ...rangeIds(readFileSync(SPEC, 'utf8'))])].filter((id) => OWNED_005.test(id));
  const orphans = ownedIds.filter((id) => !inTasks.has(id));
  for (const id of orphans) err(`  FAIL  ${id}  huérfano: no aparece en ${TASKS} (spec→tasks 1:1)`);
  if (orphans.length > 0) failed = true;
  out(`[SDD Traceability Gate] Spec→tasks 1:1: ${ownedIds.length - orphans.length}/${ownedIds.length} IDs propios de la 005 mapeados en tasks.md (evidencia de código bloqueante)`);
}
if (FEAT6) {
  // Spec→tasks.md 1:1 de los IDs propios de 006, 010 y 011 (spec y catálogo incremental); los rangos de tasks.md cuentan expandidos.
  const tasksText = readFileSync(TASKS, 'utf8');
  const inTasks = new Set([...(tasksText.match(NUM_ID) ?? []), ...rangeIds(tasksText), ...(tasksText.match(ERR_ID) ?? []), ...(FEAT11 ? (tasksText.match(ERR_ID_011) ?? []) : []), ...(FEAT12 ? (tasksText.match(ERR_ID_012) ?? []) : []), ...(FEAT15 ? (tasksText.match(ERR_ID_015) ?? []) : []), ...(FEAT16 ? (tasksText.match(ERR_ID_016) ?? []) : [])]);
  const specText = readFileSync(SPEC, 'utf8');
  const ownedPattern = FEAT24 ? OWNED_024 : FEAT23 ? OWNED_023 : FEAT22 ? OWNED_022 : FEAT21 ? OWNED_021 : FEAT20 ? OWNED_020 : FEAT19 ? OWNED_019 : FEAT18 ? OWNED_018 : FEAT17 ? OWNED_017 : FEAT16 ? OWNED_016 : FEAT15 ? OWNED_015 : FEAT14 ? OWNED_014 : FEAT13 ? OWNED_013 : FEAT12 ? OWNED_012 : FEAT11 ? OWNED_011 : FEAT10 ? OWNED_010 : OWNED_006;
  const ownedIds = [...new Set([...(specText.match(NUM_ID) ?? []), ...rangeIds(specText), ...catalogCodes])].filter((id) => ownedPattern.test(id) && !retired.has(id));
  const orphans = ownedIds.filter((id) => !inTasks.has(id));
  for (const id of orphans) err(`  FAIL  ${id}  huérfano: no aparece en ${TASKS} (spec→tasks 1:1)`);
  if (orphans.length > 0) failed = true;
  out(`[SDD Traceability Gate] Spec→tasks 1:1: ${ownedIds.length - orphans.length}/${ownedIds.length} IDs propios de la ${feature} mapeados en tasks.md (${strictEvidence ? 'evidencia de código bloqueante' : 'evidencia de código informativa'})`);
}
let traced = 0;
for (const id of required) {
  const src = implemented.has(id);
  const test = tested.has(id);
  if (src && test) {
    traced += 1;
    if (taskId !== '') {
      out(`  OK    ${id}`);
      out(`          src (${implemented.get(id).size}): ${all(implemented, id)}`);
      out(`          tests (${tested.get(id).size}): ${all(tested, id)}`);
    }
    continue;
  }
  if (strictEvidence) failed = true;
  const reasons = [];
  if (!src) {
    const hint = looseInSrc.has(id)
      ? ` (solo fuera de @implements: ${first(looseInSrc, id)})`
      : inGenerated.has(id)
        ? ` (solo en src/generated, excluido: ${first(inGenerated, id)})`
        : '';
    reasons.push(`sin @implements en src/${hint}`);
  }
  if (!test) {
    const hint = inDescribe.has(id) ? ` (solo en título de describe: ${first(inDescribe, id)})` : '';
    reasons.push(`sin título it/test en tests/${hint}`);
  }
  if (strictEvidence || taskId !== '') err(`  ${strictEvidence ? 'FAIL' : 'PENDING'}  ${id}  ${reasons.join('; ')}`);
}
out(`[SDD Traceability Gate] IDs trazados: ${traced}/${required.length}`);

// ---------------------------------------------------------------------------
// 4. IDs retirados (constitución, principio III)
// ---------------------------------------------------------------------------
const retiredHits = [];
for (const file of srcFiles) {
  readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
    for (const id of idsIn(line)) if (retired.has(id)) retiredHits.push(`${file}:${i + 1}: ${id}`);
  });
}
for (const file of testFiles) {
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(TITLE('it|test|describe'))) {
    for (const id of idsIn(m[2])) if (retired.has(id)) retiredHits.push(`${file}:${lineOf(text, m.index)}: ${id} (título)`);
  }
}
if (taskId === '') {
  for (const hit of retiredHits) err(`[RETIRED FAIL] ${hit}`);
} else {
  const byFile = new Map();
  for (const hit of retiredHits) {
    const [file, , id] = hit.match(/^(.*?):(\d+): (\S+)/).slice(1);
    const entry = byFile.get(file) ?? { count: 0, ids: new Set() };
    entry.count += 1;
    entry.ids.add(id);
    byFile.set(file, entry);
  }
  for (const [file, { count, ids }] of byFile) err(`[RETIRED WARN] ${file}: ${count} (${[...ids].join(', ')})`);
}
if (retiredHits.length > 0) {
  out(`[SDD Traceability Gate] IDs retirados encontrados: ${retiredHits.length} (${taskId === '' ? 'bloquea la compuerta final' : 'aviso; bloquea solo la compuerta final'})`);
  if (taskId === '') failed = true;
}

// ---------------------------------------------------------------------------
// 5. Pureza (constitución, principio II)
// ---------------------------------------------------------------------------
out('[SDD Purity Gate] Verificando entropía en src/domain/ y src/application/, y process.env fuera de src/infrastructure/config/...');
const PURE = [
  ['INV-ARCH-001', 'Date.now()', /\bDate\.now\s*\(/],
  ['INV-ARCH-001', 'new Date()', /\bnew\s+Date\s*\(/],
  ['INV-ARCH-001', 'Date()', /(?<![\w.$])(?<!new\s+)Date\s*\(/],
  ['INV-ARCH-001', 'performance.now()', /\bperformance\.now\s*\(/],
  ['INV-ARCH-002', 'Math.random()', /\bMath\.random\s*\(/],
  ['INV-ARCH-002', 'randomUUID()', /\brandomUUID\s*\(/],
  ['INV-ARCH-002', 'randomBytes()', /\brandomBytes\s*\(/],
  ['INV-ARCH-002', 'getRandomValues()', /\bgetRandomValues\s*\(/],
];
const ENV = /\bprocess\s*(?:\.\s*env\b|\[\s*['"]env['"]\s*\])/;
let purityHits = 0;
for (const file of srcFiles) {
  const pureLayer = /^src\/(?:domain|application)\//.test(file);
  const configLayer = file.startsWith('src/infrastructure/config/');
  readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
    if (isCommentLine(line)) return;
    if (pureLayer) {
      for (const [id, label, re] of PURE) {
        if (re.test(line)) {
          err(`[PURITY FAIL] ${id}: ${label} en ${file}:${i + 1}: ${line.trim()}`);
          purityHits += 1;
        }
      }
    }
    if (!configLayer && ENV.test(line)) {
      err(`[PURITY FAIL] INV-ARCH-006: process.env fuera de src/infrastructure/config/ en ${file}:${i + 1}: ${line.trim()}`);
      purityHits += 1;
    }
  });
}
if (purityHits > 0) failed = true;
out(`[SDD Purity Gate] Violaciones de pureza: ${purityHits}`);

if (failed) {
  err('[SDD Traceability Gate] Resultado: FALLA');
  process.exit(1);
}
out('[SDD Traceability Gate] Resultado: CUMPLE');
JS
