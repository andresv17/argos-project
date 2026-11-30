import { afterEach, describe, expect, it } from 'vitest';
import type { NotificationRecord } from '../../src/application/ports/notification.port.ts';
import type { OwnerRequestRecord } from '../../src/application/ports/co-ownership.port.ts';
import type { RepositorySet } from '../../src/application/ports/repositories.port.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { RegisterPetUseCase } from '../../src/application/use-cases/pet-use-cases.ts';
import { InviteMemberUseCase, RespondInvitationUseCase } from '../../src/application/use-cases/household-use-cases.ts';
import { CancelOwnerRequestUseCase } from '../../src/application/use-cases/owner-request-use-cases.ts';
import { CreateChipClaimUseCase } from '../../src/application/use-cases/chip-claim-use-cases.ts';
import { asMembers, emitNotifications } from '../../src/application/use-cases/notification-emitter.ts';
import { notifyAbsenceAgainstMe, notifyDisputeOpened, notifyDisputeResolved } from '../../src/application/use-cases/ownership-notifications.ts';
import { runMaintenance } from '../../src/application/use-cases/maintenance-use-cases.ts';
import { NOTIFICATION_MAX_PER_RECIPIENT } from '../../src/domain/platform/feature-016-limits.ts';
import { ANDRES, ARGOS, CARLOS, ENGINE_FACTORIES, LUCIA, MARIA, NOW, PET, cases, codeOf, coOwnerRows, makeCoOwners, requestRows, unshare, usernameOf, type Engine012 } from '../fixtures/co-ownership-012.ts';
import { CHIP_A, CHIP_B, CHIP_FREE } from '../fixtures/chip-012.ts';
import { HOUSEHOLD_ID } from '../fixtures/share-harness.ts';

/**
 * T2231 (Feature 016, Bloque C, GH #95; PRUEBAS ROJAS hasta T2232/T2233; `/keymaker`): EMISIÓN de los avisos de Acción requerida, ejecutada sobre memoria y SQLite (PostgreSQL se omite sin `TEST_DATABASE_URL`).
 * Una fila por destinatario autorizado y ninguna para el autor ni para cuentas no ACTIVE; atomicidad (revertir la mutación no deja aviso; `params` inválido omite la fila SIN abortar); idempotencia por
 * `dedupe_key`; tope de 500 por destinatario (descarta primero lo leído); resolución por `source_id` con dos mascotas y la MISMA ancla (`EDGE-016-025`); clase dirigida sin mascota ni nombre; matriz tipo × rol;
 * `CHIP_CLAIM_RECEIVED` posterior a la respuesta con la misma ruta síncrona para chip existente e inexistente (espías, no reloj); etiquetas con microchip o teléfono rechazadas; `actor_user_id` nulo tras la baja
 * del actor (`Q16-16` = B; la SUSTITUCIÓN de `actorLabel` por «Un miembro de tu Tipi» es de T2282, Bloque G).
 *
 * @implements REQ-EMI16-001, REQ-EMI16-002, REQ-EMI16-006, REQ-EMI16-007, REQ-EMI16-009, REQ-EMI16-010, REQ-EMI16-011, INV-NOT16-001, INV-NOT16-004, INV-NOT16-007
 * Cubre SC-016-008, SC-016-009, SC-016-013, SC-016-014, SC-016-022, SC-016-026, SC-016-028; EDGE-016-006, EDGE-016-007, EDGE-016-015, EDGE-016-016, EDGE-016-021, EDGE-016-025, EDGE-016-027, EDGE-016-028, EDGE-016-034, EDGE-016-038
 */
let engine: Engine012 | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});

