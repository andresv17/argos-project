/**
 * Utilidades de las pruebas ROJAS de la cuota por correo (feature 017, T2420; AD-17-30, dictamen `/rama` 2026-12-01; `/keymaker`). Los modulos de T2421 (`domain/scene/scene-quota-key`,
 * `infrastructure/adapters/hmac-scene-quota-key.adapter`, repositorio `sceneEmailQuota`) aun NO existen: se cargan por import dinamico con ruta en variable (tsc no la resuelve) para que cada
 * prueba falle por su causa real. Solo correos y secretos FICTICIOS; ninguna prueba escribe trazas con correos reales (criterio (e) del acta).
 */
import { createHmac } from 'node:crypto';
import type { RepositorySet } from '../../src/application/ports/repositories.port.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { loadModule } from './scene-limits-a2-017.ts';

export const QUOTA_KEY_DOMAIN_MODULE = '../../src/domain/scene/scene-quota-key.ts';
export const QUOTA_KEY_ADAPTER_MODULE = '../../src/infrastructure/adapters/hmac-scene-quota-key.adapter.ts';
export const MAINTENANCE_MODULE = '../../src/application/use-cases/maintenance-use-cases.ts';

/** Secreto de PRUEBA (32 bytes en hex), distinto del de auditoria. */
export const QUOTA_SECRET = 'c3'.repeat(32);
export const OTHER_QUOTA_SECRET = '5a'.repeat(32);
export const AUDIT_LIKE_SECRET = '1f'.repeat(32);

/** Contrato del repositorio `sceneEmailQuota` (T2421), visto sin tipar. */
export interface EmailQuotaRepoView {
  used(emailKey: string, windowKey: string): Promise<number>;
  consume(input: { emailKey: string; windowKey: string; max: number; now: string }): Promise<boolean>;
  deleteByKey(emailKey: string): Promise<number>;
  purgeExpired(current: { DAY: string; WEEK: string; MONTH: string }): Promise<number>;
}

export const quotaRepo = (r: RepositorySet): EmailQuotaRepoView => {
  const repo = (r as unknown as { sceneEmailQuota?: EmailQuotaRepoView }).sceneEmailQuota;
  if (repo === undefined) throw new Error('falta el repositorio sceneEmailQuota en el RepositorySet (T2421)');
  return repo;
};

export interface QuotaKeyPortView {
  derive(input: string): string;
}

export async function newKeyPort(secret: string = QUOTA_SECRET): Promise<QuotaKeyPortView> {
  const mod = await loadModule<{ HmacSceneQuotaKeyAdapter?: new (secretHex: string) => QuotaKeyPortView }>(QUOTA_KEY_ADAPTER_MODULE);
  if (mod.HmacSceneQuotaKeyAdapter === undefined) throw new Error('falta HmacSceneQuotaKeyAdapter');
  return new mod.HmacSceneQuotaKeyAdapter(secret);
}

export interface KeyInputIdentity {
  readonly userId: string;
  readonly email: string | null;
}
export async function keyInputOf(identity: KeyInputIdentity): Promise<string> {
  const mod = await loadModule<{ sceneQuotaKeyInput?: (identity: KeyInputIdentity) => string }>(QUOTA_KEY_DOMAIN_MODULE);
  if (mod.sceneQuotaKeyInput === undefined) throw new Error('falta sceneQuotaKeyInput');
  return mod.sceneQuotaKeyInput(identity);
}

/** HMAC independiente (referencia del contrato): `HMAC-SHA256(secreto en hex, entrada)` en hex minusculas de 64 caracteres. */
export const referenceKey = (input: string, secret: string = QUOTA_SECRET): string => createHmac('sha256', Buffer.from(secret, 'hex')).update(input, 'utf8').digest('hex');

/** Deps con el puerto de claves de la cuota por correo conectado (T2421 tambien lo conecta en `createDeps`). */
export async function withQuotaKey(deps: ApplicationDeps, secret: string = QUOTA_SECRET): Promise<ApplicationDeps> {
  return { ...deps, sceneQuotaKey: await newKeyPort(secret) } as unknown as ApplicationDeps;
}

/** Clave hex de 64 caracteres con el prefijo dado (para sembrar filas sin pasar por el HMAC). */
export const hexKey = (n: number): string => n.toString(16).padStart(64, '0');

/**
 * T2417 (017, AD-17-30): ayuda de las suites 006/009 que publican con `publishImage` DIRECTO (sin pasar por T2): con el modelo por correo la cuota propia vive en `scene_email_quota_usage`, asi que
 * quien siembra una publicacion exitosa debe sumar tambien su unidad a la fila del correo del usuario (la misma que consume T2 en `RunSceneGenerationUseCase`).
 */
export async function spendOwnQuota(deps: ApplicationDeps, userId: string, windowKey: string, now: string, units = 1): Promise<void> {
  const { sceneQuotaKeyOf } = await import('../../src/application/use-cases/scene-email-quota-support.ts');
  await deps.uow.runInTransaction(async (r) => {
    const emailKey = await sceneQuotaKeyOf(deps, r, userId);
    for (let i = 0; i < units; i += 1) await r.sceneEmailQuota.consume({ emailKey, windowKey, max: Number.MAX_SAFE_INTEGER, now });
  });
}

/** Unidades consumidas por la cuenta en la ventana (misma clave que usa la generacion). */
export async function ownQuotaUsed(deps: ApplicationDeps, userId: string, windowKey: string): Promise<number> {
  const { sceneQuotaKeyOf } = await import('../../src/application/use-cases/scene-email-quota-support.ts');
  return deps.uow.runInTransaction(async (r) => r.sceneEmailQuota.used(await sceneQuotaKeyOf(deps, r, userId), windowKey));
}
