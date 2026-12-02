/**
 * Adaptador HMAC-SHA256 de la clave de la cuota por correo (feature 017, T2421; AD-17-30, dictamen `/rama` 2026-12-01). Usa `node:crypto` (permitido en infraestructura). El secreto llega por
 * parametro en hexadecimal (>= 32 bytes, `ARGOS_SCENE_QUOTA_HMAC_SECRET`, DEDICADO: no el de auditoria); si es invalido el error no incluye el secreto ni la entrada. Sin fallback a un hash sin clave.
 *
 * @implements REQ-BUG17-014, INV-ARCH-005, INV-ARCH-006
 */

import { createHmac } from 'node:crypto';
import type { SceneQuotaKeyPort } from '../../application/ports/scene-quota-key.port.ts';
import { hasSceneQuotaKeyDomain } from '../../domain/scene/scene-quota-key.ts';

/** >= 32 bytes en hexadecimal: 64 o mas caracteres hexadecimales, en numero par (mismo patron que el secreto de auditoria). */
export const SCENE_QUOTA_SECRET_PATTERN = /^(?:[0-9a-fA-F]{2}){32,}$/;

export class HmacSceneQuotaKeyAdapter implements SceneQuotaKeyPort {
  private readonly key: Buffer;

  constructor(secretHex: string) {
    if (!SCENE_QUOTA_SECRET_PATTERN.test(secretHex)) throw new Error('Secreto HMAC de la cuota por correo invalido');
    this.key = Buffer.from(secretHex, 'hex');
    // El secreto no es enumerable ni serializable: nunca aparece en un log o en `JSON.stringify`.
    Object.defineProperty(this, 'key', { enumerable: false });
  }

  derive(input: string): string {
    if (!hasSceneQuotaKeyDomain(input)) throw new Error('La entrada de la clave de cuota debe llevar el prefijo de dominio mail: o user:');
    return createHmac('sha256', this.key).update(input, 'utf8').digest('hex');
  }
}
