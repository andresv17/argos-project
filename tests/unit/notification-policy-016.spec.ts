import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STATE_NOTIF16_001_STATES } from '../../src/generated/v40/machines/notification.machine.ts';
import {
  NOTIFICATION_PARAMS_BY_TYPE,
  NOTIFICATION_TARGET_KINDS,
  NOTIFICATION_TYPE_CATEGORY,
  decodeNotificationCursor,
  deriveNotificationState,
  encodeNotificationCursor,
  isValidTargetRef,
  notificationCutoffs,
  validateNotificationDraft,
  type NotificationDraft,
} from '../../src/domain/notifications/notification-policy.ts';
import {
  NOTIFICATION_BESTEFFORT_TIMEOUT_MS,
  NOTIFICATION_MAX_PER_RECIPIENT,
  NOTIFICATION_PAGE_DEFAULT,
  NOTIFICATION_PAGE_MAX,
  NOTIFICATION_PARAM_MAX_DIGIT_RUN,
  NOTIFICATION_PARAMS_MAX_BYTES,
  NOTIFICATION_RATE_MUTATE_PER_MIN,
  NOTIFICATION_RATE_NOTFOUND_PER_MIN,
  NOTIFICATION_RATE_READ_PER_MIN,
  NOTIFICATION_RETENTION_READ_DAYS,
  NOTIFICATION_RETENTION_UNREAD_DAYS,
  NOTIFICATION_SWEEP_LOOKBACK_DAYS,
} from '../../src/domain/platform/feature-016-limits.ts';

/**
 * T2220 (Feature 016, Bloque B, GH #95; PRUEBAS ROJAS hasta T2221; `/keymaker`): dominio puro `notification-policy` (catálogo `type -> categoría`, tabla de `params` por `type` con claves prohibidas que
 * FALLAN CERRADO, `TEXT_POLICY`, rechazo de >= 7 dígitos y de URL/esquema, `target_ref` por formato con vectores hostiles, claves `dedupe_key` opacas, coherencia `petName <=> pet_id`, cursor estricto,
 * predicado de vigencia único) y las cifras firmadas por Neo (2026-11-30).
 *
 * @implements REQ-NOT16-001, REQ-NOT16-009, INV-NOT16-001, INV-NOT16-003, INV-NOT16-007, NFR-016-004, STATE-NOTIF16-001
 * Cubre SC-016-003, SC-016-022, SC-016-023, SC-016-029; EDGE-016-013, EDGE-016-034
 */
const schema = JSON.parse(readFileSync(new URL('../../specs/016-centro-notificaciones-tipi/contracts/schemas/notification.schema.json', import.meta.url), 'utf8')) as {
  $defs: {
    NotificationType: { enum: string[] };
    NotificationTargetKind: { enum: string[] };
    NotificationParams: { 'x-sdd-params-by-type': Record<string, { required: string[]; optional: string[]; prohibited: string[] } | string> };
  };
};
const PET = '4e8a3b1c-9d2f-4a6b-8c1d-0123456789ab';
const HOUSE = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01';
const AT = '2026-11-30T08:05:00.000Z';

const draft = (over: Partial<NotificationDraft> = {}): NotificationDraft => ({
  type: 'CARE_DOSE_LOGGED',
  recipientClass: 'MEMBER',
  target: { kind: 'PET_CARE', ref: PET },
  petId: PET,
  householdId: null,
  sourceId: null,
  params: { petName: 'Luna', occurredAt: AT, actorLabel: 'Cuidador temporal' },
  dedupeKey: 'CARE_DOSE_LOGGED:7d0e9a52-1111-4222-8333-444455556666',
  ...over,
});
const reason = (d: NotificationDraft): string => {
  const result = validateNotificationDraft(d);
  return result.ok ? 'OK' : result.reason;
};

describe('T2220 constantes firmadas por Neo (2026-11-30)', () => {
  it('[NFR-016-005][REQ-EMI16-010] las cifras firmadas valen exactamente lo que dice la spec', () => {
    expect([NOTIFICATION_RATE_READ_PER_MIN, NOTIFICATION_RATE_MUTATE_PER_MIN, NOTIFICATION_RATE_NOTFOUND_PER_MIN]).toEqual([120, 60, 30]);
    expect(NOTIFICATION_MAX_PER_RECIPIENT).toBe(500);
    expect(NOTIFICATION_SWEEP_LOOKBACK_DAYS).toBe(14);
    expect(NOTIFICATION_BESTEFFORT_TIMEOUT_MS).toBe(2000);
    expect(NOTIFICATION_PARAM_MAX_DIGIT_RUN).toBe(7);
    expect(NOTIFICATION_PARAMS_MAX_BYTES).toBe(512);
    expect([NOTIFICATION_PAGE_DEFAULT, NOTIFICATION_PAGE_MAX]).toEqual([10, 30]);
    expect([NOTIFICATION_RETENTION_READ_DAYS, NOTIFICATION_RETENTION_UNREAD_DAYS]).toEqual([30, 60]);
  });
});

