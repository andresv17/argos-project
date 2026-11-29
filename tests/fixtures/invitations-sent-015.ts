/**
 * Apoyo de T2032 (015, Bloque C, GH #88): forma esperada de las filas salientes y puerto SUPUESTO de la tabla aditiva `co_owner_invitation_unresolved` (data-model.md, Bloque C).
 * Nada de esto existe aún: lo crea T2033. El nombre del repositorio (`coOwnerUnresolved`) y sus métodos son la API SUPUESTA por la prueba roja; si T2033 elige otra, se ajusta aquí.
 * Las pruebas no leen `claude/` (la fuente es `specs/` y el código).
 */
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import type { RepositorySet, UserAccount } from '../../src/application/ports/repositories.port.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { account, idOf } from './identity-engines.ts';

export interface UnresolvedRow {
  readonly id: string;
  readonly petId: string;
  readonly inviterUserId: string;
  readonly usernameTyped: string;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly cancelledAt: string | null;
}
export interface CoOwnerUnresolvedPort {
  insert(row: UnresolvedRow): Promise<void>;
  listByPet(petId: string): Promise<UnresolvedRow[]>;
  listAll(): Promise<UnresolvedRow[]>;
}
/** Puerto supuesto; `undefined` hoy (la prueba falla al usarlo, que es la razón roja esperada). */
export const unresolvedPort = (r: RepositorySet): CoOwnerUnresolvedPort => (r as unknown as { coOwnerUnresolved: CoOwnerUnresolvedPort }).coOwnerUnresolved;
export const insertUnresolved = (deps: ApplicationDeps, row: UnresolvedRow): Promise<void> => deps.uow.runInTransaction((r) => unresolvedPort(r).insert(row));
export const allUnresolved = (deps: ApplicationDeps): Promise<UnresolvedRow[]> => deps.uow.runInTransaction((r) => unresolvedPort(r).listAll());

export interface SentRow {
  readonly id: string;
  readonly username: string | null;
  readonly ownerNotice: 'SENT_BY_OTHER_OWNER' | null;
  readonly status: 'INVITED' | 'EXPIRED' | 'CANCELLED' | 'DECLINED';
  readonly sentAt: string;
  readonly expiresAt: string;
  readonly canCancel: boolean;
}

const SCHEMA = JSON.parse(readFileSync(new URL('../../specs/015-invitaciones-cuidador-qr-admin/contracts/schemas/invitations-sent.schema.json', import.meta.url), 'utf8')) as { $id: string };
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(SCHEMA);
/** Errores de validación contra `SentInvitationList` 0.3.0 (vacío = válido). */
export function sentListErrors(value: unknown): string[] {
  const validate = ajv.getSchema(`${SCHEMA.$id}#/$defs/SentInvitationList`)!;
  return validate(value) ? [] : (validate.errors ?? []).map((e) => `${e.instancePath} ${e.message}`);
}
export function suggestionListErrors(value: unknown): string[] {
  const validate = ajv.getSchema(`${SCHEMA.$id}#/$defs/PetInviteeSuggestionList`)!;
  return validate(value) ? [] : (validate.errors ?? []).map((e) => `${e.instancePath} ${e.message}`);
}

/** Cuentas extra: 10 candidatos con prefijo `sug.`, uno PENDING con el mismo prefijo, `Ana_Lopez` de caja mixta. */
export const SUGGESTED: readonly UserAccount[] = Array.from({ length: 10 }, (_, i) => account(idOf(300 + i), `sug.${String(i + 1).padStart(2, '0')}`, 'Clave2026x!', `sug${i}@example.test`));
export const PENDING_SUG: UserAccount = { ...account(idOf(320), 'sug.pendiente', 'Clave2026x!', 'sugp@example.test'), accountStatus: 'PENDING' };
export const PENDING_ANA: UserAccount = { ...account(idOf(322), 'ana.pendiente', 'Clave2026x!', 'anap@example.test'), accountStatus: 'PENDING' };
export const ANA_LOWER = account(idOf(330), 'ana_lopez', 'Clave2026x!', 'ana1@example.test');
export const ANA_MIXED = account(idOf(331), 'Ana_Lopez', 'Clave2026x!', 'ana2@example.test');
