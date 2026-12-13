import { describe, expect, it } from 'vitest';
import { NOTIFICATION_PARAMS_BY_TYPE, NOTIFICATION_TYPE_CATEGORY, validateNotificationDraft } from '../../src/domain/notifications/notification-policy.ts';
import { notificationText } from '../../src/presentation/web/notification-center-logic.ts';

/**
 * T3654 (Feature 023, Bloque G): tipo `QR_CONTACT_LEFT` en el catalogo cerrado de la 016: categoria `HEALTH_QR`, destino `PET_QR`, `params` solo `petName` y `occurredAt`, `dedupeKey` = id del contacto; el copy no lleva nada del lector.
 *
 * @implements REQ-QRC23-002, INV-023-005
 */
const PET = '9b2f0a64-3c1d-4e55-8a77-0c1d2e3f4a5b';
const AT = '2026-12-11T10:00:00.000Z';
const draft = (params: Record<string, string>, dedupeKey = '3f6b1c2d-8e4a-4b7c-9d10-aabbccddeeff') =>
  validateNotificationDraft({ type: 'QR_CONTACT_LEFT', recipientClass: 'MEMBER', target: { kind: 'PET_QR', ref: PET }, petId: PET, householdId: null, sourceId: null, params, dedupeKey });

describe('T3654 QR_CONTACT_LEFT en la politica de notificaciones', () => {
  it('[REQ-QRC23-002] pertenece a HEALTH_QR y exige exactamente petName y occurredAt', () => {
    expect(NOTIFICATION_TYPE_CATEGORY.QR_CONTACT_LEFT).toBe('HEALTH_QR');
    expect(NOTIFICATION_PARAMS_BY_TYPE.QR_CONTACT_LEFT).toEqual({ required: ['petName', 'occurredAt'], optional: [] });
    expect(draft({ petName: 'Luna', occurredAt: AT }).ok).toBe(true);
  });

  it('[INV-023-005] cualquier otro parametro (nombre del lector, contacto, nota, actor) se rechaza y la clave de deduplicacion es el id del contacto', () => {
    for (const extra of [{ displayName: 'Marta' }, { contact: '3001234567' }, { note: 'hola' }, { actorLabel: 'ana' }]) expect(draft({ petName: 'Luna', occurredAt: AT, ...extra }).ok).toBe(false);
    expect(draft({ petName: 'Luna' }).ok).toBe(false);
    expect(draft({ petName: 'Luna', occurredAt: AT }, 'id con espacios').ok).toBe(false);
  });

  it('[REQ-QRC23-002] el copy del centro avisa sin decir quien ni como contactarlo', () => {
    const text = notificationText('QR_CONTACT_LEFT', { petName: 'Luna', occurredAt: AT });
    expect(text).toMatch(/^Alguien dejó un contacto al escanear el QR de Luna\./);
    expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
    expect(notificationText('QR_CONTACT_LEFT', {})).toContain('tu mascota');
  });
});