const EIGHT_DAYS = '2026-12-04T10:00:00.000Z';
const all = (e: Engine012): Promise<NotificationRecord[]> => e.run((r) => r.notifications.listAll());
const ofType = (rows: readonly NotificationRecord[], type: string): NotificationRecord[] => rows.filter((n) => n.type === type);
const recipientsOf = (rows: readonly NotificationRecord[]): string[] => rows.map((n) => n.recipientUserId).sort();
const open = (rows: readonly NotificationRecord[]): NotificationRecord[] => rows.filter((n) => n.category === 'ACTION_REQUIRED' && n.resolvedAt === null);
const REG = (name: string, microchipId: string) => ({ name, species: 'CANINE', breed: 'Mestizo', birthDate: '2024-06-01', sex: 'MALE', microchipId });

/** Registra un espía sobre TODA llamada a repositorios de una transacción (`repo.método`) y, aparte, las tareas posteriores a la respuesta. */
function spied(deps: ApplicationDeps): { deps: ApplicationDeps; calls: string[]; deferred: Array<() => Promise<void>> } {
  const calls: string[] = [];
  const deferred: Array<() => Promise<void>> = [];
  const wrap = (repositories: RepositorySet): RepositorySet =>
    new Proxy(repositories, {
      get(target, repoName) {
        const repo = Reflect.get(target, repoName) as unknown;
        if (typeof repoName !== 'string' || typeof repo !== 'object' || repo === null) return repo;
        return new Proxy(repo, {
          get(inner, method) {
            const fn = Reflect.get(inner, method) as unknown;
            if (typeof method !== 'string' || typeof fn !== 'function') return fn;
            return (...args: unknown[]) => {
              calls.push(`${repoName}.${method}`);
              return (fn as (...a: unknown[]) => unknown).apply(inner, args);
            };
          },
        });
      },
    });
  return {
    deps: { ...deps, uow: { ...deps.uow, runInTransaction: (work, options) => deps.uow.runInTransaction((r) => work(wrap(r)), options) }, emitAfterResponse: (task) => void deferred.push(task) },
    calls,
    deferred,
  };
}

