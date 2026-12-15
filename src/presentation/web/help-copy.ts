/**
 * Textos de ayuda de las cinco secciones de la ficha (024, Bloque G, `[GH:#176]`; REQ-UXC24-006..010): copia literal de los Anexos 1, 2, 3, 4 y 5 de `specs/024-pulido-ux-gestion-admin/spec.md`.
 * Los títulos de Propietarios, Registro y QR fueron aprobados por Neo con el prototipo T4034 (decisión c). Lo consume el componente único `HelpCard`.
 *
 * @implements REQ-UXC24-005, REQ-UXC24-006, REQ-UXC24-007, REQ-UXC24-008, REQ-UXC24-009, REQ-UXC24-010, SC-024-007
 */
export interface HelpCopy {
  readonly title: string;
  readonly paragraphs: readonly string[];
  /** Línea en negrita que antecede a la lista (solo QR). */
  readonly listIntro?: string;
  readonly bullets?: readonly string[];
  readonly steps?: readonly string[];
}

/** Anexo 1. */
export const HELP_CARE: HelpCopy = {
  title: 'Para qué sirve el Modo cuidador',
  paragraphs: [
    'Aquí puedes crear rutinas de alimentación, cuidados, toma de medicamentos, paseos, entre otros. Puedes marcar lo que ya se hizo y ver lo que pasó antes.',
    'Como propietario, puedes crear las rutinas, compartirlas, asignar cuidadores, decidir qué pueden hacer y puedes dar un enlace temporal a alguien sin cuenta de Tipi.',
    'Tipi no envía recordatorios ni notificaciones: revisa esta pantalla a la hora de cada tarea.',
  ],
};

/** Anexo 2 (la última frase, sobre la IA de veterinario, fue aprobada por Neo el 2026-12-14). */
export const HELP_SHARE: HelpCopy = {
  title: 'Para qué sirve compartir con tu veterinario',
  paragraphs: [
    'Aquí puedes generar un enlace que puedes compartir a tu veterinario con toda la información de tu mascota sin que tenga que crear una cuenta de Tipi.',
    'Puedes decidir qué información incluir, la vigencia del enlace y puedes revocarlo cuando quieras.',
    'Desde la sección Mascotas puedes compartir la información de cada mascota de forma individual.',
    'Desde la sección Gestionar Manadas puedes compartir la información de varias mascotas agrupadas.',
    'Quien abra el enlace también puede usar la IA de veterinario para hacer preguntas sobre la información que compartiste.',
  ],
};

/** Anexo 3 (acciones críticas verificadas en T4033; la lista se muestra con viñetas, decisión d de Neo). */
export const HELP_OWNERS: HelpCopy = {
  title: 'Propietarios de tu mascota',
  paragraphs: [
    'Sabemos que tu mascota puede pertenecer a más de una persona, por eso Tipi te permite agregar hasta 3 propietarios para cada una, para que cada uno pueda gestionarla.',
    'Solo ten en cuenta que para cada acción crítica necesitarás la aprobación de todos. Son acciones críticas:',
  ],
  bullets: [
    'eliminar la mascota,',
    'transferirla a otra persona,',
    'cambiar quién es el propietario principal,',
    'invitar a un nuevo propietario y',
    'aceptar a quien reclama la mascota con su microchip.',
  ],
};

/** Anexo 4. */
export const HELP_RECORD: HelpCopy = {
  title: 'Registro',
  paragraphs: ['Lleva aquí el control de los datos de tu mascota.'],
};

/** Anexo 5 (reemplaza el aviso «La ficha pública que se abre al escanear el QR muestra la foto principal…»). */
export const HELP_QR: HelpCopy = {
  title: 'Para qué sirve el QR',
  paragraphs: ['Aquí puedes generar un QR con datos de tu mascota y tuyos que puedes imprimir y poner en su plaquita.'],
  listIntro: 'Al escanear el QR:',
  steps: [
    'El lector podrá abrir un enlace con la foto y alergias críticas de tu mascota así como tus datos en caso de pérdida.',
    'El lector podrá dejar sus datos para ser contactado.',
    'Cuando alguien lea el QR, tú recibirás una notificación en tu página de Tipi indicando que alguien ha leído el QR, independiente de si deja datos o no.',
  ],
};
