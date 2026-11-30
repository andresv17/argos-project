import { afterEach, describe, expect, it } from 'vitest';
import type { NotificationRecord } from '../../src/application/ports/notification.port.ts';
import { runMaintenance } from '../../src/application/use-cases/maintenance-use-cases.ts';
import { AddDewormingUseCase, AddVaccinationUseCase, UpdateRecordUseCase } from '../../src/application/use-cases/record-use-cases.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import * as limits from '../../src/domain/platform/feature-016-limits.ts';
import { ANDRES, ENGINE_FACTORIES, MARIA, NOW, PET, makeCoOwners, type Engine012 } from '../fixtures/co-ownership-012.ts';
import { NOTICE, T0, emergencyCases, emergencyDeps, sha256 } from '../fixtures/emergency-012.ts';

/**
 * T2241 (Feature 016, Bloque D, GH #95; PRUEBAS ROJAS hasta T2243; `/keymaker`): eventos de SALUD Y QR (`REQ-EMI16-005`, `REQ-EMI16-008`, `REQ-EMI16-009`, `REQ-EMI16-010`, `REQ-EMI16-011`).
 * Barrido `VACCINE_DUE_SOON`/`DEWORMING_DUE_SOON` con ventana de ancla [now, now + 15 d] (enmienda de Morpheus: las vencidas son OVERDUE y no se avisan), purga a vencimiento + 15 d = 0 filas,
 * `CHIP_CLAIM_RECEIVED` con más de 14 d sin reconciliar, tope de 500 sin reemisiones (`NOTIFICATION_SWEEP_PROTECT_DAYS`), `QR_AUTO_DEACTIVATED` y `QR_SCANNED` best-effort con bucket fijo.
 * Memoria y SQLite (PostgreSQL se omite sin `TEST_DATABASE_URL`, sin marcarse verde).
 *
 * @implements REQ-EMI16-005, REQ-EMI16-008, REQ-EMI16-009, REQ-EMI16-010, REQ-EMI16-011, INV-NOT16-006
 * Cubre SC-016-012, SC-016-026, SC-016-028; EDGE-016-008, EDGE-016-029, EDGE-016-030, EDGE-016-032
 */
let engine: Engine012 | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});

const DAY = 86_400_000;
const all = (e: Engine012): Promise<NotificationRecord[]> => e.run((r) => r.notifications.listAll());
const ofType = (rows: readonly NotificationRecord[], type: string): NotificationRecord[] => rows.filter((n) => n.type === type);
const recipientsOf = (rows: readonly NotificationRecord[]): string[] => rows.map((n) => n.recipientUserId).sort();
const SWEEP_TYPES = ['CARE_ROUTINE_OVERDUE', 'CARE_LINK_EXPIRING', 'VACCINE_DUE_SOON', 'DEWORMING_DUE_SOON', 'CHIP_CLAIM_RECEIVED'];

describe('T2241 constantes derivadas del Bloque D', () => {
  it('[REQ-EMI16-008][REQ-EMI16-009] NOTIFICATION_SWEEP_PROTECT_DAYS = LOOKBACK + 15 = 29 (< 30) y QR_SCANNED_COALESCE_MINUTES = 60 se declaran en feature-016-limits.ts', () => {
    const declared = limits as Record<string, unknown>;
    expect(declared['NOTIFICATION_SWEEP_PROTECT_DAYS']).toBe(29);
    expect(declared['NOTIFICATION_SWEEP_PROTECT_DAYS']).toBe(limits.NOTIFICATION_SWEEP_LOOKBACK_DAYS + 15);
    expect(declared['QR_SCANNED_COALESCE_MINUTES']).toBe(60);
  });
});