for (const factory of ENGINE_FACTORIES) {
  describe.skipIf(!factory.enabled)(`T2231 emisión de Acción requerida (${factory.name})`, { timeout: 60_000 }, () => {
    const boot = async () => {
      engine = await factory.make();
      engine.setNow(NOW);
      return { e: engine, use: cases(engine.deps) };
    };
    /** Cuenta ACTIVE o PENDING extra, copiada de MARIA con otra identidad. */
    const extraAccount = (e: Engine012, id: string, username: string, accountStatus: 'ACTIVE' | 'PENDING'): Promise<void> =>
      e.run(async (r) => {
        const base = (await r.users.findById(MARIA))!;
        await r.users.insert({ ...base, id, username, email: `${username}@example.test`, accountStatus });
      });

    it('[SC-016-008][SC-016-009][EDGE-016-016] una solicitud conjunta crea UNA fila por aprobador ACTIVE y NINGUNA para el autor; el aviso nombra solo la mascota', async () => {
      const { e, use } = await boot();
      await unshare(e.deps);
      await makeCoOwners(e, [MARIA, CARLOS]);
      const request = await use.request(ANDRES, PET, { action: 'DELETE_PET' });
      const rows = ofType(await all(e), 'OWNER_REQUEST_PENDING').filter((n) => n.sourceId === request.id); // (la invitación de CARLOS, aprobada por MARIA, dejó su propio aviso ya resuelto)
      expect(recipientsOf(rows)).toEqual([CARLOS, MARIA].sort());
      for (const row of rows) {
        expect(row).toMatchObject({ category: 'ACTION_REQUIRED', targetKind: 'SOLICITUDES', targetRef: 'aprobaciones', petId: PET, sourceId: request.id, dedupeKey: `OWNER_REQUEST_PENDING:${request.id}`, resolvedAt: null, readAt: null, actorUserId: ANDRES });
        expect(Object.keys(row.params).sort()).toEqual(['actorLabel', 'petName']);
        expect(row.params['petName']).toBe(ARGOS.name);
      }
    });

    it('[REQ-EMI16-001][INV-NOT16-004][SC-016-008][EDGE-016-038] el emisor excluye al autor y a las cuentas NO ACTIVE (no solo la API); reintentar el mismo evento no duplica', async () => {
      const { e } = await boot();
      const PENDING = 'f0000000-0000-4000-8000-000000000a01';
      await extraAccount(e, PENDING, 'pend.cuenta', 'PENDING');
      const event = { type: 'OWNER_REQUEST_PENDING' as const, now: NOW, actorUserId: ANDRES, recipients: asMembers([ANDRES, MARIA, PENDING]), target: { kind: 'SOLICITUDES' as const, ref: 'aprobaciones' }, petId: PET, sourceId: 'req-1', dedupeKey: 'OWNER_REQUEST_PENDING:req-1', params: { petName: ARGOS.name } };
      expect(await e.run((r) => emitNotifications(e.deps, r, event))).toBe(1);
      expect(await e.run((r) => emitNotifications(e.deps, r, event))).toBe(0); // reintento: la dedupe_key única por destinatario no duplica
      expect(recipientsOf(await all(e))).toEqual([MARIA]);
    });

    it('[REQ-EMI16-006][INV-NOT16-001] atomicidad: la mutación que revierte no deja aviso; un params inválido omite la fila SIN abortar la mutación', async () => {
      const { e } = await boot();
      const base = { type: 'OWNER_REQUEST_PENDING' as const, now: NOW, actorUserId: ANDRES, recipients: asMembers([MARIA]), target: { kind: 'SOLICITUDES' as const, ref: 'aprobaciones' }, petId: PET, sourceId: 'req-2', dedupeKey: 'OWNER_REQUEST_PENDING:req-2' };
      await expect(
        e.run(async (r) => {
          await emitNotifications(e.deps, r, { ...base, params: { petName: ARGOS.name } });
          throw new Error('la mutación revierte');
        }),
      ).rejects.toThrow('la mutación revierte');
      expect(await all(e)).toEqual([]);
      const made = await e.run(async (r) => {
        const invalid = await emitNotifications(e.deps, r, { ...base, params: { petName: `${ARGOS.name} 98511234567` } }); // ≥ 7 dígitos: falla cerrado
        const prohibited = await emitNotifications(e.deps, r, { ...base, dedupeKey: 'OWNER_REQUEST_PENDING:req-2b', params: { petName: ARGOS.name, medicationName: 'Amoxicilina' } });
        const valid = await emitNotifications(e.deps, r, { ...base, dedupeKey: 'OWNER_REQUEST_PENDING:req-2c', params: { petName: ARGOS.name } });
        return [invalid, prohibited, valid];
      });
      expect(made).toEqual([0, 0, 1]); // la transacción NO se abortó: la fila válida posterior se confirmó
      expect((await all(e)).map((n) => n.dedupeKey)).toEqual(['OWNER_REQUEST_PENDING:req-2c']);
    });

    it('[SC-016-022][EDGE-016-034][INV-NOT16-001] una etiqueta con microchip o teléfono, o un actorLabel donde está prohibido (reclamación, disputa), omite la fila', async () => {
      const { e } = await boot();
      const claim = { type: 'CHIP_CLAIM_RECEIVED' as const, now: NOW, actorUserId: null, recipients: asMembers([MARIA]), target: { kind: 'SOLICITUDES' as const, ref: 'disputas' }, petId: PET, sourceId: 'c-1', dedupeKey: 'CHIP_CLAIM_RECEIVED:c-1' };
      expect(await e.run((r) => emitNotifications(e.deps, r, { ...claim, params: { petName: ARGOS.name, actorLabel: 'ana.v' } }))).toBe(0);
      const pending = { ...claim, type: 'OWNER_REQUEST_PENDING' as const, dedupeKey: 'OWNER_REQUEST_PENDING:c-2', target: { kind: 'SOLICITUDES' as const, ref: 'aprobaciones' } };
      expect(await e.run((r) => emitNotifications(e.deps, r, { ...pending, params: { petName: ARGOS.name, actorLabel: CHIP_A } }))).toBe(0);
      expect(await e.run((r) => emitNotifications(e.deps, r, { ...pending, params: { petName: ARGOS.name, actorLabel: '+57 300 123 4567' } }))).toBe(0);
      expect(await all(e)).toEqual([]);
    });

    it('[SC-016-013][EDGE-016-007] el tope de 500 por destinatario descarta primero lo LEÍDO (la más antigua) y nunca una ACTION_REQUIRED abierta', async () => {
      const { e } = await boot();
      const seed = (n: number, over: Partial<NotificationRecord> = {}): NotificationRecord => ({
        id: `e0000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
        recipientUserId: MARIA,
        category: 'ACTIVITY',
        type: 'RECORD_CREATED',
        targetKind: 'PET_RECORDS',
        targetRef: PET,
        petId: PET,
        householdId: null,
        sourceId: null,
        params: { petName: ARGOS.name, actorLabel: 'ana.v' },
        dedupeKey: `RECORD_CREATED:seed-${n}`,
        createdAt: `2026-11-2${n % 5}T10:${String(n % 60).padStart(2, '0')}:00.${String(n % 1000).padStart(3, '0')}Z`,
        readAt: null,
        resolvedAt: null,
        actorUserId: null,
        ...over,
      });
      await e.run(async (r) => {
        for (let n = 1; n <= NOTIFICATION_MAX_PER_RECIPIENT; n += 1) await r.notifications.insert(seed(n, n <= 3 ? { readAt: '2026-11-25T10:00:00.000Z', createdAt: `2026-11-1${n}T10:00:00.000Z` } : n === 4 ? { category: 'ACTION_REQUIRED', type: 'OWNER_REQUEST_PENDING', targetKind: 'SOLICITUDES', targetRef: 'aprobaciones', sourceId: 'abierta', dedupeKey: 'OWNER_REQUEST_PENDING:abierta', params: { petName: ARGOS.name } } : {}), NOTIFICATION_MAX_PER_RECIPIENT);
      });
      const created = await e.run((r) => emitNotifications(e.deps, r, { type: 'RECORD_CREATED', now: NOW, actorUserId: ANDRES, recipients: asMembers([MARIA]), target: { kind: 'PET_RECORDS', ref: PET }, petId: PET, sourceId: null, dedupeKey: 'RECORD_CREATED:nueva', params: { petName: ARGOS.name, actorLabel: 'ana.v' } }));
      expect(created).toBe(1);
      const rows = await all(e);
      expect(rows).toHaveLength(NOTIFICATION_MAX_PER_RECIPIENT);
      expect(rows.some((n) => n.dedupeKey === 'RECORD_CREATED:nueva')).toBe(true);
      expect(rows.some((n) => n.dedupeKey === 'RECORD_CREATED:seed-1')).toBe(false); // la leída más antigua se descartó primero
      expect(rows.some((n) => n.dedupeKey === 'OWNER_REQUEST_PENDING:abierta')).toBe(true); // la acción abierta nunca se descarta
    });

    it('[REQ-EMI16-010] las ACTION_REQUIRED repetidas quedan acotadas por el límite del caso de uso de origen: la sexta invitación del día es 429 y no deja aviso', async () => {
      const { e, use } = await boot();
      await unshare(e.deps);
      for (let i = 0; i < 5; i += 1) {
        await use.invite(ANDRES, PET, usernameOf(MARIA));
        const row = (await coOwnerRows(e, PET)).filter((r) => r['status'] === 'INVITED').pop()!;
        await use.decline(MARIA, row['id'] as string);
      }
      expect(await codeOf(use.invite(ANDRES, PET, usernameOf(MARIA)))).toBe('ERR-RATE-LIMITED');
      const rows = ofType(await all(e), 'CO_OWNER_INVITE_RECEIVED');
      expect(rows).toHaveLength(5);
      expect(open(rows)).toHaveLength(0); // cada rechazo resolvió su aviso por source_id
    });

    it('[REQ-EMI16-002][INV-NOT16-007][EDGE-016-015] la invitación de co-propiedad es de la CLASE DIRIGIDA: sin mascota, sin nombre, sin autor; un username inexistente no crea aviso; aceptar la resuelve', async () => {
      const { e, use } = await boot();
      await unshare(e.deps);
      await use.invite(ANDRES, PET, 'zz.nadie.existe');
      expect(await all(e)).toEqual([]);
      await use.invite(ANDRES, PET, usernameOf(MARIA));
      const invited = (await coOwnerRows(e, PET)).find((r) => r['status'] === 'INVITED')!;
      const [row] = await all(e);
      expect(row).toMatchObject({ recipientUserId: MARIA, category: 'ACTION_REQUIRED', type: 'CO_OWNER_INVITE_RECEIVED', targetKind: 'SOLICITUDES', targetRef: 'co-propiedad', petId: null, householdId: null, params: {}, sourceId: invited['id'], dedupeKey: `CO_OWNER_INVITE_RECEIVED:${invited['id'] as string}`, resolvedAt: null });
      expect(JSON.stringify(row)).not.toContain(ARGOS.name);
      expect(JSON.stringify(row)).not.toContain(usernameOf(ANDRES));
      await use.accept(MARIA, invited['id'] as string);
      const [resolved] = await all(e);
      expect(resolved?.resolvedAt).toBe(NOW);
      expect(resolved?.readAt).toBe(NOW); // Q16-05 = C: resolveBySource fija resolved_at Y read_at
    });

    it('[REQ-EMI16-002][SC-016-014] la invitación de Tipi avisa genérico al invitado y se resuelve al rechazarla', async () => {
      const { e } = await boot();
      await new InviteMemberUseCase(e.deps).execute(ANDRES, HOUSEHOLD_ID, { username: usernameOf(LUCIA), roleOnJoin: 'READER' });
      const rows = ofType(await all(e), 'HOUSEHOLD_INVITE_RECEIVED');
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ recipientUserId: LUCIA, targetKind: 'SOLICITUDES', targetRef: 'tipi', petId: null, householdId: null, params: {}, resolvedAt: null, actorUserId: ANDRES });
      await new RespondInvitationUseCase(e.deps).execute(LUCIA, HOUSEHOLD_ID, 'DECLINE');
      expect(open(ofType(await all(e), 'HOUSEHOLD_INVITE_RECEIVED'))).toHaveLength(0);
    });

    it('[SC-016-014][EDGE-016-025][L16-01] resolución por source_id: dos mascotas distintas con la MISMA ancla `aprobaciones` NO se colapsan al rechazar una', async () => {
      const { e, use } = await boot();
      await unshare(e.deps);
      const luna = await new RegisterPetUseCase(e.deps).execute(MARIA, REG('Luna2', CHIP_B));
      await makeCoOwners(e, [MARIA]); // ARGOS: ANDRES + MARIA
      await makeCoOwners(e, [ANDRES], luna.id, MARIA); // LUNA2: MARIA + ANDRES
      const onArgos = await use.request(ANDRES, PET, { action: 'DELETE_PET' }); // pendiente de MARIA, ancla aprobaciones
      const onLuna = await use.request(ANDRES, luna.id, { action: 'DELETE_PET' }); // pendiente de MARIA, MISMA ancla
      const before = open(ofType(await all(e), 'OWNER_REQUEST_PENDING')).filter((n) => n.recipientUserId === MARIA);
      expect(before.map((n) => n.sourceId).sort()).toEqual([onArgos.id, onLuna.id].sort());
      expect(new Set(before.map((n) => n.targetRef))).toEqual(new Set(['aprobaciones']));
      await use.reject(MARIA, onArgos.id);
      const after = ofType(await all(e), 'OWNER_REQUEST_PENDING').filter((n) => n.recipientUserId === MARIA);
      const resolvedOne = after.find((n) => n.sourceId === onArgos.id)!;
      expect(resolvedOne.resolvedAt).toMatch(/^2026-11-26T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
      expect(resolvedOne.readAt).toBe(resolvedOne.resolvedAt); // Q16-05 = C: resolved_at y read_at
      expect(after.find((n) => n.sourceId === onLuna.id)).toMatchObject({ resolvedAt: null, readAt: null }); // la otra sigue abierta
      expect(open(after)).toHaveLength(1);
    });

    it('[EDGE-016-006][REQ-EMI16-007] cancelar, vencer y aprobar la eliminación de la mascota resuelven el pendiente de ESA solicitud sin huérfanos (EDGE-016-027)', async () => {
      const { e, use } = await boot();
      await unshare(e.deps);
      await makeCoOwners(e, [MARIA]);
      const cancelled = await use.request(ANDRES, PET, { action: 'CHANGE_PRINCIPAL', targetUserId: MARIA });
      await new CancelOwnerRequestUseCase(e.deps).execute(ANDRES, cancelled.id);
      expect(open(ofType(await all(e), 'OWNER_REQUEST_PENDING'))).toHaveLength(0);
      const lapsing = await use.request(ANDRES, PET, { action: 'CHANGE_PRINCIPAL', targetUserId: MARIA });
      expect(open(ofType(await all(e), 'OWNER_REQUEST_PENDING')).map((n) => n.sourceId)).toEqual([lapsing.id]);
      e.setNow(EIGHT_DAYS);
      const next = await use.request(ANDRES, PET, { action: 'CHANGE_PRINCIPAL', targetUserId: MARIA }); // materializa el vencimiento de la anterior (UNIQUE por acción)
      expect((await requestRows(e, PET)).find((r) => r['id'] === lapsing.id)?.['status']).toBe('EXPIRED');
      expect(open(ofType(await all(e), 'OWNER_REQUEST_PENDING')).map((n) => n.sourceId)).toEqual([next.id]); // la vencida se resolvió; solo queda la nueva
      const doomed = await use.request(ANDRES, PET, { action: 'DELETE_PET' });
      await use.approve(MARIA, doomed.id);
      expect(open(await all(e))).toEqual([]); // sin avisos huérfanos tras eliminar la mascota
    });

    it('[REQ-EMI16-002][SC-016-009] PROMOTED_TO_PRINCIPAL: el sucesor recibe un aviso con la mascota; el principal que sale, ninguno; el acuse lo resuelve', async () => {
      const { e, use } = await boot();
      await unshare(e.deps);
      const [row] = await makeCoOwners(e, [MARIA]);
      await use.leave(ANDRES, PET, MARIA);
      const rows = ofType(await all(e), 'PROMOTED_TO_PRINCIPAL');
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ recipientUserId: MARIA, targetKind: 'PET', petId: PET, sourceId: row, resolvedAt: null, params: { petName: ARGOS.name } });
      await use.ackPromotion(MARIA, PET);
      expect(open(ofType(await all(e), 'PROMOTED_TO_PRINCIPAL'))).toHaveLength(0);
    });

    it('[EDGE-016-016][INV-NOT16-007] matriz tipo × rol de disputas: el titular recibe aviso con la mascota; el reclamante SIN acceso, el aviso genérico (sin petName ni pet_id) ya resuelto; nunca se nombra a la contraparte', async () => {
      const { e } = await boot();
      const base = { id: 'd1000000-0000-4000-8000-000000000001', action: 'CHIP_DISPUTE', petId: PET, requesterUserId: CARLOS, targetUserId: null, disputeReason: 'CHIP_APPROPRIATION' } as unknown as OwnerRequestRecord;
      await e.run(async (r) => {
        await notifyDisputeOpened(e.deps, r, base, NOW);
        await notifyDisputeResolved(e.deps, r, base, NOW);
      });
      const rows = await all(e);
      const opened = ofType(rows, 'DISPUTE_OPENED');
      expect(recipientsOf(opened)).toEqual([ANDRES]); // titulares ACTIVE de la mascota: el principal (MARIA solo la ve por el Tipi)
      expect(opened.every((n) => n.petId === PET && n.params['petName'] === ARGOS.name && !('actorLabel' in n.params))).toBe(true);
      expect(opened.every((n) => n.resolvedAt === NOW)).toBe(true); // resolveBySource de DISPUTE_RESOLVED cerró los abiertos
      const claimant = ofType(rows, 'DISPUTE_RESOLVED').find((n) => n.recipientUserId === CARLOS)!;
      expect(claimant).toMatchObject({ petId: null, householdId: null, targetKind: 'SOLICITUDES', targetRef: 'disputas', params: {}, resolvedAt: NOW });
      const holder = ofType(rows, 'DISPUTE_RESOLVED').find((n) => n.recipientUserId === ANDRES)!;
      expect(holder).toMatchObject({ petId: PET, params: { petName: ARGOS.name } });
      expect(rows.some((n) => JSON.stringify(n).includes(usernameOf(CARLOS)))).toBe(false);
      expect(rows.filter((n) => n.recipientUserId !== CARLOS).some((n) => JSON.stringify(n).includes(CARLOS))).toBe(false); // ninguna fila de los titulares nombra ni referencia a la contraparte (ni siquiera en actor_user_id)
      expect(rows.every((n) => n.actorUserId === null)).toBe(true); // data-model: no se guarda la identidad de la contraparte
    });

    it('[REQ-EMI16-002] ABSENCE_DISPUTE_AGAINST_ME: solo el target recibe el aviso, con la mascota y sin la identidad de quien abrió la disputa', async () => {
      const { e } = await boot();
      await unshare(e.deps);
      await makeCoOwners(e, [MARIA]);
      const dispute = { id: 'd2000000-0000-4000-8000-000000000002', petId: PET, requesterUserId: ANDRES, targetUserId: MARIA } as unknown as OwnerRequestRecord;
      await e.run((r) => notifyAbsenceAgainstMe(e.deps, r, dispute, NOW));
      const rows = ofType(await all(e), 'ABSENCE_DISPUTE_AGAINST_ME');
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ recipientUserId: MARIA, petId: PET, targetKind: 'PET', params: { petName: ARGOS.name } });
      expect(JSON.stringify(rows[0])).not.toContain(usernameOf(ANDRES));
    });

    it('[REQ-EMI16-009][SC-016-026][H-16-03] CHIP_CLAIM_RECEIVED: la ruta síncrona es la MISMA con chip existente e inexistente (cero llamadas a notifications, una sola tarea posterior a la respuesta); el aviso nace después', async () => {
      const { e } = await boot();
      await unshare(e.deps);
      await new RegisterPetUseCase(e.deps).execute(MARIA, REG('Chipi', CHIP_A));
      const existing = spied(e.deps);
      expect(await new CreateChipClaimUseCase(existing.deps).execute(ANDRES, { microchipId: CHIP_A })).toStrictEqual({ accepted: true });
      const syncExisting = existing.calls.filter((c) => c.startsWith('notifications.'));
      expect(await all(e)).toEqual([]); // la respuesta ya se dio y todavía no hay aviso: la emisión es posterior
      expect(existing.deferred).toHaveLength(1);
      const free = spied(e.deps);
      expect(await new CreateChipClaimUseCase(free.deps).execute(ANDRES, { microchipId: CHIP_FREE })).toStrictEqual({ accepted: true });
      expect(free.calls.filter((c) => c.startsWith('notifications.'))).toEqual(syncExisting); // misma ruta síncrona hacia notifications: ninguna
      expect(syncExisting).toEqual([]);
      expect(free.deferred).toHaveLength(1);
      await free.deferred[0]!();
      expect(await all(e)).toEqual([]); // chip libre: nada que avisar
      await existing.deferred[0]!();
      const rows = await all(e);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ recipientUserId: MARIA, type: 'CHIP_CLAIM_RECEIVED', targetRef: 'disputas', petId: expect.any(String), params: { petName: 'Chipi' } });
      expect(JSON.stringify(rows[0])).not.toContain(CHIP_A);
      expect(JSON.stringify(rows[0])).not.toContain(usernameOf(ANDRES));
      expect(rows.some((n) => n.recipientUserId === ANDRES)).toBe(false);
    });

    it('[REQ-EMI16-008][EDGE-016-018] un aviso CHIP_CLAIM_RECEIVED perdido lo reconcilia el barrido de mantenimiento, una sola vez, sin cambiar los 5 conteos', async () => {
      const { e } = await boot();
      await unshare(e.deps);
      await new RegisterPetUseCase(e.deps).execute(MARIA, REG('Chipi', CHIP_A));
      const lost = spied(e.deps);
      await new CreateChipClaimUseCase(lost.deps).execute(ANDRES, { microchipId: CHIP_A });
      expect(await all(e)).toEqual([]); // la tarea posterior a la respuesta se perdió (nunca se ejecutó)
      const counts = await runMaintenance(e.deps);
      expect(Object.keys(counts).sort()).toEqual(['auditRowsPurged', 'confirmationTokensPurged', 'invitationsPurged', 'membershipsPurged', 'sessionsPurged']);
      const first = ofType(await all(e), 'CHIP_CLAIM_RECEIVED');
      expect(recipientsOf(first)).toEqual([MARIA]);
      await runMaintenance(e.deps);
      expect(ofType(await all(e), 'CHIP_CLAIM_RECEIVED')).toHaveLength(1); // idempotente por CHIP_CLAIM_RECEIVED:<id de la reclamación>
    });

    it('[Q16-16 = B][EDGE-016-028] tras eliminar la cuenta del actor, actor_user_id queda NULL (FK ON DELETE SET NULL)', async () => {
      const { e } = await boot();
      const ACTOR = 'f0000000-0000-4000-8000-000000000a02';
      await extraAccount(e, ACTOR, 'ex.actor', 'ACTIVE');
      await e.run((r) => emitNotifications(e.deps, r, { type: 'OWNER_REQUEST_PENDING', now: NOW, actorUserId: ACTOR, recipients: asMembers([MARIA]), target: { kind: 'SOLICITUDES', ref: 'aprobaciones' }, petId: PET, sourceId: 'req-9', dedupeKey: 'OWNER_REQUEST_PENDING:req-9', params: { petName: ARGOS.name, actorLabel: 'ex.actor' } }));
      expect((await all(e))[0]?.actorUserId).toBe(ACTOR);
      await e.run((r) => r.users.delete(ACTOR));
      expect((await all(e))[0]?.actorUserId).toBeNull();
    });

    it('[EDGE-016-021] los destinatarios se calculan con el acceso VIGENTE: un titular que ya no lo es no recibe el aviso', async () => {
      const { e, use } = await boot();
      await unshare(e.deps);
      await makeCoOwners(e, [MARIA, LUCIA]);
      await use.leave(LUCIA, PET); // LUCIA sale antes de que se cree la solicitud
      const request = await use.request(ANDRES, PET, { action: 'DELETE_PET' });
      expect(recipientsOf(ofType(await all(e), 'OWNER_REQUEST_PENDING').filter((n) => n.sourceId === request.id))).toEqual([MARIA]);
    });
  });
}
