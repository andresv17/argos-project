import { readFileSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';
import { describe, expect, it } from 'vitest';
import {
  buildNotificationEmail,
  formatColombiaDay,
  NOTIFICATION_TEMPLATE_CATALOG,
  NotificationTemplateError,
  petLinkOf,
  requestsLinkOf,
  templateOfNotificationType,
  TEMPLATE_OF_NOTIFICATION_TYPE,
  type NotificationTemplateType,
} from '../../../src/domain/email/notification-templates.ts';
import { buildNewsPublishedEmail, newsLinkOf, NewsTemplateError } from '../../../src/domain/email/news-template.ts';
import { EMAIL_TOPIC_TYPES } from '../../../src/domain/notifications/email-topics.ts';

/**
 * T3769 (023, Bloque F, R5, [GH:#76]; email-transactional 0.1.3 APPROVED): plantillas y mapa de los tipos de §6, contenido sin datos sensibles y plantilla de Novedades.
 * REQ-INV23-025, REQ-INV23-026, REQ-INV23-027, REQ-INV23-028, INV-023-011, EDGE-023-029.
 */
const ORIGIN = 'https://tipi.pet';
const PET = '11111111-1111-4111-8111-111111111111';
const CONTRACT = parseYaml(readFileSync('specs/023-invitaciones-carne-novedades-pulido/contracts/openapi/email-transactional-0.1.3.openapi.yaml', 'utf8')) as {
  components: { schemas: { EmailTemplateType: { 'x-sdd-catalog': Array<{ type: string; family: string; topic?: string; list?: string; fields: string[] }> } } };
};
const CATALOG = CONTRACT.components.schemas.EmailTemplateType['x-sdd-catalog'];

const FIELDS: Record<string, Record<string, string>> = {
  INVITE_EXISTING_USER: { username: 'ana_ruiz', inviteKind: 'HOUSEHOLD', appLink: requestsLinkOf(ORIGIN) },
  CHIP_CLAIM_RECEIVED: { username: 'ana_ruiz', petName: 'Luna', appLink: requestsLinkOf(ORIGIN) },
  DISPUTE_OPENED: { username: 'ana_ruiz', petName: 'Luna', appLink: requestsLinkOf(ORIGIN) },
  DISPUTE_RESOLVED: { username: 'ana_ruiz', petName: 'Luna', appLink: requestsLinkOf(ORIGIN) },
  VACCINE_DUE_SOON: { username: 'ana_ruiz', petName: 'Luna', occurredAt: '2026-12-20T05:00:00.000Z', petLink: petLinkOf(ORIGIN, PET) },
  DEWORMING_DUE_SOON: { username: 'ana_ruiz', petName: 'Luna', occurredAt: '2026-12-20T05:00:00.000Z', petLink: petLinkOf(ORIGIN, PET) },
  CARE_ROUTINE_OVERDUE: { username: 'ana_ruiz', petName: 'Luna', occurredAt: '2026-12-11T15:00:00.000Z', petLink: petLinkOf(ORIGIN, PET) },
  CARE_LINK_EXPIRING: { username: 'ana_ruiz', petName: 'Luna', occurredAt: '2026-12-12T15:00:00.000Z', petLink: petLinkOf(ORIGIN, PET) },
};
const R5_TYPES = Object.keys(FIELDS) as NotificationTemplateType[];

describe('T3767 catalogo y mapa contra el contrato 0.1.3 [REQ-INV23-025..027]', () => {
  it('REQ-INV23-025: las plantillas NOTIFICATION del codigo coinciden con el x-sdd-catalog: tipo, tema y campos exactos', () => {
    const notifications = CATALOG.filter((e) => e.family === 'NOTIFICATION');
    expect(Object.keys(NOTIFICATION_TEMPLATE_CATALOG).sort()).toEqual(notifications.map((e) => e.type).sort());
    for (const entry of notifications) {
      const code = NOTIFICATION_TEMPLATE_CATALOG[entry.type as NotificationTemplateType];
      expect(code.topic, entry.type).toBe(entry.topic);
      expect([...code.fields].sort(), entry.type).toEqual([...entry.fields].sort());
    }
  });

  it('el contrato declara 9 plantillas nuevas de R5: 8 NOTIFICATION y NEWS_PUBLISHED (LIST, lista NOVEDADES)', () => {
    const news = CATALOG.find((e) => e.type === 'NEWS_PUBLISHED')!;
    expect([news.family, news.list, [...news.fields].sort()]).toEqual(['LIST', 'NOVEDADES', ['headline', 'newsLink', 'username', 'version']]);
    expect(R5_TYPES).toHaveLength(8);
  });

  it('mapa tipo de 016 -> plantilla (x-sdd-derived (i)): las dos invitaciones comparten INVITE_EXISTING_USER con su inviteKind; los demas, uno a uno', () => {
    expect(templateOfNotificationType('CO_OWNER_INVITE_RECEIVED')).toEqual({ template: 'INVITE_EXISTING_USER', inviteKind: 'CO_OWNER' });
    expect(templateOfNotificationType('HOUSEHOLD_INVITE_RECEIVED')).toEqual({ template: 'INVITE_EXISTING_USER', inviteKind: 'HOUSEHOLD' });
    for (const type of ['CHIP_CLAIM_RECEIVED', 'DISPUTE_OPENED', 'DISPUTE_RESOLVED', 'VACCINE_DUE_SOON', 'DEWORMING_DUE_SOON', 'CARE_ROUTINE_OVERDUE', 'CARE_LINK_EXPIRING']) expect(templateOfNotificationType(type)).toEqual({ template: type });
  });

  it('cada tipo de 016 con tema de correo tiene plantilla y los solo-in-app NO (el despachador falla cerrado)', () => {
    for (const type of Object.values(EMAIL_TOPIC_TYPES).flat()) expect(templateOfNotificationType(type)?.template, type).toBeTypeOf('string');
    expect(Object.keys(TEMPLATE_OF_NOTIFICATION_TYPE).sort()).toEqual(Object.values(EMAIL_TOPIC_TYPES).flat().sort());
    for (const type of ['OWNER_REQUEST_PENDING', 'ABSENCE_DISPUTE_AGAINST_ME', 'PROMOTED_TO_PRINCIPAL', 'CARE_DOSE_LOGGED', 'CARE_ROUTINE_DONE', 'CARE_DOSE_REVERTED', 'CARE_LINK_FIRST_USE', 'RECORD_CREATED', 'SCENE_CHANGED', 'toString', '__proto__']) expect(templateOfNotificationType(type), type).toBeNull();
  });
});

describe('T3767 contenido [REQ-INV23-025, REQ-INV23-026, REQ-INV23-027, INV-023-011]', () => {
  it('REQ-INV23-026, REQ-INV23-027: las ocho plantillas: marca Tipi, saludo, boton al origen de la app y pie con motivo del tema; sin datos clinicos, microchip, contraparte, hogar ni lector', () => {
    for (const type of R5_TYPES) {
      const mail = buildNotificationEmail(type, ORIGIN, FIELDS[type]!, { unsubscribeUrl: null });
      const all = `${mail.subject}\n${mail.text}\n${mail.html}`;
      expect(mail.text, type).toContain('Hola, ana_ruiz.');
      expect(all, type).not.toMatch(/argos|microchip|chip|dosis|medicament|diagn[oó]stico|contraparte|reclamante|nombre del lector|nota del lector|token/i);
      expect(mail.subject, type).not.toMatch(/Luna/); // la mascota va en el cuerpo, no en el asunto
      expect(mail.text, type).toContain('Recibes este correo porque tienes activado el tema');
      expect(mail.html, type).not.toContain('<script');
      expect(mail.text, type).not.toMatch(/\r/);
    }
  });

  it('INVITE_EXISTING_USER: texto generico por inviteKind (Tipi o co-propiedad), SIN mascota, hogar ni invitador, con boton a Solicitudes', () => {
    const house = buildNotificationEmail('INVITE_EXISTING_USER', ORIGIN, FIELDS['INVITE_EXISTING_USER']!, { unsubscribeUrl: null });
    expect(house.subject).toBe('Tienes una acción pendiente en Tipi');
    expect(house.text).toContain('invitación a un Tipi');
    expect(house.text).toContain(`${ORIGIN}/solicitudes`);
    const co = buildNotificationEmail('INVITE_EXISTING_USER', ORIGIN, { ...FIELDS['INVITE_EXISTING_USER']!, inviteKind: 'CO_OWNER' }, { unsubscribeUrl: null });
    expect(co.text).toContain('invitación de co-propiedad');
    expect(co.text).not.toContain('invitación a un Tipi');
    expect(() => buildNotificationEmail('INVITE_EXISTING_USER', ORIGIN, { ...FIELDS['INVITE_EXISTING_USER']!, inviteKind: 'CAREGIVER' }, { unsubscribeUrl: null })).toThrow(NotificationTemplateError); // BF-023-03: sin cuidador en 023
    for (const extra of ['petName', 'householdName', 'inviterUsername', 'inviterName']) expect(() => buildNotificationEmail('INVITE_EXISTING_USER', ORIGIN, { ...FIELDS['INVITE_EXISTING_USER']!, [extra]: 'x' }, { unsubscribeUrl: null }), extra).toThrow(NotificationTemplateError);
  });

  it('CHIP_CLAIM_RECEIVED, DISPUTE_OPENED y DISPUTE_RESOLVED: aviso generico con la mascota; rechazan microchip, contraparte y resultado', () => {
    for (const type of ['CHIP_CLAIM_RECEIVED', 'DISPUTE_OPENED', 'DISPUTE_RESOLVED'] as const) {
      const mail = buildNotificationEmail(type, ORIGIN, FIELDS[type]!, { unsubscribeUrl: null });
      expect(mail.subject, type).toBe('Tienes una acción pendiente en Tipi');
      expect(mail.text, type).toContain('tu mascota Luna');
      expect(mail.text, type).toContain(`${ORIGIN}/solicitudes`);
      for (const extra of ['microchip', 'counterpartyUsername', 'actorLabel', 'outcome', 'requesterName']) expect(() => buildNotificationEmail(type, ORIGIN, { ...FIELDS[type]!, [extra]: 'x' }, { unsubscribeUrl: null }), `${type}.${extra}`).toThrow(NotificationTemplateError);
    }
  });

  it('recordatorios: fecha de vencimiento en hora de Colombia, enlace a la ficha, sin nombre de vacuna, producto, rutina ni dosis', () => {
    const vaccine = buildNotificationEmail('VACCINE_DUE_SOON', ORIGIN, FIELDS['VACCINE_DUE_SOON']!, { unsubscribeUrl: null });
    expect(vaccine.text).toContain('20 de diciembre de 2026'); // 05:00Z = medianoche de Bogota
    expect(vaccine.text).not.toContain('hora de Colombia'); // el recordatorio sanitario ancla en dia, no en hora
    expect(vaccine.text).toContain(`${ORIGIN}/?pet=${PET}`);
    const overdue = buildNotificationEmail('CARE_ROUTINE_OVERDUE', ORIGIN, FIELDS['CARE_ROUTINE_OVERDUE']!, { unsubscribeUrl: null });
    expect(overdue.text).toContain('11 de diciembre de 2026, 10:00 (hora de Colombia)');
    const expiring = buildNotificationEmail('CARE_LINK_EXPIRING', ORIGIN, FIELDS['CARE_LINK_EXPIRING']!, { unsubscribeUrl: null });
    expect(expiring.text).toContain('12 de diciembre de 2026, 10:00 (hora de Colombia)');
    for (const type of ['VACCINE_DUE_SOON', 'DEWORMING_DUE_SOON', 'CARE_ROUTINE_OVERDUE', 'CARE_LINK_EXPIRING'] as const) {
      for (const extra of ['vaccineName', 'productName', 'routineName', 'medicationName', 'doseText', 'expiresAt', 'linkId']) expect(() => buildNotificationEmail(type, ORIGIN, { ...FIELDS[type]!, [extra]: 'x' }, { unsubscribeUrl: null }), `${type}.${extra}`).toThrow(NotificationTemplateError);
    }
  });

  it('un enlace fuera del origen de la app falla cerrado en las plantillas de R5; el nombre de la mascota se escapa', () => {
    expect(() => buildNotificationEmail('VACCINE_DUE_SOON', ORIGIN, { ...FIELDS['VACCINE_DUE_SOON']!, petLink: 'https://malo.example/?pet=x' }, { unsubscribeUrl: null })).toThrow(NotificationTemplateError);
    expect(() => buildNotificationEmail('CHIP_CLAIM_RECEIVED', ORIGIN, { ...FIELDS['CHIP_CLAIM_RECEIVED']!, appLink: 'https://malo.example/solicitudes' }, { unsubscribeUrl: null })).toThrow(NotificationTemplateError);
    expect(() => buildNotificationEmail('CHIP_CLAIM_RECEIVED', ORIGIN, { ...FIELDS['CHIP_CLAIM_RECEIVED']!, appLink: 'https://tipi.pet.malo.example/x' }, { unsubscribeUrl: null })).toThrow(NotificationTemplateError);
    const mail = buildNotificationEmail('DISPUTE_OPENED', ORIGIN, { ...FIELDS['DISPUTE_OPENED']!, petName: '<script>x</script>\r\nBcc: a@b.c' }, { unsubscribeUrl: null });
    expect(mail.html).not.toContain('<script>');
    expect(mail.subject).not.toMatch(/script|Bcc/);
  });

  it('con enlace de baja el pie ofrece «Apagar este tipo de correos»', () => {
    const url = `${ORIGIN}/baja-correo#token=abc`;
    const mail = buildNotificationEmail('CARE_LINK_EXPIRING', ORIGIN, FIELDS['CARE_LINK_EXPIRING']!, { unsubscribeUrl: url });
    expect(mail.text).toContain(`Apagar este tipo de correos: ${url}`);
    expect(mail.text).toContain('«Cuidadores»');
  });

  it('formatColombiaDay exige un instante UTC valido', () => {
    expect(formatColombiaDay('2026-12-20T05:00:00.000Z')).toBe('20 de diciembre de 2026');
    expect(() => formatColombiaDay('manana')).toThrow(NotificationTemplateError);
  });
});

describe('T3768 plantilla NEWS_PUBLISHED [REQ-INV23-028, REQ-INV23-022]', () => {
  const FIELDS_NEWS = { username: 'ana_ruiz', version: '1.4.0', headline: 'Fotos mas grandes y recordatorios por correo.', newsLink: newsLinkOf(ORIGIN) };
  const PAGE = `${ORIGIN}/baja-correo#token=v1.abc`;

  it('REQ-INV23-022: lleva version, titulo, enlace a /novedades y el pie visible de baja de la lista; sin otros datos', () => {
    const mail = buildNewsPublishedEmail(ORIGIN, FIELDS_NEWS, PAGE);
    expect(mail.subject).toBe('Novedades de Tipi: versión 1.4.0');
    expect(mail.text).toContain('Hola, ana_ruiz.');
    expect(mail.text).toContain('Fotos mas grandes y recordatorios por correo. Conoce todo lo que cambió en la versión 1.4.0.');
    expect(mail.text).toContain(`${ORIGIN}/novedades`);
    expect(mail.text).toContain('Recibes este correo porque pediste las novedades de Tipi.');
    expect(mail.text).toContain(`Darte de baja: ${PAGE}`);
    expect(mail.html).toContain(`<a href="${PAGE}">Darte de baja</a>`);
    expect(`${mail.subject}${mail.text}${mail.html}`).not.toMatch(/argos|@/i);
  });

  it('falla cerrado: campo extra o faltante, version malformada, enlace fuera del origen y titulo vacio; el titulo se escapa', () => {
    expect(() => buildNewsPublishedEmail(ORIGIN, { ...FIELDS_NEWS, email: 'a@b.c' }, PAGE)).toThrow(NewsTemplateError);
    expect(() => buildNewsPublishedEmail(ORIGIN, { username: 'ana_ruiz', version: '1.4.0', headline: 'x' }, PAGE)).toThrow(NewsTemplateError);
    for (const version of ['1.4', 'v1.4.0', '1.4.0-beta', '1.4.0\nBcc: a@b.c', '12345.0.0']) expect(() => buildNewsPublishedEmail(ORIGIN, { ...FIELDS_NEWS, version }, PAGE), version).toThrow(NewsTemplateError);
    expect(() => buildNewsPublishedEmail(ORIGIN, { ...FIELDS_NEWS, newsLink: 'https://malo.example/novedades' }, PAGE)).toThrow(NewsTemplateError);
    expect(() => buildNewsPublishedEmail(ORIGIN, { ...FIELDS_NEWS, headline: '  \r\n ' }, PAGE)).toThrow(NewsTemplateError);
    const mail = buildNewsPublishedEmail(ORIGIN, { ...FIELDS_NEWS, headline: '<script>x</script>\r\nBcc: a@b.c' }, PAGE);
    expect(mail.html).not.toContain('<script>');
    expect(mail.subject).not.toMatch(/script|Bcc/);
  });
});
