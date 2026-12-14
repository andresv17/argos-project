/**
 * Matriz de destinos de las notificaciones (024, T4093/T4094; REQ-NAV24-002, REQ-NAV24-003, REQ-NAV24-004). Dato puro: cada `target.kind` del portal web con su ruta, pestaña, ancla y el `id` del TÍTULO al que se hace scroll,
 * y las secciones del centro de `/admin`. Es la fuente que verifican las suites del scroll (`scroll-mt` bajo la barra fija en escritorio); el mapeo real de rutas sigue en `notification-routes.ts`.
 *
 * @implements REQ-NAV24-002, REQ-NAV24-003, REQ-NAV24-004
 */
export interface WebNotificationDestination {
  /** `target.kind` del contrato. `null` en `INFORMATIVE`: sin destino con ancla. */
  readonly kind: string;
  /** Tipos de aviso que usan este destino. */
  readonly types: readonly string[];
  readonly route: string;
  readonly tab: string | null;
  /** `id` del título destino del scroll exacto; `null` si el destino es una pantalla completa sin ancla. */
  readonly titleId: string | null;
  /** Archivo que dibuja el título (verificado por la suite). */
  readonly source: string | null;
}

export const WEB_NOTIFICATION_DESTINATIONS: readonly WebNotificationDestination[] = [
  { kind: 'PET_QR', types: ['QR_CONTACT_LEFT', 'QR_SCANNED', 'QR_AUTO_DEACTIVATED'], route: '/?pet=<id>&tab=qr#contactos-qr', tab: 'qr', titleId: 'finder-contacts-title', source: 'src/presentation/web/components/FinderContactsPanel.tsx' },
  { kind: 'SOLICITUDES', types: ['OWNER_REQUEST_PENDING', 'OWNER_REQUEST_DECIDED', 'CHIP_CLAIM_RECEIVED', 'DISPUTE_OPENED', 'DISPUTE_RESOLVED', 'ABSENCE_DISPUTE_AGAINST_ME', 'CO_OWNER_INVITE_RECEIVED'], route: '/solicitudes#<grupo>', tab: null, titleId: '<grupo>-title', source: 'src/presentation/web/pages/SolicitudesPage.tsx' },
  { kind: 'ACCOUNT_NOTIFICATIONS', types: [], route: '/cuenta#notificaciones', tab: null, titleId: 'notificaciones-title', source: 'src/presentation/web/components/NotificationPreferences.tsx' },
  { kind: 'PET_ALBUM', types: ['ALBUM_PHOTO_ADDED'], route: '/mascotas/<id>/album', tab: null, titleId: null, source: null },
  { kind: 'HOUSEHOLD', types: ['HOUSEHOLD_INVITE_RECEIVED', 'INVITE_ACCEPTED', 'MEMBER_LEFT', 'SCENE_CHANGED'], route: '/households', tab: null, titleId: null, source: null },
  { kind: 'PET', types: ['PROMOTED_TO_PRINCIPAL', 'RECORD_CREATED', 'VACCINE_DUE_SOON', 'DEWORMING_DUE_SOON'], route: '/?pet=<id>', tab: null, titleId: null, source: null },
  { kind: 'PET_CARE', types: ['CARE_DOSE_LOGGED', 'CARE_DOSE_REVERTED', 'CARE_ROUTINE_DONE', 'CARE_ROUTINE_OVERDUE', 'CARE_LINK_FIRST_USE', 'CARE_LINK_EXPIRING'], route: '/?pet=<id>', tab: null, titleId: null, source: null },
  { kind: 'PET_RECORDS', types: [], route: '/?pet=<id>', tab: null, titleId: null, source: null },
];

/** Centro de `/admin`: todas las notificaciones (solicitud de registro y disputa) llevan a la sección `solicitudes`, que se alinea bajo la cabecera fija (`scroll-mt-28`). Ninguna es meramente informativa. */
export const ADMIN_NOTIFICATION_DESTINATIONS: readonly { readonly kind: 'REGISTRATION' | 'DISPUTE'; readonly section: string }[] = [
  { kind: 'REGISTRATION', section: 'solicitudes' },
  { kind: 'DISPUTE', section: 'solicitudes' },
];
