/**
 * Textos y reglas de la pantalla de parámetros de /admin (T1269, subfase 5a). Sin correo ni identificadores en pantalla: el autor se resume en «Tú», «Otra persona administradora» o
 * «Sin ediciones…». El rango se lee de las restricciones del servidor (no se duplica); el aviso de caducidad se calcula sobre `expiresAt` de la sesión (LCK-25: a los 25 min de 30).
 *
 * @implements REQ-CFG9-001, REQ-CFG9-002, REQ-CFG9-003, REQ-CFG9-006, NFR-009-001; SC-009-018, REQ-TIP13-003, REQ-TIP13-004, REQ-ADM23-004, REQ-ADM23-005, REQ-PAR24-003
 */
import type { ParameterConstraints, ParameterKey } from './parameters-api.ts';
import { HOUSEHOLD_PHRASE as HP } from './terms.ts';

export const PROPAGATION_NOTICE = 'Puede tardar hasta 1 minuto en aplicarse';
export const SESSION_WARNING_TEXT = 'Tu sesión se cerrará en menos de 5 minutos. Termina lo que estás haciendo y guarda tus cambios.';
export const SESSION_WARNING_LEAD_MS = 5 * 60_000;

export const KEY_LABEL: Readonly<Record<ParameterKey, string>> = {
  'album.max_photos_per_pet': 'Máximo de fotos por mascota',
  'scene.enabled': 'Generación de escenas',
  'scene.global_quota_max': 'Tope mensual de escenas de la plataforma',
  'scene.provider_model': 'Modelo de imagen',
  'scene.provider_driver': 'Proveedor de imágenes',
  'scene.prompt.blocks': 'Texto base de la escena',
  'care.absence_min_inactive_days': 'Días de inactividad para una disputa por ausencia',
  'public.stats_threshold': 'Mínimo de cuentas para mostrar las cifras públicas',
  'public.promo_sources': 'Fuentes permitidas para las visitas por QR',
  // 022 (T3271): el panel «Asistente IA» tiene sus propios rótulos; aquí solo para el tipo exhaustivo.
  'ai.owner.enabled': 'Asistente de IA',
  'ai.vet.enabled': 'Asistente para veterinarios',
  'ai.vet.daily_quota': 'Consultas al día',
  'ai.vet.link_total_cap': 'Consultas por enlace',
  'ai.owner.system_prompt': 'Instrucciones del asistente (dueño)',
  'ai.vet.system_prompt': 'Instrucciones del asistente (veterinario)',
  'ai.owner.daily_quota': 'Preguntas por persona al día',
  'ai.owner.monthly_quota': 'Preguntas por persona al mes',
  'ai.owner.history_max_turns': 'Mensajes que se recuerdan por mascota',
  'ai.owner.history_retention_days': 'Días que se conserva el historial',
  'ai.global_quota_max': 'Consultas globales por período',
  'ai.global_quota_period': 'Período de la cuota',
  'ai.model': 'Modelo del asistente',
  'ai.embedding_model': 'Modelo de embeddings',
  'ai.monthly_usd_cap': 'Tope mensual de gasto',
  'ai.usd_alert_threshold': 'Alerta de gasto',
  'ai.cost_input_micro_usd_per_mtok': 'Tarifa estimada de entrada',
  'ai.cost_output_micro_usd_per_mtok': 'Tarifa estimada de salida',
  // 022 (T3312): la gestion de sugerencias tiene su propia vista (T3313); aqui solo para el tipo exhaustivo.
  'suggestions.enabled': 'Sugerencias habilitadas',
  'suggestions.daily_limit': 'Sugerencias por persona y día',
  'suggestions.pending_cap': 'Sugerencias pendientes por persona',
  'suggestions.header_text': 'Texto de la cabecera de sugerencias',
  // 023 (T3618, admin 1.15.1): claves nuevas del prototipo aprobado; los rótulos de pantalla son los del prototipo.
  'scene.global_period_quota_max': 'Escenas globales por período',
  'scene.user_monthly_quota_max': 'Escenas personales al mes',
  'scene.usd_alert_threshold': 'Alerta de gasto',
  'ai.global_monthly_quota_max': 'Consultas globales al mes',
  'suggestions.global_monthly_quota_max': 'Sugerencias globales al mes',
  'suggestions.user_monthly_limit': 'Sugerencias personales por mes',
  'ai.owner.period_quota_max': 'Consultas personales por período',
  // 023 (T3630): invitaciones por correo.
  'invitations.email.ttl_days': 'Días de vigencia de la invitación por correo',
  'invitations.email.max_active_per_user': 'Invitaciones por correo activas por persona',
  'invitations.email.ip_limit_per_hour': 'Envíos de invitaciones por IP y hora',
  'email.sending_paused': 'Envío de invitaciones por correo en pausa',
  'email.verification_required': 'Exigir verificar el correo de los registros nuevos',
  'email.verification.ttl_hours': 'Horas de vigencia del enlace de verificación',
  // 023 (T3772, admin 1.16.0): la tarjeta «Correo de Tipi» tiene sus propios rótulos; aquí solo para el tipo exhaustivo.
  'email.sending_mode': 'Modo de envío de correos',
  'auth.password_reset.ttl_minutes': 'Vigencia del enlace de restablecimiento',
  'auth.password_reset.ip_limit_per_hour': 'Restablecimientos por IP',
  'auth.password_reset.email_limit_per_hour': 'Restablecimientos por correo',
  'email.unsubscribe.ip_limit_per_hour': 'Bajas en un clic por IP',
  'email.admin_notice.enabled': 'Aviso a administradores de solicitudes pendientes',
  'email.admin_notice.min_interval_minutes': 'Tiempo mínimo entre avisos a administradores',
  'email.novedades.max_recipients_per_send': 'Destinatarios por envío de Novedades',
  // 024 (T4152, Bloque N): tarifa por correo; se edita en la tarjeta «Correo de Tipi» y se muestra en USD (INV-024-007).
  'email.cost_micro_usd_per_email': 'Costo por correo enviado',
};