for (const factory of ENGINE_FACTORIES) {
  describe.skipIf(!factory.enabled)(`T2241 emisión de Salud y QR (${factory.name})`, { timeout: 120_000 }, () => {
    const boot = async (coOwner = true) => {
      engine = await factory.make();
      if (coOwner) await makeCoOwners(engine, [MARIA]);
      else engine.setNow(NOW);
      return engine;
    };
    const vaccine = (deps: ApplicationDeps, nextBoosterAt: string, name = 'Rabia') =>
      (new AddVaccinationUseCase(deps).execute(ANDRES, PET, { vaccineName: name, appliedAt: '2026-11-20', nextBoosterAt }) as unknown as Promise<{ record: { id: string } }>).then((v) => v.record.id);
    const deworm = (deps: ApplicationDeps, nextSuggestedDoseAt: string) =>
      (new AddDewormingUseCase(deps).execute(ANDRES, PET, { productBrand: 'Marca', dewormingType: 'INTERNAL', appliedAt: '2026-11-20', nextSuggestedDoseAt }) as unknown as Promise<{ record: { id: string } }>).then((v) => v.record.id);
    // `now` de las pruebas del barrido: 2026-11-26T11:00Z (civil 2026-11-26): +15 d = 2026-12-11, +16 d = 2026-12-12.

    describe('barrido DUE_SOON (REQ-EMI16-005, REQ-EMI16-008, REQ-EMI16-011)', () => {
      it('[SC-016-012] una vacuna a 10 días avisa UNA vez a los titulares (clave con id, fecha de vencimiento y umbral) y el barrido repetido no duplica', async () => {
        const e = await boot();
        const id = await vaccine(e.deps, '2026-12-06');
        await runMaintenance(e.deps);
        const rows = ofType(await all(e), 'VACCINE_DUE_SOON');
        expect(recipientsOf(rows)).toEqual([ANDRES, MARIA].sort());
        for (const row of rows) {
          expect(row).toMatchObject({ category: 'HEALTH_QR', targetKind: 'PET_RECORDS', targetRef: PET, petId: PET, sourceId: null, actorUserId: null });
          expect(row.dedupeKey).toMatch(new RegExp(`^VACCINE_DUE_SOON:${id}:2026-12-06:\\d+$`));
          expect(Object.keys(row.params).sort()).toEqual(['occurredAt', 'petName']);
        }
        await runMaintenance(e.deps);
        await runMaintenance(e.deps);
        expect(ofType(await all(e), 'VACCINE_DUE_SOON')).toHaveLength(rows.length);
      });

      it('[SC-016-012] DEWORMING_DUE_SOON sigue la misma regla: una vez por (registro, fecha, umbral)', async () => {
        const e = await boot();
        const id = await deworm(e.deps, '2026-12-01');
        await runMaintenance(e.deps);
        await runMaintenance(e.deps);
        const rows = ofType(await all(e), 'DEWORMING_DUE_SOON').filter((n) => n.petId === PET);
        expect(recipientsOf(rows)).toEqual([ANDRES, MARIA].sort());
        expect(rows.every((n) => new RegExp(`^DEWORMING_DUE_SOON:${id}:2026-12-01:\\d+$`).test(n.dedupeKey))).toBe(true);
      });

      it('[EDGE-016-030] editar la fecha de la vacuna genera un aviso NUEVO para la fecha real (la fecha va en la clave) sin duplicar el anterior', async () => {
        const e = await boot();
        const id = await vaccine(e.deps, '2026-12-06');
        await runMaintenance(e.deps);
        const first = ofType(await all(e), 'VACCINE_DUE_SOON');
        expect(first.length).toBeGreaterThan(0);
        await new UpdateRecordUseCase(e.deps).execute(ANDRES, PET, 'vaccinations', id, { collection: 'vaccinations', nextBoosterAt: '2026-12-09' }, 0);
        await runMaintenance(e.deps);
        await runMaintenance(e.deps);
        const keys = ofType(await all(e), 'VACCINE_DUE_SOON').map((n) => n.dedupeKey);
        const perRecipient = ofType(await all(e), 'VACCINE_DUE_SOON').map((n) => `${n.recipientUserId}|${n.dedupeKey}`);
        expect(new Set(perRecipient).size).toBe(perRecipient.length);
        expect(keys.filter((k) => k.includes(':2026-12-06:')).length).toBe(first.length);
        expect(keys.filter((k) => k.includes(':2026-12-09:')).length).toBe(first.length);
      });

      it('[REQ-EMI16-008][enmienda Morpheus] ventana de ancla [now, now + 15 d]: vence en now + 15 d SÍ avisa; en now + 16 d y ya vencida (OVERDUE) NO', async () => {
        const e = await boot();
        const edge = await vaccine(e.deps, '2026-12-11', 'Edge15');
        await vaccine(e.deps, '2026-12-12', 'Edge16');
        await vaccine(e.deps, '2026-11-25', 'Vencida');
        await runMaintenance(e.deps);
        const keys = ofType(await all(e), 'VACCINE_DUE_SOON').map((n) => n.dedupeKey);
        expect(keys.length).toBeGreaterThan(0);
        expect(keys.every((k) => k.startsWith(`VACCINE_DUE_SOON:${edge}:2026-12-11:`))).toBe(true);
      });

      it('[EDGE-016-029][SC-016-028] purga a vencimiento + 15 d = 0 filas: a esa fecha el barrido no recrea un aviso de una vacuna cuya fila ya se purgó', async () => {
        const e = await boot();
        await vaccine(e.deps, '2026-12-11'); // nace como pronto en vencimiento − 15 d (hoy) ...
        e.setNow('2026-12-26T11:00:00.000Z'); // ... y la purga la borra como pronto en vencimiento + 15 d: el barrido de entonces no la recrea
        await runMaintenance(e.deps);
        expect(ofType(await all(e), 'VACCINE_DUE_SOON')).toHaveLength(0);
        await runMaintenance(e.deps);
        expect(ofType(await all(e), 'VACCINE_DUE_SOON')).toHaveLength(0);
      });

      it('[EDGE-016-029][SC-016-028] CARE_ROUTINE_OVERDUE y CHIP_CLAIM_RECEIVED conservan la ventana >= now − 14 d: una reclamación creada hace más de 14 d no se reconcilia', async () => {
        const e = await boot();
        e.setNow('2026-12-20T11:00:00.000Z'); // la reclamación de más abajo se crea 15 d antes
        const old = '2026-12-05T10:00:00.000Z';
        const claimId = await seedPendingChipClaim(e, old);
        await runMaintenance(e.deps);
        const rows = ofType(await all(e), 'CHIP_CLAIM_RECEIVED').filter((n) => n.dedupeKey === `CHIP_CLAIM_RECEIVED:${claimId}`);
        expect(rows).toHaveLength(0);
        // control: dentro de la ventana SÍ se reconcilia (rojo hoy solo si la base de C cambiara; aquí fija el contorno)
        const fresh = await seedPendingChipClaim(e, '2026-12-10T10:00:00.000Z');
        await runMaintenance(e.deps);
        expect(ofType(await all(e), 'CHIP_CLAIM_RECEIVED').some((n) => n.dedupeKey === `CHIP_CLAIM_RECEIVED:${fresh}`)).toBe(true);
      });
    });

    describe('tope de 500 y barrido (REQ-EMI16-010, SC-016-028)', () => {
      const filler = (n: number, createdAt: string, readAt: string | null, userId: string): NotificationRecord => ({
        id: `f0000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
        recipientUserId: userId,
        category: 'ACTIVITY',
        type: 'RECORD_CREATED',
        targetKind: 'PET_RECORDS',
        targetRef: PET,
        petId: PET,
        householdId: null,
        sourceId: null,
        params: { petName: 'Argos', actorLabel: 'x' },
        dedupeKey: `RECORD_CREATED:filler-${n}`,
        createdAt,
        readAt,
        resolvedAt: null,
        actorUserId: null,
      });

      it('[REQ-EMI16-010] 500 filas por destinatario + barrido repetido = 0 reemisiones: el tope no expulsa filas de barrido de menos de 29 días, leídas o no', async () => {
        const e = await boot();
        await vaccine(e.deps, '2026-12-06');
        await runMaintenance(e.deps);
        const sweepRows = ofType(await all(e), 'VACCINE_DUE_SOON').filter((n) => n.recipientUserId === MARIA);
        expect(sweepRows).toHaveLength(1);
        await e.run(async (r) => {
          await r.notifications.markRead(sweepRows[0]!.id, MARIA, NOW); // leída: el candidato MÁS barato de descartar
          for (let n = 1; n <= 520; n += 1) await r.notifications.insert(filler(n, `2026-11-26T11:${String(n % 60).padStart(2, '0')}:00.000Z`, null, MARIA), limits.NOTIFICATION_MAX_PER_RECIPIENT);
        });
        const mine = (await all(e)).filter((n) => n.recipientUserId === MARIA);
        expect(mine.length).toBeLessThanOrEqual(limits.NOTIFICATION_MAX_PER_RECIPIENT);
        expect(mine.some((n) => n.dedupeKey === sweepRows[0]!.dedupeKey)).toBe(true); // el tope NO la expulsó
        const before = mine.filter((n) => n.type === 'VACCINE_DUE_SOON').length;
        await runMaintenance(e.deps);
        await runMaintenance(e.deps);
        const after = (await all(e)).filter((n) => n.recipientUserId === MARIA);
        expect(after.filter((n) => n.type === 'VACCINE_DUE_SOON')).toHaveLength(before); // 0 reemisiones
        expect(after.length).toBeLessThanOrEqual(limits.NOTIFICATION_MAX_PER_RECIPIENT);
      });

      it('[REQ-EMI16-010] pasado NOTIFICATION_SWEEP_PROTECT_DAYS una fila de barrido SÍ es descartable por el tope; una ACTION_REQUIRED abierta nunca', async () => {
        const e = await boot();
        const OLD = '2026-10-20T10:00:00.000Z'; // más de 29 d antes de `now` (2026-11-26)
        const oldSweep: NotificationRecord = { ...filler(900, OLD, NOW, MARIA), type: 'VACCINE_DUE_SOON', category: 'HEALTH_QR', params: { petName: 'Argos', occurredAt: OLD }, dedupeKey: 'VACCINE_DUE_SOON:old:2026-10-30:15' };
        const open: NotificationRecord = { ...filler(901, OLD, null, MARIA), type: 'OWNER_REQUEST_PENDING', category: 'ACTION_REQUIRED', targetKind: 'SOLICITUDES', targetRef: 'aprobaciones', petId: null, params: {}, dedupeKey: 'OWNER_REQUEST_PENDING:abierta', sourceId: 'abierta' };
        await e.run(async (r) => {
          await r.notifications.insert(oldSweep, limits.NOTIFICATION_MAX_PER_RECIPIENT);
          await r.notifications.insert(open, limits.NOTIFICATION_MAX_PER_RECIPIENT);
          for (let n = 1; n <= 520; n += 1) await r.notifications.insert(filler(n, `2026-11-26T11:${String(n % 60).padStart(2, '0')}:00.000Z`, null, MARIA), limits.NOTIFICATION_MAX_PER_RECIPIENT);
        });
        const mine = (await all(e)).filter((n) => n.recipientUserId === MARIA);
        expect(mine.some((n) => n.dedupeKey === 'VACCINE_DUE_SOON:old:2026-10-30:15')).toBe(false);
        expect(mine.some((n) => n.dedupeKey === 'OWNER_REQUEST_PENDING:abierta')).toBe(true);
      });
    });

    describe('QR (REQ-EMI16-005, REQ-EMI16-009, INV-NOT16-006, SC-016-026)', () => {
      /** Ficha activa con teléfono y alergias; las emisiones best-effort se capturan en `deferred` y se ejecutan a mano. */
      const bootQr = async (extra: Partial<ApplicationDeps> = {}) => {
        const e = await boot();
        const deferred: Array<() => Promise<void>> = [];
        const logs: string[] = [];
        const withHooks: Pick<Engine012, 'deps'> = { deps: { ...e.deps, ...extra, emitAfterResponse: (task) => void deferred.push(task), structuredLog: { warn: (m: string, f?: unknown) => void logs.push(m + JSON.stringify(f ?? {})), info: () => undefined, error: (m: string) => void logs.push(m) } } as ApplicationDeps };
        const use = emergencyCases(emergencyDeps(withHooks));
        await use.updatePhone(ANDRES, '+573001112233');
        await use.setConsent(ANDRES, PET, { visible: true, noticeVersion: NOTICE });
        await use.updateAllergies(ANDRES, PET, ['Penicilina']);
        const { token } = (await use.activate(ANDRES, PET)) as { token: string };
        deferred.length = 0; // lo emitido al activar no cuenta
        const run = async (): Promise<void> => {
          for (const task of deferred.splice(0)) await task();
        };
        return { e, use, token, deferred, logs, run, deps: withHooks.deps };
      };
      const scans = async (e: Engine012) => ofType(await all(e), 'QR_SCANNED');
      const BUCKET_MS = 60 * 60_000;

      it('[SC-016-026][EDGE-016-008] un escaneo válido avisa a los titulares DESPUÉS de la respuesta (en UoW propia): antes de ejecutar la tarea diferida no hay fila', async () => {
        const { e, use, token, deferred, run } = await bootQr();
        e.setNow('2026-11-26T11:10:00.000Z');
        const view = await use.publicView(token);
        expect(view['petName']).toBe('Argos');
        expect(deferred).toHaveLength(1);
        expect(await scans(e)).toHaveLength(0);
        await run();
        const rows = await scans(e);
        expect(recipientsOf(rows)).toEqual([ANDRES, MARIA].sort());
        expect(rows.every((n) => n.category === 'HEALTH_QR' && n.targetKind === 'PET_QR' && n.targetRef === PET && n.actorUserId === null)).toBe(true);
      });

      it('[EDGE-016-008][REQ-EMI16-011] bucket FIJO de 60 min: cinco escaneos en el mismo bucket = una tarea y una fila por destinatario; otro bucket (aunque a < 60 min) = otra fila', async () => {
        const { e, use, token, deferred, run } = await bootQr();
        for (const at of ['11:10', '11:20', '11:30', '11:40', '11:59']) {
          e.setNow(`2026-11-26T${at}:00.000Z`);
          await use.publicView(token);
        }
        expect(deferred).toHaveLength(1); // coalescencia EN MEMORIA antes de tocar la DB
        await run();
        expect(await scans(e)).toHaveLength(2);
        e.setNow('2026-11-26T12:01:00.000Z'); // 2 min después del último escaneo, pero en el bucket siguiente
        await use.publicView(token);
        await run();
        const rows = await scans(e);
        expect(rows).toHaveLength(4);
        const bucket = (iso: string): number => Math.floor(Date.parse(iso) / BUCKET_MS);
        for (const row of rows) expect(row.dedupeKey).toMatch(new RegExp(`^QR_SCANNED:[^:]+:(${bucket('2026-11-26T11:10:00.000Z')}|${bucket('2026-11-26T12:01:00.000Z')})$`));
      });

      it('[SC-016-026][INV-NOT16-006] un token inválido, mal formado o de una ficha desactivada NO programa tarea ni escribe nada', async () => {
        const { e, use, token, deferred, run } = await bootQr();
        e.setNow('2026-11-26T11:10:00.000Z');
        for (const bad of ['x'.repeat(43), 'corto', '', token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A')]) await expect(use.publicView(bad)).rejects.toBeInstanceOf(Error);
        await use.deactivate(ANDRES, PET);
        deferred.length = 0;
        await expect(use.publicView(token)).rejects.toBeInstanceOf(Error);
        expect(deferred).toHaveLength(0);
        await run();
        expect(await scans(e)).toHaveLength(0);
      });

      it('[SC-016-026][INV-NOT16-006] sin IP, agente ni ubicación; ni token ni hash en dedupe_key ni params; solo fecha y hora', async () => {
        const { e, use, token, run } = await bootQr();
        e.setNow('2026-11-26T11:10:00.000Z');
        await use.publicView(token);
        await run();
        const rows = await scans(e);
        expect(rows.length).toBeGreaterThan(0);
        const text = JSON.stringify(rows);
        for (const secret of [token, sha256(token), '127.0.0.1', 'user-agent', 'latitude', '"ip"', 'ua']) expect(text.toLowerCase()).not.toContain(secret.toLowerCase());
        for (const row of rows) {
          expect(Object.keys(row.params).sort()).toEqual(['occurredAt', 'petName']);
          expect(row.dedupeKey).toMatch(/^QR_SCANNED:[^:]+:\d+$/);
          expect(row.sourceId).toBeNull();
        }
      });

      it('[SC-016-026][REQ-EMI16-009] un fallo de la emisión no altera la respuesta del QR y se registra sin identificadores', async () => {
        const { e, use, token, deferred, logs, run } = await bootQr({ notificationIds: { nextId: () => { throw new Error('fallo de emisión simulado'); } } } as Partial<ApplicationDeps>);
        e.setNow('2026-11-26T11:10:00.000Z');
        const view = await use.publicView(token);
        expect(view['criticalAllergies']).toEqual(['Penicilina']);
        expect(deferred).toHaveLength(1);
        await expect(run()).resolves.toBeUndefined(); // la tarea guardada no propaga
        expect(await scans(e)).toHaveLength(0);
        expect(logs.some((l) => l.includes('notification.best_effort_failed'))).toBe(true);
        expect(logs.join('\n')).not.toContain(token);
        expect(logs.join('\n')).not.toContain(PET);
      });

      it('[SC-012-086][REQ-EMI16-005][REQ-EMI16-009] la desactivación AUTOMÁTICA de la ficha avisa a los titulares (QR_AUTO_DEACTIVATED, best-effort, clave por ficha y fecha, sin token ni hash)', async () => {
        const { e, use, token, deferred, run } = await bootQr();
        e.setNow('2026-11-26T12:00:00.000Z');
        const changed = await use.updatePhone(ANDRES, null); // el titular borra su teléfono: invalida el consentimiento; con alergias la ficha sigue ON ...
        void changed;
        await use.updateAllergies(ANDRES, PET, []); // ... y vaciar las alergias sin teléfono la apaga (AUTO_GUARD_LOST)
        await run();
        void deferred;
        const rows = ofType(await all(e), 'QR_AUTO_DEACTIVATED');
        expect(rows.length).toBeGreaterThan(0);
        expect(rows.some((n) => n.recipientUserId === MARIA)).toBe(true);
        for (const row of rows) {
          expect(row).toMatchObject({ category: 'HEALTH_QR', targetKind: 'PET_QR', targetRef: PET, petId: PET });
          expect(row.dedupeKey).toMatch(/^QR_AUTO_DEACTIVATED:[^:]+:\d{4}-\d{2}-\d{2}$/);
          expect(JSON.stringify(row)).not.toContain(token);
          expect(JSON.stringify(row)).not.toContain(sha256(token));
        }
        const count = rows.length;
        await use.updateAllergies(ANDRES, PET, []);
        await run();
        expect(ofType(await all(e), 'QR_AUTO_DEACTIVATED')).toHaveLength(count); // idempotente por (ficha, fecha)
      });
    });

    describe('barrido por lotes (EDGE-016-032)', () => {
      it('[EDGE-016-032] el barrido de salud usa UoW por lote con lock_timeout corto y el fallo de un lote no aborta el mantenimiento', async () => {
        const e = await boot();
        await vaccine(e.deps, '2026-12-06');
        const timeouts: Array<number | undefined> = [];
        let failedOnce = false;
        const spied: ApplicationDeps = {
          ...e.deps,
          uow: {
            ...e.deps.uow,
            runInTransaction: (work, options) => {
              timeouts.push(options?.lockTimeoutMs);
              if (options?.lockTimeoutMs !== undefined && !failedOnce) {
                failedOnce = true;
                return Promise.reject(Object.assign(new Error('lock_timeout'), { code: '55P03' }));
              }
              return e.deps.uow.runInTransaction(work, options);
            },
          },
        };
        const firstPass = await runMaintenance(spied); // el fallo del primer lote no aborta
        expect(Object.keys(firstPass).length).toBeGreaterThan(0);
        await runMaintenance(spied); // la siguiente pasada reintenta y completa
        expect(timeouts.filter((t) => t === limits.NOTIFICATION_SWEEP_LOCK_TIMEOUT_MS).length).toBeGreaterThan(1);
        expect(ofType(await all(e), 'VACCINE_DUE_SOON').length).toBeGreaterThan(0); // rojo hoy: el barrido de salud no existe
        void T0;
        void SWEEP_TYPES;
      });
    });
  });
}

/** Reclamación de co-propiedad PENDING creada en `createdAt` (para la reconciliación de CHIP_CLAIM_RECEIVED). */
async function seedPendingChipClaim(e: Engine012, createdAt: string): Promise<string> {
  const id = `c1a10000-0000-4000-8000-${String(Math.floor(Date.parse(createdAt) / 1000) % 1_000_000_000_000).padStart(12, '0')}`;
  await e.run(async (r) => {
    const store = r as unknown as { ownerRequests: { insert(row: Record<string, unknown>): Promise<unknown> } };
    await store.ownerRequests.insert({ id, action: 'CLAIM_CO_OWNERSHIP', version: 1, petId: PET, petVersion: 1, requesterUserId: MARIA, requesterPseudonym: null, targetUserId: null, targetUsernameSealed: null, targetResponse: null, triggerRequestIds: null, status: 'PENDING', approverSet: [ANDRES], approvals: [], rejectedBy: null, rejectedByPseudonym: null, message: null, createdAt, expiresAt: new Date(Date.parse(createdAt) + 30 * DAY).toISOString(), decidedAt: null, staleReason: null, disputeReason: null, chipLast4: '3456', chipHmac: sha256(id), frozenUntil: null, freezeExtendedAt: null, slaDueAt: null, escalatedAt: null, resolvedAt: null });
  });
  return id;
}
