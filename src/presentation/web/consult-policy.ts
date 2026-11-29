/**
 * Política de la ficha en modo consulta (Feature 014, Bloque D, `[GH:#94]`): función pura que decide, según el contexto activo y el rol efectivo, qué acciones del perfil se ven,
 * si el Registro va en lectura y si se ofrece el enlace «Gestionar en Mis mascotas». Nunca amplía permisos: los controles de escritura siguen saliendo de `dashboard.permissions`
 * (el servidor es la autoridad). Q14-04 = B: solo el titular (OWNER) pasa a lectura; ADMIN y CAREGIVER conservan lo que el servidor les permite.
 *
 * @implements REQ-CON14-001, REQ-CON14-002, REQ-CON14-003, REQ-CON14-004, INV-CON14-001
 */
import type { PetDashboardView } from './view-model.ts';

export interface ConsultPolicy {
  /** «Editar», «Transferir propiedad», «Eliminar» y el aviso multi-propietario del encabezado. */
  readonly showProfileActions: boolean;
  /** El Registro no ofrece formularios de alta ni acciones por registro (titular en el contexto Tipi). */
  readonly readOnlyRegistro: boolean;
  /** Se ofrece «Gestionar en Mis mascotas» (solo titulares: para el resto el destino sería un 404). */
  readonly manageLink: boolean;
}

export function consultPolicy(
  dashboard: Pick<PetDashboardView, 'myRole'>,
  ctx: { readonly context: 'MINE' | 'HOUSEHOLD'; readonly viewerUserId: string },
): ConsultPolicy {
  if (ctx.context === 'MINE') return { showProfileActions: true, readOnlyRegistro: false, manageLink: false };
  const titular = dashboard.myRole === 'OWNER';
  return { showProfileActions: false, readOnlyRegistro: titular, manageLink: titular };
}