describe('T2220 catálogo y tabla de params por type (INV-NOT16-001)', () => {
  it('[SC-016-029] el catálogo type -> categoría y la tabla de params del dominio coinciden con el contrato (sin deriva)', () => {
    const contractTypes = schema.$defs.NotificationType.enum;
    // 023 (Bloque G, T3654): `QR_CONTACT_LEFT` es un tipo ADITIVO declarado por `emergency-finder-contact` 0.1.x (NotificationTypeDelta), no por el contrato firmado de la 016.
    expect(Object.keys(NOTIFICATION_TYPE_CATEGORY).filter((type) => type !== 'QR_CONTACT_LEFT').sort()).toEqual([...contractTypes].sort());
    expect([...NOTIFICATION_TARGET_KINDS].sort()).toEqual([...schema.$defs.NotificationTargetKind.enum].sort());
    const table = schema.$defs.NotificationParams['x-sdd-params-by-type'];
    for (const type of contractTypes) {
      const row = table[type] as { required: string[]; optional: string[] };
      const mine = NOTIFICATION_PARAMS_BY_TYPE[type as keyof typeof NOTIFICATION_PARAMS_BY_TYPE];
      expect([...mine.required].sort(), `required de ${type}`).toEqual([...row.required].sort());
      expect([...mine.optional].sort(), `optional de ${type}`).toEqual([...row.optional].sort());
    }
    expect(NOTIFICATION_TYPE_CATEGORY.DISPUTE_RESOLVED).toBe('ACTION_REQUIRED'); // Q16-02 = A
    expect(NOTIFICATION_TYPE_CATEGORY.PROMOTED_TO_PRINCIPAL).toBe('ACTION_REQUIRED');
    expect(NOTIFICATION_TYPE_CATEGORY.OWNER_REQUEST_DECIDED).toBe('ACTIVITY');
    expect(NOTIFICATION_TYPE_CATEGORY.INVITE_ACCEPTED).toBe('ACTIVITY');
    expect(NOTIFICATION_TYPE_CATEGORY.MEMBER_LEFT).toBe('ACTIVITY');
    expect(NOTIFICATION_TYPE_CATEGORY.QR_SCANNED).toBe('HEALTH_QR');
    expect(NOTIFICATION_TYPE_CATEGORY.CARE_LINK_EXPIRING).toBe('CAREGIVER');
  });

  it('[INV-NOT16-001] un draft válido produce la categoría del catálogo y los params tal cual', () => {
    const result = validateNotificationDraft(draft());
    expect(result).toEqual({
      ok: true,
      value: {
        category: 'CAREGIVER',
        type: 'CARE_DOSE_LOGGED',
        targetKind: 'PET_CARE',
        targetRef: PET,
        petId: PET,
        householdId: null,
        sourceId: null,
        params: { petName: 'Luna', occurredAt: AT, actorLabel: 'Cuidador temporal' },
        dedupeKey: 'CARE_DOSE_LOGGED:7d0e9a52-1111-4222-8333-444455556666',
      },
    });
  });

  it('[Q16-08 = B] medicationName, doseText y routineName en CARE_DOSE_* y CARE_ROUTINE_OVERDUE fallan cerrado', () => {
    for (const key of ['medicationName', 'doseText', 'routineName']) {
      expect(reason(draft({ params: { petName: 'Luna', occurredAt: AT, actorLabel: 'Ana', [key]: 'Amoxicilina 250 mg' } })), `CARE_DOSE_LOGGED + ${key}`).toBe('PARAMS_KEY_NOT_ALLOWED');
      expect(reason(draft({ type: 'CARE_DOSE_REVERTED', params: { petName: 'Luna', occurredAt: AT, actorLabel: 'Ana', [key]: 'x' } })), `CARE_DOSE_REVERTED + ${key}`).toBe('PARAMS_KEY_NOT_ALLOWED');
    }
    const overdue = draft({ type: 'CARE_ROUTINE_OVERDUE', params: { petName: 'Luna', occurredAt: AT }, dedupeKey: 'CARE_ROUTINE_OVERDUE:r1:2026-11-30T08:05' });
    expect(reason(overdue)).toBe('OK');
    expect(reason({ ...overdue, params: { petName: 'Luna', occurredAt: AT, routineName: 'Antibiótico' } })).toBe('PARAMS_KEY_NOT_ALLOWED');
    expect(reason({ ...overdue, params: { petName: 'Luna', occurredAt: AT, actorLabel: 'Ana' } })).toBe('PARAMS_KEY_NOT_ALLOWED');
    // routineName solo es admisible en CARE_ROUTINE_DONE.
    const done = draft({ type: 'CARE_ROUTINE_DONE', params: { petName: 'Luna', routineName: 'Paseo', occurredAt: AT, actorLabel: 'Ana' } });
    expect(reason(done)).toBe('OK');
  });

  it('[INV-NOT16-001] actorLabel está prohibido en chip, disputas, QR y barridos; falta de una clave obligatoria también falla cerrado', () => {
    for (const type of ['CHIP_CLAIM_RECEIVED', 'DISPUTE_OPENED', 'DISPUTE_RESOLVED', 'ABSENCE_DISPUTE_AGAINST_ME', 'PROMOTED_TO_PRINCIPAL', 'QR_SCANNED', 'QR_AUTO_DEACTIVATED', 'VACCINE_DUE_SOON'] as const) {
      const extra = type === 'QR_SCANNED' || type === 'QR_AUTO_DEACTIVATED' || type === 'VACCINE_DUE_SOON' ? { occurredAt: AT } : {};
      expect(reason(draft({ type, params: { petName: 'Luna', ...extra, actorLabel: 'Ana' } })), `${type} + actorLabel`).toBe('PARAMS_KEY_NOT_ALLOWED');
    }
    expect(reason(draft({ params: { petName: 'Luna', actorLabel: 'Ana' } }))).toBe('PARAMS_REQUIRED_MISSING'); // falta occurredAt
    expect(reason(draft({ params: { petName: 'Luna', occurredAt: AT, actorLabel: 'Ana', color: 'rojo' } }))).toBe('PARAMS_KEY_NOT_ALLOWED'); // clave ajena
  });

  it('[INV-NOT16-001][INV-NOT16-006] QR_SCANNED guarda solo la fecha: ninguna clave del escáner (ip, userAgent, ubicación, token) es admisible', () => {
    const base = draft({ type: 'QR_SCANNED', target: { kind: 'PET_QR', ref: PET }, params: { petName: 'Luna', occurredAt: AT }, dedupeKey: 'QR_SCANNED:ficha-1:493052' });
    expect(reason(base)).toBe('OK');
    for (const key of ['ip', 'userAgent', 'location', 'token', 'tokenHash', 'microchip', 'phone', 'email']) {
      expect(reason({ ...base, params: { petName: 'Luna', occurredAt: AT, [key]: 'x' } }), key).toBe('PARAMS_KEY_NOT_ALLOWED');
    }
  });

  it('[EDGE-016-034] TEXT_POLICY y rechazo de >= 7 dígitos consecutivos (también con separadores) y de patrones URL/esquema', () => {
    const withName = (petName: string): string => reason(draft({ params: { petName, occurredAt: AT, actorLabel: 'Ana' } }));
    expect(withName('Luna')).toBe('OK');
    expect(withName('Luna 2')).toBe('OK');
    expect(withName('Chip 982000123456789')).toBe('PARAM_DIGIT_RUN');
    expect(withName('Luna 1234567')).toBe('PARAM_DIGIT_RUN'); // 7 = el umbral
    expect(withName('Luna 123456')).toBe('OK'); // 6 pasa
    expect(withName('Tel +57 (300) 123-4567')).toBe('PARAM_DIGIT_RUN'); // 10 dígitos tras quitar separadores
    expect(withName('Luna 12 34 56 7')).toBe('PARAM_DIGIT_RUN');
    for (const url of ['Luna http://evil.test', 'ver www.evil.test', 'javascript:alert(1)', 'mailto:a@b.c', 'Luna ://x']) expect(withName(url), url).toBe('PARAM_URL');
    for (const bad of ['', '   ', 'Lu\u0000na', 'Lu‮na', 'Lu​na', '️', 'Lu  na']) expect(withName(bad), JSON.stringify(bad)).toBe('PARAM_TEXT_POLICY');
    expect(withName('x'.repeat(61))).toBe('PARAM_INVALID_VALUE'); // petName <= 60
    expect(withName('Café')).toBe('PARAM_TEXT_POLICY'); // no NFC
  });

  it('[INV-NOT16-001] occurredAt exige un instante UTC ISO y los valores no textuales fallan cerrado; el tamaño de params está acotado a 512 bytes', () => {
    expect(reason(draft({ params: { petName: 'Luna', occurredAt: '2026-11-30 08:05', actorLabel: 'Ana' } }))).toBe('PARAM_INVALID_VALUE');
    expect(reason(draft({ params: { petName: 'Luna', occurredAt: AT, actorLabel: 7 as unknown as string } }))).toBe('PARAM_INVALID_VALUE');
    const huge = draft({ type: 'CARE_ROUTINE_DONE', params: { petName: '\u{1D4A9}'.repeat(60), routineName: '\u{1D4A9}'.repeat(80), actorLabel: '\u{1D4A9}'.repeat(60), occurredAt: AT } });
    expect(new TextEncoder().encode(JSON.stringify(huge.params)).length).toBeGreaterThan(NOTIFICATION_PARAMS_MAX_BYTES);
    expect(reason(huge)).toBe('PARAM_TOO_LARGE');
  });
});

