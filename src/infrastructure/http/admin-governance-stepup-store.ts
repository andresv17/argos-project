/**
 * Almacén de los `StepUpGrant` de gobernanza de `/admin` (Feature 015, Bloque F, T2075; INV-ADM15-004, TRI-F-05..08; `createGovernanceStepUp`). Aparte del de 012 (`admin-stepup-store.ts`, que no se redefine).
 * Un grant está ligado a `(adminId, targetId, acción, SESIÓN de admin emisora)` (B-2: no sirve en otra sesión del mismo administrador), es de UN SOLO USO con consumo ATÓMICO (síncrono: dos peticiones
 * simultáneas con el mismo id no pueden ganar a la vez) y vive `ADMIN_STEPUP_WINDOW_MINUTES` (5). El id es CSPRNG de 24 bytes (192 bits >= 128, base64url). Vive en la MEMORIA de la instancia
 * (acotado, purga perezosa): una instancia que no lo emitió responde 403 genérico y se pide otro (falla cerrada). El grant se CONSUME aunque la precondición posterior falle (409/422); un grant presentado con
 * otra acción, objetivo o sesión se rechaza SIN quemarlo (no sirve y no se puede usar para anular el del dueño) y el de un administrador ajeno nunca se toca.
 *
 * @implements INV-ADM15-004, TRI-F-05, TRI-F-06, TRI-F-07, TRI-F-08, B-2
 */

import { randomBytes } from 'node:crypto';
import { addMillis } from '../../domain/auth/utc-timestamp.ts';
import { ADMIN_STEPUP_WINDOW_MINUTES } from '../../domain/platform/feature-012-limits.ts';
import type { GovernanceStepUpAction } from '../../application/use-cases/admin-governance-use-cases.ts';
import { AdminForbiddenError } from '../../application/use-cases/chip-dispute-admin-use-cases.ts';

const MAX_GRANTS = 5_000;
/** Cuota por administrador: al superarla se descarta el grant MÁS ANTIGUO DEL MISMO administrador (un administrador no expulsa los de otro). */
const MAX_GRANTS_PER_ADMIN = 20;

export interface GovernanceGrantBinding {
  readonly adminId: string;
  readonly targetId: string;
  readonly action: GovernanceStepUpAction;
  /** SHA-256 del identificador de la sesión de admin emisora (nunca el identificador en claro). */
  readonly sessionHash: string;
}

interface GrantRecord extends GovernanceGrantBinding {
  readonly issuedAt: string;
}

const expiryOf = (grant: GrantRecord): string => addMillis(grant.issuedAt, ADMIN_STEPUP_WINDOW_MINUTES * 60_000);

export class AdminGovernanceStepUpStore {
  private readonly grants = new Map<string, GrantRecord>();

  /** Emite un grant nuevo y devuelve su id y vencimiento. Con el almacén global lleno falla cerrado (403 genérico). */
  issue(binding: GovernanceGrantBinding, now: string, newId: () => string = () => randomBytes(24).toString('base64url')): { readonly grantId: string; readonly expiresAt: string } {
    this.purge(now);
    const own = [...this.grants.entries()].filter(([, grant]) => grant.adminId === binding.adminId);
    if (own.length >= MAX_GRANTS_PER_ADMIN) this.grants.delete(own[0]![0]); // el Map conserva el orden de inserción: el primero es el más antiguo
    if (this.grants.size >= MAX_GRANTS) throw new AdminForbiddenError();
    const grantId = newId();
    const record: GrantRecord = { ...binding, issuedAt: now };
    this.grants.set(grantId, record);
    return { grantId, expiresAt: expiryOf(record) };
  }

  /**
   * Consume el grant (UN SOLO USO, atómico) o lanza el 403 genérico: inexistente, de otro administrador, de otra acción, objetivo o sesión, usado o vencido (uno vencido se descarta). Una vez que el
   * grant válido se presenta queda consumido aunque el caso de uso falle después.
   */
  claim(grantId: string, expected: GovernanceGrantBinding, now: string): void {
    const found = this.grants.get(grantId);
    if (found === undefined || found.adminId !== expected.adminId) throw new AdminForbiddenError();
    if (now >= expiryOf(found)) {
      this.grants.delete(grantId);
      throw new AdminForbiddenError();
    }
    if (found.targetId !== expected.targetId || found.action !== expected.action || found.sessionHash !== expected.sessionHash) throw new AdminForbiddenError();
    this.grants.delete(grantId);
  }

  private purge(now: string): void {
    for (const [id, grant] of this.grants) if (now >= expiryOf(grant)) this.grants.delete(id);
  }
}
