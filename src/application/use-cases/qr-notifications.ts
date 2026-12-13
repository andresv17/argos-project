/**
 * Eventos de la ficha de emergencia QR de la feature 016 (Bloque D, T2243; `REQ-EMI16-005`, `REQ-EMI16-009`, `INV-NOT16-006`): `QR_SCANNED` y `QR_AUTO_DEACTIVATED`. Ambos son emisión BEST-EFFORT posterior a
 * la respuesta (excepción documentada a `REQ-EMI16-006` y a `QR12-007 de 012`): corren por `emitAfterResponse` en UoW propia, un fallo se registra sin identificadores y NUNCA altera la respuesta al escáner ni
 * la mutación del titular. Solo fichas válidas y activas (un intento inválido ni programa tarea ni escribe). SIN IP, agente, ubicación, token ni hash: el aviso lleva solo `petName` y la fecha/hora.
 *
 * Coalescencia de `QR_SCANNED` EN MEMORIA (por ficha, antes de tocar la base): bucket FIJO `floor(epoch_ms / (QR_SCANNED_COALESCE_MINUTES × 60 000))`, el mismo de la `dedupe_key`; el estado vive junto a la
 * unidad de trabajo de la composición (por proceso, no compartido entre instancias, como los demás limitadores en memoria) y solo guarda el último bucket de cada ficha. Si la emisión falla se libera el bucket
 * para que el siguiente escaneo la reintente.
 *
 * @implements REQ-EMI16-005, REQ-EMI16-009, REQ-EMI16-011, INV-NOT16-006, EDGE-016-008, SC-016-012, SC-016-026
 */
import { bogotaCivilDate } from '../../domain/care/care-time.ts';
import { QR_SCANNED_COALESCE_MINUTES } from '../../domain/platform/feature-016-limits.ts';
import { asMembers, emitAfterResponse, emitNotifications, petNameOf, titularsOf } from './notification-emitter.ts';
import type { ApplicationDeps } from './use-case-support.ts';

const BUCKET_MS = QR_SCANNED_COALESCE_MINUTES * 60_000;
/** Por UoW de la composición (en pruebas, una por motor): último bucket avisado por ficha. */
const lastBucketByScope = new WeakMap<object, Map<string, number>>();
/** Tope de fichas recordadas antes de podar los buckets ya pasados (memoria acotada). */
const REMEMBER_LIMIT = 1000;

const bucketOf = (nowIso: string): number => Math.floor(Date.parse(nowIso) / BUCKET_MS);

/** Escaneo válido de una ficha activa: avisa a los titulares una vez por (ficha, bucket fijo). `petId` es el id interno de la ficha (nunca el token ni su hash). */
export function scheduleQrScanned(deps: ApplicationDeps, petId: string, now: string): void {
  const remembered = lastBucketByScope.get(deps.uow) ?? new Map<string, number>();
  lastBucketByScope.set(deps.uow, remembered);
  const bucket = bucketOf(now);
  if (remembered.get(petId) === bucket) return; // coalescencia en memoria: cero escrituras
  if (remembered.size >= REMEMBER_LIMIT) for (const [key, value] of remembered) if (value < bucket) remembered.delete(key);
  remembered.set(petId, bucket);
  emitAfterResponse(deps, async () => {
    try {
      await deps.uow.runInTransaction(async (repositories) => {
        const petName = await petNameOf(repositories, petId);
        if (petName === null) return;
        await emitNotifications(deps, repositories, {
          type: 'QR_SCANNED',
          now,
          actorUserId: null,
          recipients: asMembers(await titularsOf(repositories, petId)),
          target: { kind: 'PET_QR', ref: petId },
          petId,
          sourceId: null,
          dedupeKey: `QR_SCANNED:${petId}:${bucket}`,
          params: { petName, occurredAt: now },
        });
      });
    } catch (error) {
      if (remembered.get(petId) === bucket) remembered.delete(petId); // el siguiente escaneo reintenta
      throw error; // `emitAfterResponse` lo registra sin identificadores
    }
  });
}

/**
 * Desactivación automática de la ficha (guarda perdida, aviso cambiado o mascota fallecida): avisa a los titulares sin distinguir actor (es automática). La tarea verifica en su propia UoW que la ficha siga
 * apagada (si la mutación de origen revirtió, no avisa). Idempotente por (ficha, fecha civil de la desactivación).
 */
export function scheduleQrAutoDeactivated(deps: ApplicationDeps, petId: string, now: string): void {
  emitAfterResponse(deps, async () => {
    await deps.uow.runInTransaction(async (repositories) => {
      if ((await repositories.emergencyCards.findByPet(petId))?.status !== 'OFF') return;
      const petName = await petNameOf(repositories, petId);
      if (petName === null) return;
      await emitNotifications(deps, repositories, {
        type: 'QR_AUTO_DEACTIVATED',
        now,
        actorUserId: null,
        recipients: asMembers(await titularsOf(repositories, petId)),
        target: { kind: 'PET_QR', ref: petId },
        petId,
        sourceId: null,
        dedupeKey: `QR_AUTO_DEACTIVATED:${petId}:${bogotaCivilDate(now)}`,
        params: { petName, occurredAt: now },
      });
    });
  });
}

/**
 * Contacto dejado por el lector del QR (023, Bloque G, T3654; REQ-QRC23-002, INV-023-005): avisa a los titulares ACTIVE (propietario y co-propietarios) SOLO dentro de la app, DESPUÉS de la respuesta y en UoW propia
 * (best-effort: un fallo nunca altera el 202 al lector). `dedupeKey` = id del contacto: una fila por contacto y destinatario, SIN coalescer (cada contacto es distinto). `params` solo `petName` y `occurredAt`: ni el nombre,
 * ni el medio de contacto, ni la nota del lector llegan a la notificación (el detalle se abre en la ficha); tampoco IP, token ni hash.
 */
export function scheduleQrContactLeft(deps: ApplicationDeps, petId: string, contactId: string, now: string): void {
  emitAfterResponse(deps, async () => {
    await deps.uow.runInTransaction(async (repositories) => {
      const petName = await petNameOf(repositories, petId);
      if (petName === null) return;
      await emitNotifications(deps, repositories, {
        type: 'QR_CONTACT_LEFT',
        now,
        actorUserId: null,
        recipients: asMembers(await titularsOf(repositories, petId)),
        target: { kind: 'PET_QR', ref: petId },
        petId,
        sourceId: null,
        dedupeKey: contactId,
        params: { petName, occurredAt: now },
      });
    });
  });
}