describe('T2220 destino enumerado y target_ref por formato (INV-NOT16-003)', () => {
  it('[SC-016-023] vectores hostiles se rechazan; UUID v4 y anclas del catálogo se aceptan', () => {
    for (const kind of ['PET', 'PET_CARE', 'PET_RECORDS', 'PET_ALBUM', 'PET_QR', 'HOUSEHOLD'] as const) {
      expect(isValidTargetRef(kind, PET), kind).toBe(true);
      for (const bad of ['//evil', '..%2f', 'javascript:alert(1)', 'https://evil.test', '/mascotas/1', 'a'.repeat(37), '4e8a3b1c-9d2f-1a6b-8c1d-0123456789ab', '4E8A3B1C-9D2F-4A6B-8C1D-0123456789AB', '', null]) {
        expect(isValidTargetRef(kind, bad), `${kind} ${String(bad)}`).toBe(false);
      }
    }
    for (const anchor of [null, 'aprobaciones', 'co-propiedad', 'tipi', 'disputas']) expect(isValidTargetRef('SOLICITUDES', anchor), String(anchor)).toBe(true);
    for (const bad of ['otra', '//evil', '#tipi', PET]) expect(isValidTargetRef('SOLICITUDES', bad), bad).toBe(false);
    expect(isValidTargetRef('ACCOUNT_NOTIFICATIONS', null)).toBe(true);
    expect(isValidTargetRef('ACCOUNT_NOTIFICATIONS', 'x')).toBe(false);
    expect(isValidTargetRef('NO_EXISTE' as never, null)).toBe(false);
  });

  it('[INV-NOT16-003] un draft con target hostil no se crea', () => {
    expect(reason(draft({ target: { kind: 'PET_CARE', ref: '//evil' } }))).toBe('TARGET_REF_INVALID');
    expect(reason(draft({ target: { kind: 'JAVASCRIPT' as never, ref: null } }))).toBe('TARGET_INVALID');
  });
});

