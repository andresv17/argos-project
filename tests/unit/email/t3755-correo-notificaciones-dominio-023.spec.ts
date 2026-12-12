import { describe, expect, it } from 'vitest';
import { buildNotificationEmail, NOTIFICATION_TEMPLATE_CATALOG, TEMPLATE_OF_NOTIFICATION_TYPE, NotificationTemplateError, petLinkOf, type NotificationTemplateType } from '../../../src/domain/email/notification-templates.ts';
import { EMAIL_DISPATCH_RETENTION_DAYS, EMAIL_TOPICS, EMAIL_TOPIC_DEFAULTS, EMAIL_TOPIC_TYPES, effectiveEmailTopics, emailTopicOfType } from '../../../src/domain/notifications/email-topics.ts';
import { NOTIFICATION_TYPE_CATEGORY } from '../../../src/domain/notifications/notification-policy.ts';

/**
 * T3755 (023, Bloque F, R3, [GH:#76]): defectos, mapa tema -> tipos y contenido sin datos sensibles del canal de correo de notificaciones. REQ-INV23-018, REQ-INV23-019, REQ-INV23-020, INV-023-011, SC-023-014.
 */
describe('T3752 defectos del canal de correo [REQ-INV23-018, EDGE-023-026]', () => {
  it('EDGE-023-026: el defecto es true SOLO para QR_CONTACT_LEFT y false para los otros cuatro temas; ACTIVITY no existe', () => {
    expect(EMAIL_TOPIC_DEFAULTS).toEqual({ QR_CONTACT_LEFT: true, QR_SCANNED: false, ACTION_REQUIRED: false, HEALTH_REMINDERS: false, CAREGIVER: false });
    expect([...EMAIL_TOPICS]).not.toContain('ACTIVITY');
  });

  it('sin filas guardadas el valor efectivo es el defecto; una fila solo cambia su tema (volver al defecto tambien es una fila)', () => {
    expect(effectiveEmailTopics({})).toEqual(EMAIL_TOPIC_DEFAULTS);
    expect(effectiveEmailTopics({ QR_CONTACT_LEFT: false, CAREGIVER: true })).toEqual({ QR_CONTACT_LEFT: false, QR_SCANNED: false, ACTION_REQUIRED: false, HEALTH_REMINDERS: false, CAREGIVER: true });
  });

  it('la purga de la reserva de envio es de 45 dias', () => {
    expect(EMAIL_DISPATCH_RETENTION_DAYS).toBe(45);
  });
});

describe('T3753 mapa tema -> tipos [REQ-INV23-019]', () => {
  it('REQ-INV23-019: coincide con el x-sdd-catalog del contrato y todos los tipos existen en el catalogo de 016', () => {
    expect(EMAIL_TOPIC_TYPES).toEqual({
      QR_CONTACT_LEFT: ['QR_CONTACT_LEFT'],
      QR_SCANNED: ['QR_SCANNED', 'QR_AUTO_DEACTIVATED'],
      ACTION_REQUIRED: ['CO_OWNER_INVITE_RECEIVED', 'HOUSEHOLD_INVITE_RECEIVED', 'CHIP_CLAIM_RECEIVED', 'DISPUTE_OPENED', 'DISPUTE_RESOLVED'],
      HEALTH_REMINDERS: ['VACCINE_DUE_SOON', 'DEWORMING_DUE_SOON'],
      CAREGIVER: ['CARE_ROUTINE_OVERDUE', 'CARE_LINK_EXPIRING'],
    });
    for (const types of Object.values(EMAIL_TOPIC_TYPES)) for (const type of types) expect(Object.keys(NOTIFICATION_TYPE_CATEGORY)).toContain(type);
  });

  it('los tipos ACTIVITY y los solo-in-app no tienen tema de correo; cada tipo del mapa pertenece a un solo tema', () => {
    for (const type of ['RECORD_CREATED', 'ALBUM_PHOTO_ADDED', 'SCENE_CHANGED', 'INVITE_ACCEPTED', 'MEMBER_LEFT', 'OWNER_REQUEST_DECIDED', 'OWNER_REQUEST_PENDING', 'ABSENCE_DISPUTE_AGAINST_ME', 'PROMOTED_TO_PRINCIPAL', 'CARE_DOSE_LOGGED', 'CARE_ROUTINE_DONE', 'CARE_DOSE_REVERTED', 'CARE_LINK_FIRST_USE']) expect(emailTopicOfType(type), type).toBeNull();
    const all = Object.values(EMAIL_TOPIC_TYPES).flat();
    expect(new Set(all).size).toBe(all.length);
    expect(emailTopicOfType('QR_AUTO_DEACTIVATED')).toBe('QR_SCANNED');
    expect(emailTopicOfType('VACCINE_DUE_SOON')).toBe('HEALTH_REMINDERS');
  });

  it('cada plantilla del catalogo (R3 y R5) pertenece al tema del tipo de 016 que la dispara', () => {
    for (const [type, spec] of Object.entries(NOTIFICATION_TEMPLATE_CATALOG)) {
      const origins = Object.entries(TEMPLATE_OF_NOTIFICATION_TYPE).filter(([, v]) => v.template === type);
      expect(origins.length, type).toBeGreaterThan(0);
      for (const [origin] of origins) expect(emailTopicOfType(origin), origin).toBe(spec.topic);
    }
  });
});