export const LOAD_FAILED = 'No se pudieron cargar los parámetros.';
export const SAVE_FAILED = 'No se pudo guardar el cambio. Inténtalo de nuevo.';
export const SAVE_PRECONDITION = 'Otra persona cambió este valor. Se cargó el valor vigente; revísalo y vuelve a intentarlo.';
export const SAVE_INVALID = 'El servidor no aceptó ese valor. Revisa el rango e inténtalo de nuevo.';
/** Texto del 422: el mensaje especifico del servidor si lo envio; si no, el generico `fallback`. */
export const invalidMessage = (result: { readonly message?: string }, fallback: string = SAVE_INVALID): string => (typeof result.message === 'string' && result.message.length > 0 ? result.message : fallback);
export const PHOTO_LOWER_HINT = 'Si bajas el tope por debajo de las fotos que ya tiene una mascota, las fotos ya subidas se conservan y solo se bloquean las subidas nuevas.';
export const PHOTO_SAVED = 'Tope de fotos guardado.';
export const SCENE_ENABLED_TEXT = 'Escenas habilitadas';
export const SCENE_DISABLED_TEXT = 'Escenas deshabilitadas';
export const SCENE_TOGGLE_HINT_OFF = 'Mientras estén deshabilitadas no se inicia ninguna generación nueva; la imagen ya generada sigue visible.';
export const SCENE_TOGGLE_HINT_ON = 'Se reanuda la generación de escenas para todas las personas usuarias.';
export const RESET_HINT = `Pone a cero el contador de escenas de tus cuentas de administración. No afecta a otras cuentas, a las ${HP.pl} compartidas ni al tope mensual de la plataforma.`;
export const RESET_DONE = 'Cuota de escenas reiniciada.';
export const RESET_NONE = 'No había cuentas de administración con cuota que reiniciar.';
export const RESET_CONFLICT = 'El contador cambió mientras se reiniciaba. Inténtalo de nuevo.';
export const RESET_FAILED = 'No se pudo reiniciar la cuota. Inténtalo de nuevo.';
export const ALBUM_HEADING = 'Fotos del álbum';
export const NEVER_EDITED = 'Sin ediciones desde este portal';
export const SAVE_COST_CAP = 'La combinación supera el tope mensual de imágenes. No se ha guardado.';
export const MODEL_DEPRECATION = 'El modelo gemini-2.5-flash-image se retira el 15 de marzo de 2027; después de esa fecha habrá que elegir otro modelo.';
export const MODEL_SAVED = 'Modelo de imagen guardado.';
/** Aviso de EDGE-009-046 junto al selector unico de modelo (D9-29): la region se deriva del modelo; con `global` el procesamiento no queda fijado a una region ni a un pais. */
export const REGION_NOTICE = 'La región se elige sola según el modelo: gemini-2.5-flash-image se procesa en us-central1 y gemini-3.1-flash-image en la región global, que procesa las imágenes sin fijarlas a una región ni a un país (transferencia internacional).';
export const QUOTA_HEADING = 'Imágenes de escena al mes';
export const QUOTA_HINT = 'Número máximo de imágenes de escena que la plataforma puede crear en un mes, sumando todas las cuentas.';
export const QUOTA_SAVED = 'Tope mensual de escenas guardado.';
export const BLOCKS_HEADING = 'Texto base de la escena';
export const BLOCKS_HINT = 'Seis textos que se combinan para pedir la imagen. El orden y el resto del contenido los fija el sistema.';
export const BLOCKS_PHOTOREF_HINT = '{photoRef} solo puede usarse en el bloque «Hogar con foto» y es obligatorio allí: se sustituye por la foto del hogar. No lo uses en los demás bloques, salvo en «Preservación de las mascotas».';
export const BLOCKS_PHOTOREF_PRESERVATION_HINT = '{photoRef} es opcional en este bloque: se sustituye por la foto de cada mascota (IMG_n). Si no lo incluyes, el sistema antepone «From IMG_n: » para no perder la referencia de la imagen.';
export const BLOCKS_SAVED = 'Texto base de la escena guardado.';
export const BLOCKS_BROKEN = 'No se pudo leer el texto base actual. Recarga la página.';
export const PHOTOREF = '{photoRef}';

