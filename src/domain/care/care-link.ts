/** @implements SC-015-019, ERR-ENL15-LINK-LIMIT, STATE-CARELINK15-001 */
/**
 * Enlace temporal de cuidador (Feature 015, Bloque E): estado derivado, vigencia, tope por mascota, etiqueta, resolución de un enlace activo y plazo de purga.
 * Funciones puras; el reloj llega por parámetro (`now`, servidor, `America/Bogota` solo para el día civil).
 *
 * @implements REQ-ENL15-001, REQ-ENL15-004, REQ-ENL15-005, REQ-ENL15-009, INV-ENL15-003, INV-ENL15-006, ADR-015-07, NFR-015-004
 */
import { DomainError } from '../../generated/v39/index.ts';
import { isoFromEpochMs } from './care-time.ts';
import { CARE_LINK_LABEL_MAX_CHARS, CARE_LINK_MAX_ACTIVE_PER_PET, CARE_LINK_TTL_HOURS_OPTIONS } from '../platform/feature-015-limits.ts';

export type CareLinkState = 'ACTIVE' | 'EXPIRED' | 'REVOKED';

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
const invalid = (field: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', undefined, field);

/** Estado derivado: revocado manda; `now >= expiresAt` ya es vencido (borde exclusivo). */
export function deriveCareLinkState(link: { readonly expiresAt: string; readonly revokedAt: string | null }, now: string): CareLinkState {
  if (link.revokedAt !== null) return 'REVOKED';
  return Date.parse(now) >= Date.parse(link.expiresAt) ? 'EXPIRED' : 'ACTIVE';
}

/** Lista cerrada 24/48/72/168 h. */
export function assertCareLinkTtl(hours: number): void {
  if (!(CARE_LINK_TTL_HOURS_OPTIONS as readonly number[]).includes(hours)) throw invalid('ttlHours');
}

export function computeCareLinkExpiry(createdAt: string, ttlHours: number): string {
  return isoFromEpochMs(Date.parse(createdAt) + ttlHours * HOUR_MS);
}

/** Tope de enlaces activos por mascota: con el tope alcanzado, 409. */
export function assertCareLinkCapacity(input: { activeCount: number }): void {
  if (input.activeCount >= CARE_LINK_MAX_ACTIVE_PER_PET) throw new DomainError('ERR-ENL15-LINK-LIMIT');
}

const FORBIDDEN_LABEL_CHARS = /[\p{Cc}؜‎‏‪-‮⁦-⁩]/u;

/** Ancho cero (U+200B..200D, U+2060, U+FEFF): se eliminan; una etiqueta sin ningún carácter visible se rechaza (S-2 de T2059). */
const ZERO_WIDTH_CHARS = /[\u200B-\u200D\u2060\uFEFF]/g;

/** Etiqueta 1–60 code points, NFC y recortada; sin control ni marcas bidireccionales, sin ancho cero y con al menos un carácter visible. */
export function assertCareLinkLabel(label: string): string {
  const clean = label.normalize('NFC').replace(ZERO_WIDTH_CHARS, '').trim();
  const length = [...clean].length;
  if (length < 1 || length > CARE_LINK_LABEL_MAX_CHARS || FORBIDDEN_LABEL_CHARS.test(clean)) throw invalid('label');
  return clean;
}

/** Todo fallo (inexistente, vencido, revocado) es el mismo 404 uniforme (INV-ENL15-006). */
export function resolveActiveCareLink<L extends { readonly expiresAt: string; readonly revokedAt: string | null }>(link: L | null, now: string): L {
  if (link === null || deriveCareLinkState(link, now) !== 'ACTIVE') throw new DomainError('ERR-ENL15-LINK-NOT-FOUND');
  return link;
}

/** `min(expires_at, revoked_at) + purgeDays` (REQ-ENL15-009). */
export function careLinkPurgeAfter(link: { readonly expiresAt: string; readonly revokedAt: string | null }, purgeDays: number): string {
  const base = link.revokedAt === null ? Date.parse(link.expiresAt) : Math.min(Date.parse(link.expiresAt), Date.parse(link.revokedAt));
  return isoFromEpochMs(base + purgeDays * DAY_MS);
}

/** Purgable cuando ya no está activo y `now >= purgeAfter` (borde inclusivo). */
export function isCareLinkPurgeDue(link: { readonly expiresAt: string; readonly revokedAt: string | null }, now: string, purgeDays: number): boolean {
  return deriveCareLinkState(link, now) !== 'ACTIVE' && Date.parse(now) >= Date.parse(careLinkPurgeAfter(link, purgeDays));
}