const PET = '11111111-1111-4111-8111-111111111111';
const FIELDS: Partial<Record<NotificationTemplateType, Record<string, string>>> = {
  QR_CONTACT_LEFT: { username: 'ana_ruiz', petName: 'Luna', petLink: petLinkOf('https://tipi.pet', PET) },
  QR_SCANNED: { username: 'ana_ruiz', petName: 'Luna', occurredAt: '2026-12-11T15:42:00.000Z' },
  QR_AUTO_DEACTIVATED: { username: 'ana_ruiz', petName: 'Luna' },
};

describe('T3753 contenido sin datos sensibles [REQ-INV23-020, INV-023-011]', () => {
  it('INV-023-011, REQ-INV23-020: QR_CONTACT_LEFT: mensaje generico con nombre de mascota y enlace a la ficha, marca Tipi, pie de baja a Mi cuenta si no hay enlace', () => {
    const mail = buildNotificationEmail('QR_CONTACT_LEFT', 'https://tipi.pet/', FIELDS.QR_CONTACT_LEFT!, { unsubscribeUrl: null });
    expect(mail.subject).toBe('Alguien dejó un mensaje sobre tu mascota en Tipi');
    expect(mail.text).toContain('Alguien dejó un mensaje sobre tu mascota Luna. Míralo en Tipi.');
    expect(mail.text).toContain(`https://tipi.pet/?pet=${PET}`);
    expect(mail.text).toContain('Recibes este correo porque tienes activado el tema «Alguien dejó un mensaje sobre tu mascota»');
    expect(mail.text).toContain('Mi cuenta → Preferencias de correo');
    expect(`${mail.subject}${mail.text}${mail.html}`).not.toMatch(/argos/i);
  });

  it('con enlace de baja el pie dice «Apagar este tipo de correos» y enlaza ese destino exacto', () => {
    const url = 'https://tipi.pet/baja-correo#token=abc';
    const mail = buildNotificationEmail('QR_CONTACT_LEFT', 'https://tipi.pet', FIELDS.QR_CONTACT_LEFT!, { unsubscribeUrl: url });
    expect(mail.text).toContain(`Apagar este tipo de correos: ${url}`);
    expect(mail.html).toContain(`<a href="${url}">Apagar este tipo de correos</a>`);
  });

  it('la plantilla rechaza (falla cerrada) cualquier campo del lector, token, hash, microchip o IP y un enlace fuera del origen', () => {
    for (const extra of ['displayName', 'contact', 'note', 'readerName', 'readerNote', 'ip', 'token', 'hash', 'microchip']) {
      expect(() => buildNotificationEmail('QR_CONTACT_LEFT', 'https://tipi.pet', { ...FIELDS.QR_CONTACT_LEFT!, [extra]: 'dato' }, { unsubscribeUrl: null }), extra).toThrow(NotificationTemplateError);
    }
    expect(() => buildNotificationEmail('QR_CONTACT_LEFT', 'https://tipi.pet', { ...FIELDS.QR_CONTACT_LEFT!, petLink: 'https://malo.example/?pet=x' }, { unsubscribeUrl: null })).toThrow(NotificationTemplateError);
    expect(() => buildNotificationEmail('QR_CONTACT_LEFT', 'https://tipi.pet', { username: 'ana_ruiz', petName: 'Luna' }, { unsubscribeUrl: null })).toThrow(NotificationTemplateError);
    expect(() => buildNotificationEmail('NO_EXISTE' as NotificationTemplateType, 'https://tipi.pet', {}, { unsubscribeUrl: null })).toThrow(NotificationTemplateError);
  });

  it('el nombre de la mascota se escapa y no puede romper el asunto (sin nombre en el asunto)', () => {
    const mail = buildNotificationEmail('QR_CONTACT_LEFT', 'https://tipi.pet', { ...FIELDS.QR_CONTACT_LEFT!, petName: '<script>x</script>\r\nBcc: a@b.c' }, { unsubscribeUrl: null });
    expect(mail.html).not.toContain('<script>');
    expect(mail.subject).not.toMatch(/script|Bcc/);
    expect(mail.text).not.toMatch(/\r/);
  });

  it('QR_SCANNED y QR_AUTO_DEACTIVATED: solo mascota y fecha en hora de Colombia, sin enlace a la ficha ni dato del lector', () => {
    const scanned = buildNotificationEmail('QR_SCANNED', 'https://tipi.pet', FIELDS.QR_SCANNED!, { unsubscribeUrl: null });
    expect(scanned.text).toContain('11 de diciembre de 2026, 10:42 (hora de Colombia)');
    const off = buildNotificationEmail('QR_AUTO_DEACTIVATED', 'https://tipi.pet', FIELDS.QR_AUTO_DEACTIVATED!, { unsubscribeUrl: null });
    expect(off.text).toContain('se desactivó automáticamente');
    for (const mail of [scanned, off]) expect(mail.text).not.toMatch(/\?pet=|microchip|nombre del lector|nota/i);
  });
});