/** Modelos que se pueden elegir (D9-27): solo los de los pares válidos; `gemini-3-pro-image` queda latente, sin selección. */
export const SELECTABLE_MODELS: readonly string[] = ['gemini-2.5-flash-image', 'gemini-3.1-flash-image'];
/** Con el proveedor `gemini-api` (D9-30 (5)) los mismos dos modelos; la región no aplica (sin región). */
export const SELECTABLE_MODELS_GEMINI_API: readonly string[] = ['gemini-2.5-flash-image', 'gemini-3.1-flash-image'];
/** Proveedores seleccionables (D9-30): el servidor solo lista en `allowed` los que tienen credenciales en este despliegue. */
export const SELECTABLE_DRIVERS: readonly string[] = ['vertex', 'gemini-api'];
export const DRIVER_LABEL: Readonly<Record<string, string>> = { vertex: 'Vertex AI (Google Cloud)', 'gemini-api': 'Gemini API (Google AI)' };
export const DRIVER_HEADING = 'Proveedor de imágenes';
export const DRIVER_SAVED = 'Proveedor de imágenes guardado.';
export const DRIVER_NOTICE = 'Solo aparecen los proveedores configurados en este despliegue. Cambiar de proveedor cambia quién trata las imágenes: el aviso de consentimiento se pedirá de nuevo con el del nuevo proveedor.';
export const DEPRECATED_MODEL = 'gemini-2.5-flash-image';

