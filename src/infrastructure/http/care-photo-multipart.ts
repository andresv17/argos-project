/**
 * Lector multipart ACOTADO de `POST /api/care-links/photo` (023, Bloque I, T3693, [GH:#112]; contrato `care-action-photo` 0.1.0, B3; REQ-FOT23-004; sin dependencia npm nueva). Exactamente tres partes con nombre y una sola vez:
 * `token` (texto), `actionId` (texto) y `photo` (archivo). Campos faltantes, extra, repetidos, partes sin nombre o mal formadas, preambulo o cola = `MultipartFormError` (la ruta responde 400). Opera sobre el cuerpo ya acotado
 * por `bodyLimit` (2 MiB + 16 KiB de sobre). Nunca devuelve nombres de archivo del cliente y el tipo declarado de la parte no decide nada (el tipo lo decide la firma de los bytes).
 *
 * @implements REQ-FOT23-004, INV-ENL15-006
 */
export { multipartBoundary } from './multipart-form.ts';

export class MultipartFormError extends Error {
  constructor() {
    super('Formulario multipart no válido.');
  }
}

export interface CarePhotoLinkForm {
  readonly token: string;
  readonly actionId: string;
  readonly photo: Uint8Array;
}

const CRLF = Buffer.from('\r\n');
const HEADER_END = Buffer.from('\r\n\r\n');
const MAX_HEADER_BYTES = 1024;
const MAX_TEXT_FIELD_BYTES = 256;
const FIELDS = new Set(['token', 'actionId', 'photo']);

function dispositionOf(header: string): { readonly name: string; readonly hasFile: boolean } | null {
  const line = header.split('\r\n').find((l) => l.toLowerCase().startsWith('content-disposition:'));
  if (line === undefined) return null;
  const name = /;\s*name="([^"\r\n]{1,32})"/i.exec(line)?.[1];
  if (name === undefined) return null;
  return { name, hasFile: /;\s*filename\*?=/i.test(line) };
}

export function parseCarePhotoLinkForm(body: Uint8Array, boundary: string): CarePhotoLinkForm {
  const bad = (): MultipartFormError => new MultipartFormError();
  const buffer = Buffer.from(body.buffer, body.byteOffset, body.byteLength);
  const delimiter = Buffer.from(`--${boundary}`);
  const separator = Buffer.from(`\r\n--${boundary}`);
  if (buffer.indexOf(delimiter) !== 0) throw bad(); // sin preambulo
  let cursor = delimiter.length;
  const texts = new Map<string, string>();
  let photo: Uint8Array | undefined;
  let parts = 0;
  for (;;) {
    if (buffer.subarray(cursor, cursor + 2).toString('latin1') === '--') {
      if (buffer.length - (cursor + 2) > 2) throw bad(); // nada (salvo el CRLF final) tras el delimitador de cierre
      break;
    }
    if (!buffer.subarray(cursor, cursor + 2).equals(CRLF)) throw bad();
    cursor += 2;
    parts += 1;
    if (parts > FIELDS.size) throw bad();
    const headerEnd = buffer.indexOf(HEADER_END, cursor);
    if (headerEnd === -1 || headerEnd - cursor > MAX_HEADER_BYTES) throw bad();
    const disposition = dispositionOf(buffer.subarray(cursor, headerEnd).toString('latin1'));
    if (disposition === null || !FIELDS.has(disposition.name)) throw bad(); // parte sin nombre o desconocida
    const start = headerEnd + HEADER_END.length;
    const end = buffer.indexOf(separator, start);
    if (end === -1) throw bad();
    const content = buffer.subarray(start, end);
    if (disposition.name === 'photo') {
      if (!disposition.hasFile || photo !== undefined) throw bad();
      photo = new Uint8Array(content);
    } else {
      if (disposition.hasFile || texts.has(disposition.name) || content.length > MAX_TEXT_FIELD_BYTES) throw bad();
      texts.set(disposition.name, content.toString('utf8'));
    }
    cursor = end + separator.length;
  }
  const token = texts.get('token');
  const actionId = texts.get('actionId');
  if (token === undefined || actionId === undefined || photo === undefined) throw bad();
  return { token, actionId, photo };
}
