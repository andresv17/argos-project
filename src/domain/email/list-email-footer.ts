/**
 * Pie visible de baja de los correos de lista (feature 023, Bloque F, R4, T3762; prototipo aprobado `claude/prototipos-023-r4/correos-baja.html` §1 y §3; REQ-INV23-022). PURO: texto fijo, enlace escapado.
 * Lo usa la plantilla de Novedades (T3768, R5); el pie de las notificaciones vive en `notification-templates.ts`. Los transaccionales NO llevan baja.
 *
 * @implements REQ-INV23-022
 */
const escapeHtml = (value: string): string => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export function buildListFooter(pageUrl: string): { readonly text: string; readonly html: string } {
  const reason = 'Recibes este correo porque pediste las novedades de Tipi.';
  const adjust = 'ajústalo en Mi cuenta → Preferencias de correo.';
  return {
    text: `${reason}\nDarte de baja: ${pageUrl}\nAjustes: Mi cuenta → Preferencias de correo.\nNo respondas a este mensaje.`,
    html: `${escapeHtml(reason)} <a href="${escapeHtml(pageUrl)}">Darte de baja</a> o ${escapeHtml(adjust)} No respondas a este mensaje.`,
  };
}

/** Cabeceras RFC 8058: solo URL https (sin `mailto:`); `null` si la URL no es https (el correo no sale con Resend). */
export function listUnsubscribeHeaders(oneClickUrl: string | null): Readonly<Record<string, string>> | null {
  if (oneClickUrl === null || !oneClickUrl.startsWith('https://') || /[<>\s]/.test(oneClickUrl)) return null;
  return { 'List-Unsubscribe': `<${oneClickUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
}