export const BLOCK_NAMES = ['STYLE_BASE_TEXT', 'HOUSEHOLD_WITH_PHOTO', 'HOUSEHOLD_GENERIC', 'PRESERVATION_BLOCK', 'PIXEL_REDRAW_RULE', 'STYLE_CLOSING'] as const;
export type BlockName = (typeof BLOCK_NAMES)[number];
export const BLOCK_LABEL: Readonly<Record<BlockName, string>> = {
  STYLE_BASE_TEXT: 'Estilo base',
  HOUSEHOLD_WITH_PHOTO: 'Hogar con foto',
  HOUSEHOLD_GENERIC: 'Hogar sin foto',
  PRESERVATION_BLOCK: 'Preservación de las mascotas',
  PIXEL_REDRAW_RULE: 'Regla de redibujado en píxeles',
  STYLE_CLOSING: 'Cierre de estilo',
};

export function selectableOptions(c: ParameterConstraints, selectable: readonly string[]): readonly string[] {
  return (c.allowed ?? []).filter((v) => selectable.includes(v));
}

/** Tope mensual: entero canónico entre el mínimo y el máximo derivado que informa el servidor (no se duplica aquí). `null` = válido. */
export function validateQuota(raw: string, c: ParameterConstraints): string | null {
  const min = c.min ?? 1;
  const max = c.max ?? min;
  if (!/^[1-9]\d*$/.test(raw)) return `Escribe un número entero entre ${min} y ${max}, sin espacios.`;
  return Number(raw) > max ? `El tope no puede superar ${max} imágenes al mes.` : Number(raw) < min ? `El tope no puede ser menor que ${min}.` : null;
}

export function parseBlocks(raw: string): Readonly<Record<BlockName, string>> | null {
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
    const out = {} as Record<BlockName, string>;
    for (const name of BLOCK_NAMES) {
      const t = (v as Record<string, unknown>)[name];
      if (typeof t !== 'string') return null;
      out[name] = t;
    }
    return out;
  } catch {
    return null;
  }
}

export function blockProblem(name: BlockName, text: string, max: number): string | null {
  if (text.trim().length === 0) return 'Este bloque no puede estar vacío.';
  if (text.length > max) return `Este bloque supera el máximo de ${max} caracteres.`;
  if (name === 'HOUSEHOLD_WITH_PHOTO' && !text.includes(PHOTOREF)) return `Este bloque debe incluir ${PHOTOREF}.`;
  if (name !== 'HOUSEHOLD_WITH_PHOTO' && name !== 'PRESERVATION_BLOCK' && text.includes(PHOTOREF)) return `${PHOTOREF} solo puede ir en el bloque «Hogar con foto».`;
  return null;
}

export const serializeBlocks = (blocks: Readonly<Record<BlockName, string>>): string => JSON.stringify(Object.fromEntries(BLOCK_NAMES.map((n) => [n, blocks[n]])));

export const BLOCKS_INTERNAL_NOTE = 'Texto interno, no se muestra aquí.';
export const EDIT_PENDING_NOTE = 'Por ahora solo se puede consultar; la edición de estos valores está en preparación.';
export const READ_ONLY_NOTE = 'Por ahora solo se puede consultar.';

export function rangeText(c: ParameterConstraints): string {
  if (c.min !== undefined && c.max !== undefined) return `De ${c.min} a ${c.max}`;
  if (c.allowed !== undefined) {
    const sorted = [...c.allowed].sort();
    if (sorted.length === 2 && sorted[0] === 'false' && sorted[1] === 'true') return 'Sí o no';
    return `Uno de: ${c.allowed.join(', ')}`;
  }
  return 'Sin rango definido';
}

/** Texto canónico exacto (sin recortar): entero sin signo ni ceros a la izquierda dentro del rango del servidor. `null` = válido. */
export function validatePhotoCap(raw: string, c: ParameterConstraints): string | null {
  const min = c.min ?? 1;
  const max = c.max ?? 50;
  const message = `Escribe un número entero entre ${min} y ${max}, sin espacios.`;
  if (!/^[1-9]\d*$/.test(raw)) return message;
  const n = Number(raw);
  return n >= min && n <= max ? null : message;
}

