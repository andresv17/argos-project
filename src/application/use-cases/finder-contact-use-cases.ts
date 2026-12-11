/**
 * Contacto del lector del QR (Feature 023, Bloque G, T3653-T3655, [GH:#141]; `emergency-finder-contact` 0.1.1 APPROVED; decision /architect T3653 opcion (b)).
 *
 * `LeaveFinderContactUseCase` (POST publico, anonimo): UNA transaccion que (1) resuelve el token con `SELECT ... FOR UPDATE` sobre la ficha (`status = 'ON'`, mismas guardas que la lectura publica), (2) valida y sanea el cuerpo,
 * (3) cuenta los envios ACEPTADOS con la misma `limit_key` (HMAC de IP + token) en la ultima hora y (4) inserta. Orden de respuesta: 404 uniforme (token invalido o QR apagado) -> 422 (saneo) -> 429 con `Retry-After`;
 * con el QR apagado NUNCA hay 429. El bloqueo de la ficha serializa los envios del mismo token (no hay 4 de 4) y el apagado (EDGE-023-008: o gana el apagado y es 404, o el contacto se guarda con el QR aun valido).
 * Ningun resultado devuelve datos del dueno (INV-023-005). Un envio rechazado no deja rastro ni suma al contador.
 *
 * @implements REQ-QRC23-001, REQ-QRC23-002, REQ-QRC23-003, REQ-QRC23-004, INV-023-005, EDGE-023-008, EDGE-023-009
 */
import { DomainError } from '../../generated/v38/index.ts';
import { addMillis } from '../../domain/auth/utc-timestamp.ts';
import { sameHex } from '../../domain/emergency/phone-hmac.ts';
import {
  QR_CONTACT_MAX_PER_IP_TOKEN_PER_HOUR,
  QR_CONTACT_RETENTION_DAYS,
  QR_CONTACT_WINDOW_MS,
  sanitizeFinderContact,
} from '../../domain/emergency/finder-contact.ts';
import { sanitizePublicPetName } from '../../domain/emergency/text-policy.ts';
import { emergencyOf, loadCardState, notFound } from './emergency-support.ts';
import { titularsOf } from './notification-emitter.ts';
import { scheduleQrContactLeft } from './qr-notifications.ts';
import { requireReadablePet, type ApplicationDeps } from './use-case-support.ts';

const DAY_MS = 86_400_000;

export interface LeaveFinderContactInput {
  /** SHA-256 hex del token (el token en claro nunca llega al caso de uso). */
  readonly tokenHash: string;
  /** HMAC hex (64) de IP normalizada + token (dominio `qrc23:`), calculado por la capa HTTP con el secreto de IP; la IP nunca se guarda en claro. */
  readonly limitKey: string;
  /** Cuerpo ya decodificado (`undefined` si no era JSON valido): se valida DESPUES de resolver el token. */
  readonly body: unknown;
}

export type LeaveFinderContactResult =
  | { readonly accepted: true; readonly contactId: string; readonly petId: string; readonly createdAt: string }
  | { readonly accepted: false; readonly retryAfterSeconds: number };

/** @implements REQ-QRC23-001, REQ-QRC23-003, INV-023-005, EDGE-023-008, EDGE-023-009 */
export class LeaveFinderContactUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(input: LeaveFinderContactInput): Promise<LeaveFinderContactResult> {
    const { deps } = this;
    const config = emergencyOf(deps);
    const now = deps.clock.nowIsoTimestamp();
    const result = await deps.uow.runInTransaction(async (repositories): Promise<LeaveFinderContactResult> => {
      // 1) 404 uniforme: el token se resuelve en este mismo instante, con bloqueo de fila, y con la guarda de la lectura publica.
      const card = await repositories.emergencyCards.lockByTokenHash(input.tokenHash);
      if (card === null || card.status !== 'ON' || card.tokenHash === null || !sameHex(card.tokenHash, input.tokenHash)) throw notFound();
      const state = await loadCardState(repositories, config, card.petId);
      if (state === null || state.deceased || !state.guardSatisfied || sanitizePublicPetName(state.pet.name) === null) throw notFound();
      // 2) 422: esquema cerrado y saneo; nunca refleja valores.
      const clean = sanitizeFinderContact(input.body);
      // 3) 429: solo cuentan los envios aceptados con la misma clave en la ventana.
      const inWindow = await repositories.finderContacts.listCreatedAtByLimitKeySince(input.limitKey, addMillis(now, -QR_CONTACT_WINDOW_MS));
      if (inWindow.length >= QR_CONTACT_MAX_PER_IP_TOKEN_PER_HOUR) {
        const frees = Date.parse(inWindow[inWindow.length - QR_CONTACT_MAX_PER_IP_TOKEN_PER_HOUR]!) + QR_CONTACT_WINDOW_MS;
        return { accepted: false, retryAfterSeconds: Math.max(1, Math.ceil((frees - Date.parse(now)) / 1000)) };
      }
      const id = (deps.notificationIds ?? deps.auditIds).nextId();
      await repositories.finderContacts.insert({
        id,
        petId: card.petId,
        displayName: clean.displayName,
        contact: clean.contact,
        note: clean.note,
        createdAt: now,
        expiresAt: addMillis(now, QR_CONTACT_RETENTION_DAYS * DAY_MS),
        readAt: null,
        limitKey: input.limitKey,
      });
      return { accepted: true, contactId: id, petId: card.petId, createdAt: now };
    });
    // 016/023 (T3654): aviso in-app a los titulares, tras confirmar la transacción y la respuesta; nunca altera el 202.
    if (result.accepted) scheduleQrContactLeft(deps, result.petId, result.contactId, result.createdAt);
    return result;
  }
}

/** Vista de un contacto para el titular: solo lo firmado en `emergency-finder-contact` 0.1.1 (sin ids internos, sin clave del limitador, sin IP). */
export interface FinderContactView {
  readonly displayName: string;
  readonly contact: string;
  readonly note: string | null;
  readonly createdAt: string;
}

/**
 * `GET /pets/{petId}/finder-contacts` (T3654, REQ-QRC23-002, INV-023-005): propietario y co-propietarios ACTIVE ven los contactos vigentes (45 dias), del mas reciente al mas antiguo.
 * Autorizacion: la mascota no visible para quien llama es 404 uniforme; visible pero sin ser titular (p. ej. miembro de hogar o cuidador), `ERR-ACC-FORBIDDEN` (403) del contrato. Solo lectura: no escribe nada.
 * @implements REQ-QRC23-002, INV-023-005
 */
export class ListFinderContactsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(actorUserId: string, petId: string): Promise<{ readonly contacts: FinderContactView[] }> {
    const { deps } = this;
    const now = deps.clock.nowIsoTimestamp();
    return deps.uow.runInTransaction(async (repositories) => {
      await requireReadablePet(repositories, actorUserId, petId);
      if (!(await titularsOf(repositories, petId)).includes(actorUserId)) throw new DomainError('ERR-ACC-FORBIDDEN', undefined, 'petId');
      const rows = await repositories.finderContacts.listByPet(petId, now);
      return { contacts: rows.map((r) => ({ displayName: r.displayName, contact: r.contact, note: r.note, createdAt: r.createdAt })) };
    });
  }
}
