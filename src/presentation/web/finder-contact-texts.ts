import { LEGAL_DOCUMENTS } from '../../domain/legal/legal-documents.ts';
import { resolveTokens } from './content/legal/legal-segments.ts';

/**
 * Textos del contacto del lector del QR (Feature 023, Bloque G, T3656, [GH:#141]; `emergency-finder-contact` 0.2.0 APPROVED; prototipos T3651 `claude/prototipos-023-bloque-g/`).
 * El aviso de uso de datos sigue el prototipo con las precisiones del dictamen /rama T3659 (C-3: «terceros» -> otras empresas y proveedores de alojamiento; C-4: canal de supresion) y de Neo (2026-12-11).
 *
 * @implements REQ-QRC23-001, REQ-QRC23-005
 */
export const FINDER_FORM_TEXTS = {
  title: (petName: string): string => `¿Encontraste a ${petName}?`,
  sub: 'Deja cómo contactarte y avisamos a su familia. No necesitas cuenta.',
  required: 'Campo obligatorio',
  nameLabel: 'Tu nombre o apodo',
  namePlaceholder: 'Ej. Camila',
  nameError: 'Escribe tu nombre o un apodo (hasta 60 letras).',
  contactLabel: 'Tu teléfono o correo',
  contactHelp: 'Uno solo, el que prefieras que usen para responderte.',
  contactPlaceholder: 'Ej. 300 000 0000 o nombre@ejemplo.com',
  contactError: 'Escribe un teléfono o un correo para que puedan responderte.',
  noteLabel: 'Nota',
  noteOptional: '(opcional)',
  noteHelp: 'Dónde está o cómo la encontraste. Solo texto, sin enlaces.',
  noteError: 'La nota admite hasta 300 caracteres y no puede llevar enlaces.',
  noteCount: (n: number): string => `${n} de 300`,
  invalidGeneric: 'Revisa lo que escribiste: sin enlaces, sin símbolos especiales y dentro de los límites de cada campo.',
  submit: 'Enviar mis datos al dueño',
  sending: 'Enviando…',
  retry: 'Intentar de nuevo',
  successTitle: 'Recibimos tus datos',
  successBody: (petName: string): string => `Avisamos a la familia de ${petName}. Si te necesitan, usarán el contacto que dejaste.`,
  successThanks: 'Gracias por ayudar. Puedes cerrar esta página.',
  rateTitle: 'Ya enviaste varios mensajes',
  rateBody: 'Por seguridad hay un máximo de mensajes por hora desde esta ficha y por día para cada mascota. Vuelve a intentarlo más tarde.',
  errorTitle: 'No pudimos enviar tus datos',
  errorBody: 'Revisa tu conexión e inténtalo de nuevo. Lo que escribiste sigue aquí.',
} as const;

/** Aviso de finalidad siempre visible junto al formulario (sin casilla legal). */
export const FINDER_NOTICE = {
  title: 'Cómo usamos lo que escribes',
  rows: (petName: string): ReadonlyArray<readonly [string, string]> => NOTICE_ROWS(petName).map(([term, detail]) => [term, resolveTokens(detail, NOTICE_TOKENS)] as const),
} as const;

const NOTICE_TOKENS = { owner: LEGAL_DOCUMENTS.privacy.owner, jurisdiction: LEGAL_DOCUMENTS.privacy.jurisdiction, contact: LEGAL_DOCUMENTS.privacy.contact } as const;
/** Filas con el marcador `{contact}` de la sección 13 de privacidad; el canal sale de los mismos metadatos legales. */
const NOTICE_ROWS = (petName: string): ReadonlyArray<readonly [string, string]> => [
    ['Qué se guarda', 'Tu nombre o apodo, tu teléfono o correo y la nota.'],
    ['Para qué', `Solo para que el dueño de ${petName} pueda contactarte. No lo usamos para publicidad ni lo compartimos con otras empresas; solo lo guardan los proveedores que alojan el servicio.`],
    ['Cuánto tiempo', '45 días. Después se borra automáticamente.'],
    ['Quién lo ve', `El dueño de ${petName} y las personas con quienes comparte su propiedad. Nadie más.`],
    ['Límite', 'Hasta 3 envíos por hora desde esta ficha y 10 por día para cada mascota.'],
    ['Borrarlo antes', 'Pídelo a quien te contactó o escribe a {contact}; el borrado automático a los 45 días es el límite máximo.'],
];

export const FINDER_OWNER_TEXTS = {
  title: 'Contactos del QR',
  intro: (petName: string): string => `Personas que escanearon el QR de ${petName} y dejaron cómo contactarlas. Cada contacto se borra solo a los 45 días.`,
  newCount: (n: number): string => (n === 1 ? '1 contacto nuevo' : `${n} contactos nuevos`),
  loading: 'Cargando contactos…',
  loadError: 'No pudimos cargar los contactos. Inténtalo de nuevo.',
  forbiddenTitle: 'No tienes acceso a esta sección',
  forbiddenBody: 'Solo el propietario y los co-propietarios pueden ver los contactos del QR.',
  emptyTitle: 'Sin contactos todavía',
  emptyBody: (petName: string): string => `Cuando alguien escanee el QR de ${petName} y deje sus datos, aparecerá aquí y recibirás un aviso.`,
  contact: 'Contacto',
  note: 'Nota',
  noNote: 'Sin nota.',
  badgeNew: 'Nuevo',
  badgeRead: 'Leído',
  purges: (date: string): string => `Se borra automáticamente el ${date}.`,
  markRead: 'Marcar como leído',
  remove: 'Borrar',
  confirmTitle: '¿Borrar este contacto?',
  confirmBody: 'Se elimina para ti y para los co-propietarios. No se puede deshacer.',
  confirmCancel: 'Cancelar',
  confirmYes: 'Sí, borrar',
  actionError: 'No pudimos completar la acción. Inténtalo de nuevo.',
  gone: 'El contacto ya no existe.',
} as const;