export function authorLabel(lastEditedBy: string | null, viewerId: string | null): string {
  if (lastEditedBy === null) return 'Sin ediciones desde este portal';
  return viewerId !== null && lastEditedBy === viewerId ? 'Tú' : 'Otra persona administradora';
}

const DATE_FORMAT = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Bogota' });
export const formatEditedAt = (iso: string | null): string => (iso === null ? 'Sin ediciones' : DATE_FORMAT.format(new Date(iso)));

/** Milisegundos hasta el aviso (5 min antes de `expiresAt`, es decir a los 25 de 30); 0 si ya pasó el momento; `null` si la sesión ya venció o la fecha no es válida. */
export function sessionWarningDelayMs(expiresAtIso: string, nowMs: number): number | null {
  const expires = Date.parse(expiresAtIso);
  if (Number.isNaN(expires) || expires <= nowMs) return null;
  return Math.max(0, expires - SESSION_WARNING_LEAD_MS - nowMs);
}

/** Bloques en acordeón de la tarjeta «Parámetros de la plataforma» (Bloque J1, `AD-17-43`; acta `/sati` Bloque J §2.2). */
export type PlatformBlockId = 'album' | 'scene' | 'accounts' | 'others';
export const PLATFORM_BLOCK_TITLE: Readonly<Record<PlatformBlockId, string>> = {
  album: 'Fotos del álbum',
  scene: 'Escenas con inteligencia artificial',
  accounts: 'Cuentas, estadísticas y visitas',
  others: 'Otros parámetros',
};
export const PLATFORM_CARD_TITLE = 'Parámetros de la plataforma';
export const PARAMETERS_TITLE = 'Parámetros';
export const SUMMARY_NO_DATA = 'Sin datos.';

interface SummaryParam {
  readonly key: string;
  readonly value: string;
}

/** Resumen visible con el bloque plegado: sale del valor vigente que la vista ya recibe (sin llamadas nuevas); sin dato, «Sin datos.». */
export function platformBlockSummary(id: PlatformBlockId, params: readonly SummaryParam[], othersCount = 0): string {
  const value = (key: string): string | undefined => params.find((p) => p.key === key)?.value;
  if (id === 'album') {
    const v = value('album.max_photos_per_pet');
    return v === undefined ? SUMMARY_NO_DATA : `Máximo: ${v} fotos por mascota.`;
  }
  if (id === 'scene') {
    const enabled = value('scene.enabled');
    if (enabled === undefined) return SUMMARY_NO_DATA;
    const model = value('scene.provider_model');
    return `${enabled === 'true' ? SCENE_ENABLED_TEXT : SCENE_DISABLED_TEXT}${model === undefined ? '' : ` · Modelo ${model}`}.`;
  }
  if (id === 'accounts') {
    const days = value('care.absence_min_inactive_days');
    const min = value('public.stats_threshold');
    const parts = [days === undefined ? null : `Disputa por ausencia: ${days} días`, min === undefined ? null : `Cifras públicas desde ${min} cuentas`].filter((v): v is string => v !== null);
    return parts.length === 0 ? SUMMARY_NO_DATA : `${parts.join(' · ')}.`;
  }
  return `${othersCount} ${othersCount === 1 ? 'parámetro' : 'parámetros'} de solo consulta.`;
}

/**
 * 024 (T4014, REQ-PAR24-003): descripcion clara y no tecnica de los parametros generales y de correo: que hace la clave y que pasa al cambiarla. Se pinta bajo el titulo de cada fila (`data-testid="param-help-<clave>"`).
 * Lenguaje de la persona que administra: sin siglas, nombres de tabla ni codigos.
 */