describe('T2220 coherencia de referencia y clases de destinatario (INV-NOT16-007)', () => {
  it('[INV-NOT16-007] petName presente <=> pet_id no nulo; PET* exige pet_id y HOUSEHOLD exige household_id', () => {
    expect(reason(draft({ petId: null }))).toBe('PET_COHERENCE'); // petName sin pet_id
    const noName = draft({ type: 'SCENE_CHANGED', target: { kind: 'HOUSEHOLD', ref: HOUSE }, petId: PET, householdId: HOUSE, params: { actorLabel: 'Ana' }, dedupeKey: 'SCENE_CHANGED:s1' });
    expect(reason(noName)).toBe('PET_COHERENCE'); // pet_id sin petName
    expect(reason({ ...noName, petId: null })).toBe('OK');
    expect(reason({ ...noName, householdId: null })).toBe('PET_COHERENCE'); // HOUSEHOLD sin household_id
    expect(reason(draft({ target: { kind: 'PET_CARE', ref: PET }, petId: null, params: { occurredAt: AT, actorLabel: 'Ana' } }))).toBe('PARAMS_REQUIRED_MISSING');
  });

  it('[INV-NOT16-007][EDGE-016-015] clase solicitud dirigida: sin pet_id, household_id ni petName; target SOLICITUDES con ancla', () => {
    const directed = draft({ type: 'DISPUTE_OPENED', recipientClass: 'DIRECTED', target: { kind: 'SOLICITUDES', ref: 'disputas' }, petId: null, householdId: null, sourceId: 'req-1', params: {}, dedupeKey: 'DISPUTE_OPENED:req-1' });
    expect(reason(directed)).toBe('OK');
    expect(reason({ ...directed, params: { petName: 'Luna' } })).toBe('DIRECTED_REFERENCE');
    expect(reason({ ...directed, petId: PET })).toBe('DIRECTED_REFERENCE');
    expect(reason({ ...directed, householdId: HOUSE })).toBe('DIRECTED_REFERENCE');
    expect(reason({ ...directed, target: { kind: 'PET', ref: PET } })).toBe('DIRECTED_REFERENCE');
    const invite = draft({ type: 'CO_OWNER_INVITE_RECEIVED', recipientClass: 'DIRECTED', target: { kind: 'SOLICITUDES', ref: 'co-propiedad' }, petId: null, householdId: null, sourceId: 'inv-1', params: {}, dedupeKey: 'CO_OWNER_INVITE_RECEIVED:inv-1' });
    expect(reason(invite)).toBe('OK');
    expect(reason({ ...invite, params: { petName: 'Luna' }, recipientClass: 'MEMBER', petId: PET })).toBe('PARAMS_KEY_NOT_ALLOWED'); // el invitado aun no tiene acceso: tabla sin P
  });

  it('[REQ-EMI16-011] dedupe_key opaca: 1..128 caracteres del alfabeto ASCII de claves; source_id 1..64', () => {
    for (const key of ['', ' ', 'a b', 'ñ', 'x'.repeat(129), 'a\nb']) expect(reason(draft({ dedupeKey: key })), JSON.stringify(key)).toBe('DEDUPE_KEY_INVALID');
    expect(reason(draft({ dedupeKey: 'x'.repeat(128) }))).toBe('OK');
    expect(reason(draft({ sourceId: 'x'.repeat(65) }))).toBe('SOURCE_ID_INVALID');
    expect(reason(draft({ sourceId: '' }))).toBe('SOURCE_ID_INVALID');
    expect(reason(draft({ sourceId: 'req-1' }))).toBe('OK');
  });
});

