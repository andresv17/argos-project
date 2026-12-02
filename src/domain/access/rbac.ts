/**
 * Matriz de permisos por rol efectivo (funciones puras).
 * - `can(rol, acción)` decide cada acción con el rol efectivo del usuario sobre la mascota (REQ-RBAC-001).
 * - `petPermissionsFor(rol)` proyecta `can` sobre las 9 acciones de `PetPermissions` que ve la interfaz.
 * - Rol nulo (sin acceso): ninguna acción permitida. La visibilidad la decide `effectiveRole` (INV-ACC2-001).
 *
 * La fila «Invitar, expulsar y cambiar rol de miembros» (MANAGE_HOUSEHOLD_MEMBERS) es una acción sobre el hogar:
 * aquí solo fija el rol; las excepciones del propietario del hogar viven en el caso de uso (REQ-HOUSE2-002).
 *
 * @implements REQ-SEC18-001, REQ-RBAC-001, INV-ACC2-001, INV-ACC2-002, ERR-ACC-FORBIDDEN, REQ-VET-001
 */

import type { PetPermissions, RbacAction, RbacRole } from '../../generated/index.ts';

export type { PetPermissions, RbacAction, RbacRole };

/**
 * Acciones de medios (feature 004; el contrato las anota como `x-sdd-rbac-action`, no como valores de `RbacAction`): ver, descargar y listar lo
 * puede cualquier rol con acceso de lectura (incluido el Lector); subir, las filas de «Registrar y editar eventos sanitarios»; borrar, las de
 * «Eliminar eventos sanitarios» (REQ-ARC-002).
 */
export type MediaRbacAction = 'READ_MEDIA' | 'WRITE_MEDIA' | 'DELETE_MEDIA';

/**
 * Acción de enlaces de solo lectura para veterinario (feature 005, enmienda D5-10; el contrato la anota como `x-sdd-rbac-action`, no como valor
 * de `RbacAction`, igual que las de medios): crear enlaces la pueden ejecutar el propietario legal y el `ADMIN`. Sobre una mascota (alcance `PET`)
 * se evalúa con el rol efectivo; el alcance `HOUSEHOLD` se decide con el rol del usuario EN ese hogar (propietario del hogar o `ADMIN` ACTIVE),
 * nunca con el rol efectivo por mascota (REQ-VET-001, INV-ACC2-001).
 */
export type ShareRbacAction = 'CREATE_SHARE_LINK';

/**
 * Acción de lectura de alertas sanitarias (feature 017, AD-17-01; no es valor del `RbacAction` de 004): ver el resumen y el estado de alerta de las
 * vacunas y desparasitaciones lo pueden hacer `OWNER`, `ADMIN` y `CAREGIVER`; el `READER` recibe un resumen neutro (INV-BUG17-001).
 */
export type AlertRbacAction = 'READ_ALERTS';

/** Acción de la matriz sobre una mascota: las de la 002, las de medios, las de enlaces y las de alertas. */
export type PetAction = RbacAction | MediaRbacAction | ShareRbacAction | AlertRbacAction;

/** Matriz de alertas (017, AD-17-01), separada de la de 002/004: `READER` queda fuera. */
const ALERT_MATRIX: Readonly<Record<AlertRbacAction, readonly RbacRole[]>> = {
  READ_ALERTS: ['OWNER', 'ADMIN', 'CAREGIVER'],
};

/** Roles que pueden ejecutar cada acción (REQ-RBAC-001, tabla §5.2 de la spec). */
const RBAC_MATRIX: Readonly<Record<Exclude<PetAction, AlertRbacAction>, readonly RbacRole[]>> = {
  EDIT_PET_BASICS: ['OWNER', 'ADMIN'],
  DELETE_PET: ['OWNER'],
  WRITE_HEALTH_EVENTS: ['OWNER', 'ADMIN', 'CAREGIVER'],
  DELETE_HEALTH_EVENTS: ['OWNER', 'ADMIN'],
  WRITE_WEIGHTS_AND_MEASUREMENTS: ['OWNER', 'ADMIN', 'CAREGIVER'],
  WRITE_APPOINTMENTS_AND_PARAMETERS: ['OWNER', 'ADMIN'],
  DELETE_OTHER_RECORDS: ['OWNER', 'ADMIN'],
  MANAGE_HOUSEHOLD_MEMBERS: ['OWNER', 'ADMIN'],
  TRANSFER_PET_OWNERSHIP: ['OWNER'],
  ASSIGN_PET_TO_HOUSEHOLDS: ['OWNER'],
  EXPORT_IMPORT_BACKUP: ['OWNER', 'ADMIN', 'CAREGIVER', 'READER'],
  READ_MEDIA: ['OWNER', 'ADMIN', 'CAREGIVER', 'READER'],
  WRITE_MEDIA: ['OWNER', 'ADMIN', 'CAREGIVER'],
  DELETE_MEDIA: ['OWNER', 'ADMIN'],
  CREATE_SHARE_LINK: ['OWNER', 'ADMIN'],
};

/**
 * Indica si el rol efectivo puede ejecutar la acción.
 * @implements REQ-RBAC-001, INV-ACC2-001, INV-ACC2-002
 */
export function can(role: RbacRole, action: PetAction): boolean {
  return (action === 'READ_ALERTS' ? ALERT_MATRIX[action] : RBAC_MATRIX[action]).includes(role);
}

/**
 * Proyecta la matriz sobre una mascota: los 9 permisos que la interfaz recibe en `permissions`.
 * Sin rol efectivo (null) todos son falsos.
 * @implements REQ-RBAC-001, INV-ACC2-002
 */
export function petPermissionsFor(role: RbacRole | null): PetPermissions {
  const allowed = (action: PetAction): boolean => role !== null && can(role, action);
  return {
    editPetBasics: allowed('EDIT_PET_BASICS'),
    deletePet: allowed('DELETE_PET'),
    writeHealthEvents: allowed('WRITE_HEALTH_EVENTS'),
    deleteHealthEvents: allowed('DELETE_HEALTH_EVENTS'),
    writeWeightsAndMeasurements: allowed('WRITE_WEIGHTS_AND_MEASUREMENTS'),
    writeAppointmentsAndParameters: allowed('WRITE_APPOINTMENTS_AND_PARAMETERS'),
    deleteOtherRecords: allowed('DELETE_OTHER_RECORDS'),
    transferPetOwnership: allowed('TRANSFER_PET_OWNERSHIP'),
    assignPetToHouseholds: allowed('ASSIGN_PET_TO_HOUSEHOLDS'),
  };
}