export const PARAMETER_HELP: Readonly<Partial<Record<ParameterKey, string>>> = {
  'album.max_photos_per_pet': 'Cuántas fotos puede tener como máximo el álbum de cada mascota. Si lo subes, se podrán guardar más fotos; si lo bajas, las que ya existen se conservan, pero no se podrán subir nuevas hasta quedar por debajo del límite.',
  'care.absence_min_inactive_days': 'Días seguidos sin actividad que debe acumular una persona del hogar para que otra pueda reclamar por su ausencia en el cuidado de la mascota. Un número mayor da más margen antes de poder reclamar; uno menor lo permite antes.',
  'public.stats_threshold': 'Cantidad mínima de cuentas que debe haber para mostrar las cifras públicas de Tipi. Mientras haya menos, las cifras permanecen ocultas para no exponer datos de muy pocas personas. Si lo bajas, las cifras aparecen antes.',
  'public.promo_sources': 'Lista de lugares de origen (por ejemplo, carteles o tarjetas) desde los que se cuentan las visitas por código QR. Las visitas que lleguen desde un origen que no esté en la lista no se cuentan.',
  'email.sending_mode': 'Decide qué correos envía Tipi: todos, solo los importantes de seguridad o ninguno. El cambio se aplica de inmediato a los envíos nuevos.',
  'auth.password_reset.ttl_minutes': 'Minutos que sirve el enlace para crear una contraseña nueva. Pasado ese tiempo, la persona debe pedir otro. Un plazo corto es más seguro; uno largo da más comodidad.',
  'auth.password_reset.ip_limit_per_hour': 'Cuántas veces por hora se puede pedir restablecer una contraseña desde un mismo dispositivo o red. Al superarlo, las peticiones se rechazan hasta la hora siguiente. Frena los intentos de abuso.',
  'auth.password_reset.email_limit_per_hour': 'Cuántas veces por hora se puede pedir restablecer la contraseña de un mismo correo. Al superarlo, se rechazan las peticiones nuevas. Evita llenar de mensajes la bandeja de una persona.',
  'email.unsubscribe.ip_limit_per_hour': 'Cuántas bajas de correo por hora acepta Tipi desde un mismo dispositivo o red. Al superarlo, se rechazan las peticiones hasta la hora siguiente. Frena los intentos de abuso.',
  'email.admin_notice.enabled': 'Si está activado, Tipi avisa por correo a las personas administradoras cuando hay solicitudes de cuenta pendientes de revisar. Si lo apagas, ese aviso no se envía y las solicitudes solo se ven dentro de la administración.',
  'email.admin_notice.min_interval_minutes': 'Minutos mínimos que deben pasar entre un aviso a administradores y el siguiente. Las solicitudes que lleguen en ese lapso se juntan en un solo resumen. Un número mayor da menos correos.',
  'email.novedades.max_recipients_per_send': 'Cuántas personas como máximo reciben el aviso de una versión nueva en un mismo envío. Si hay más destinatarios que este número, el envío se rechaza, así que súbelo antes si necesitas llegar a más gente.',
  'email.cost_micro_usd_per_email': 'Lo que cuesta enviar un correo, en USD. Solo sirve para estimar el costo mensual por usuario; no cambia ningún envío. Con 0 el rubro de correos queda «sin tarifa» en la estimación.',
  'invitations.email.ttl_days': 'Días que sirve el enlace de una invitación por correo. Pasado ese plazo la invitación vence y hay que enviar una nueva.',
  'invitations.email.max_active_per_user': 'Cuántas invitaciones por correo puede tener pendientes a la vez cada persona. Al llegar al tope, no puede enviar otra hasta que alguna se acepte o venza.',
  'invitations.email.ip_limit_per_hour': 'Cuántas invitaciones por correo se pueden enviar por hora desde un mismo dispositivo o red. Al superarlo, se rechazan hasta la hora siguiente. Frena los envíos masivos.',
  'email.sending_paused': 'Si está activado, Tipi no envía ninguna invitación por correo. Úsalo para detener los envíos en una emergencia; al apagarlo, las invitaciones vuelven a salir.',
  'email.verification_required': 'Si está activado, quien se registra debe confirmar su correo con un enlace antes de que una persona administradora apruebe su cuenta. Si lo apagas, confirmar el correo es opcional.',
  'email.verification.ttl_hours': 'Horas que sirve el enlace para confirmar el correo. Pasado ese plazo, la persona debe pedir otro desde «Mi cuenta».',
};