describe('T2220 cursor sin firma con parseo estricto (EDGE-016-013)', () => {
  const id = '7d0e9a52-1111-4222-8333-444455556666';
  it('[REQ-NOT16-003] ida y vuelta; el cursor no incrusta recipient ni section', () => {
    const cursor = encodeNotificationCursor({ createdAt: AT, id });
    expect(cursor).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(cursor.length).toBeLessThanOrEqual(200);
    expect(decodeNotificationCursor(cursor)).toEqual({ createdAt: AT, id });
    const decoded = JSON.parse(atob(cursor.replace(/-/g, '+').replace(/_/g, '/'))) as Record<string, unknown>;
    expect(Object.keys(decoded).sort()).toEqual(['createdAt', 'id']);
  });

  it('[EDGE-016-013] cursores mal formados dan null (422 en el caso de uso)', () => {
    const b64 = (value: string): string => btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const bad = [
      '',
      'no es base64',
      'a'.repeat(201),
      b64('{'),
      b64('[]'),
      b64('null'),
      b64(JSON.stringify({ createdAt: AT })),
      b64(JSON.stringify({ createdAt: AT, id, recipient: 'x' })),
      b64(JSON.stringify({ createdAt: AT, id, section: 'pending' })),
      b64(JSON.stringify({ createdAt: '2026-11-30', id })),
      b64(JSON.stringify({ createdAt: '2026-02-31T00:00:00.000Z', id })),
      b64(JSON.stringify({ createdAt: AT, id: 'no-uuid' })),
      b64(JSON.stringify({ createdAt: 7, id })),
    ];
    for (const raw of bad) expect(decodeNotificationCursor(raw), raw.slice(0, 40)).toBeNull();
  });
});

describe('T2220 predicado de vigencia único y estado derivado (Q16-01 = A, STATE-NOTIF16-001)', () => {
  const NOW = '2026-11-30T12:00:00.000Z';
  it('[Q16-01] los cortes son now-60d (creación) y now-30d (lectura) sobre el mismo instante', () => {
    expect(notificationCutoffs(NOW)).toEqual({ createdBefore: '2026-10-01T12:00:00.000Z', readBefore: '2026-10-31T12:00:00.000Z' });
  });

  it('[STATE-NOTIF16-001] UNREAD -> READ derivados de read_at; PURGED es la fila ausente (los tres estados del contrato)', () => {
    expect([...STATE_NOTIF16_001_STATES]).toEqual(['UNREAD', 'READ', 'PURGED']);
    expect(deriveNotificationState({ readAt: null })).toBe('UNREAD');
    expect(deriveNotificationState({ readAt: AT })).toBe('READ');
  });
});
