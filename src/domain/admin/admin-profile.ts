/**
 * Perfil propio del administrador (feature 021, Bloque I-bis, `[GH:#139]`; esquema `admin-profile.schema.json`: `AdminDisplayName`, `AdminProfilePreferences`, `AdminProfileUpdateInput`).
 * Dominio PURO: valida y normaliza el cuerpo del `PUT /api/admin/profile` a mano porque el compilador de contratos aún no emite la 021. El sujeto NO viene del cuerpo (INV-021-012):
 * `adminId`, `email`, `role` o `avatarVersion` se rechazan como propiedades adicionales (422).
 *
 * @implements REQ-ADM21-005, INV-021-012, EDGE-021-031
 */

import { isIanaTimeZone } from '../account/profile-policy.ts';
import { DomainError } from '../../generated/index.ts';

export const ADMIN_DISPLAY_NAME_MAX_LENGTH = 60;
/** Sin control (C0/C1), ancho cero, control bidireccional ni `<` `>` (esquema `AdminDisplayName`; restriccion mas estricta del mismo patron). */
const DISPLAY_NAME_PATTERN = /^[^\u0000-\u001F\u007F-\u009F​-‏‪-‮⁠⁦-⁩﻿<>]+$/;
const TIME_ZONE_PATTERN = /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+){0,2}$/;

export interface AdminProfilePreferences {
  readonly language: 'es';
  readonly timeZone: string | null;
  readonly notifyPendingRegistrations: boolean;
  readonly notifyOpenDisputes: boolean;
}

/** Valores por defecto de un administrador sin fila (EDGE-021-031): sin nombre, notificaciones activas, zona del navegador. */
export const DEFAULT_ADMIN_PREFERENCES: AdminProfilePreferences = { language: 'es', timeZone: null, notifyPendingRegistrations: true, notifyOpenDisputes: true };

export interface AdminProfileUpdate {
  /** Ausente = no cambia; `null` = borra el nombre. */
  readonly displayName?: string | null;
  readonly preferences?: AdminProfilePreferences;
}

const invalid = (detail: string, field: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', detail, field);
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Nombre recortado (trim) y validado: 1..60 unidades UTF-16 (`maxLength` del esquema; un emoji fuera del plano basico cuenta 2), sin control ni `<` `>`. */
export function parseAdminDisplayName(value: unknown): string {
  if (typeof value !== 'string') throw invalid('displayName debe ser un texto o null.', 'displayName');
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > ADMIN_DISPLAY_NAME_MAX_LENGTH || !DISPLAY_NAME_PATTERN.test(trimmed)) throw invalid('displayName no es un nombre válido.', 'displayName');
  return trimmed;
}

function parsePreferences(value: unknown): AdminProfilePreferences {
  if (!isRecord(value)) throw invalid('preferences debe ser un objeto.', 'preferences');
  const allowed = ['language', 'timeZone', 'notifyPendingRegistrations', 'notifyOpenDisputes'];
  const extra = Object.keys(value).find((key) => !allowed.includes(key));
  if (extra !== undefined) throw invalid('preferences contiene una propiedad no permitida.', 'preferences');
  const missing = allowed.find((key) => !(key in value));
  if (missing !== undefined) throw invalid('preferences está incompleto.', missing);
  if (value['language'] !== 'es') throw invalid('language debe ser es.', 'language');
  const timeZone = value['timeZone'];
  if (timeZone !== null && (typeof timeZone !== 'string' || timeZone.length > 64 || !TIME_ZONE_PATTERN.test(timeZone) || !isIanaTimeZone(timeZone))) throw invalid('timeZone no es una zona IANA válida.', 'timeZone');
  if (typeof value['notifyPendingRegistrations'] !== 'boolean') throw invalid('notifyPendingRegistrations debe ser booleano.', 'notifyPendingRegistrations');
  if (typeof value['notifyOpenDisputes'] !== 'boolean') throw invalid('notifyOpenDisputes debe ser booleano.', 'notifyOpenDisputes');
  return { language: 'es', timeZone, notifyPendingRegistrations: value['notifyPendingRegistrations'], notifyOpenDisputes: value['notifyOpenDisputes'] };
}

/** `AdminProfileUpdateInput`: objeto cerrado, al menos una propiedad. */
export function parseAdminProfileUpdate(body: unknown): AdminProfileUpdate {
  if (!isRecord(body)) throw invalid('El cuerpo debe ser un objeto.', 'body');
  const keys = Object.keys(body);
  const extra = keys.find((key) => key !== 'displayName' && key !== 'preferences');
  if (extra !== undefined) throw invalid('El cuerpo contiene una propiedad no permitida.', 'body');
  if (keys.length === 0) throw invalid('El cuerpo no puede estar vacío.', 'body');
  return {
    ...('displayName' in body ? { displayName: body['displayName'] === null ? null : parseAdminDisplayName(body['displayName']) } : {}),
    ...('preferences' in body ? { preferences: parsePreferences(body['preferences']) } : {}),
  };
}
