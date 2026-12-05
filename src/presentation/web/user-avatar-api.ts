/**
 * Cliente HTTP de la foto de perfil de la cuenta (feature 011, #78, T1556; contrato `user-avatar.openapi.yaml` 3.2.0): `put` (cuerpo crudo del recorte), `remove` y `meta`. Solo la PROPIA
 * cuenta: ninguna llamada lleva id de usuario. Se usa `fetch` propio (como `media-api.ts`) porque el cliente tipado de la SPA se genera del OpenAPI 3.0.0 y tipa los cuerpos binarios como
 * texto; la `X-Argos-Request` viaja en toda petición (INV-AUTH-007). Un fallo de red es `ERR-INTERNAL-UNEXPECTED` (estado 0) y nunca rompe el encabezado: quien llama cae a iniciales.
 *
 * @implements REQ-PRF11-001, REQ-PRF11-002, INV-AUTH-007, EDGE-011-007
 */
import { notifyActivity } from './activity.ts';
import type { AvatarFocusValue } from './avatar-framing.ts';
import { catalogText, isCatalogCode } from './error-translator.ts';

export interface UserAvatarMeta {
  readonly avatarVersion: number | null;
  /** 021 N: punto de encuadre (`null` = centrado y siempre `null` sin foto). */
  readonly avatarFocus?: AvatarFocusValue | null;
}
export interface UserAvatarVersion {
  readonly avatarVersion: number;
  readonly avatarFocus?: AvatarFocusValue | null;
}

const UNEXPECTED_CODE = 'ERR-INTERNAL-UNEXPECTED';

/** Error de la API de la foto de perfil: `code` del catálogo (o `ERR-INTERNAL-UNEXPECTED` ante un fallo de red) y estado HTTP (0 sin respuesta). */
export class UserAvatarApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
  ) {
    super(code);
    this.name = 'UserAvatarApiError';
  }
}

/** Textos propios de los errores de la foto de perfil (413, 415, 422, 429 y 502); el resto de códigos usa el traductor único (catálogo vigente, AD-17-02). */
export const USER_AVATAR_MESSAGES: Readonly<Record<string, string>> = {
  'ERR-MEDIA-TOO-LARGE': 'La foto supera el máximo de 2 MB. Prueba con otra más ligera.',
  'ERR-MEDIA-TYPE-NOT-ALLOWED': 'Formato no admitido. Usa una foto JPEG, PNG o WebP.',
  'ERR-PRF11-AVATAR-INVALID-IMAGE': 'No se pudo usar esa imagen. Elige otra foto.',
  'ERR-PRF21-AVATAR-FOCUS-INVALID': 'No se pudo guardar el encuadre. Intenta de nuevo.',
  'ERR-PRF11-AVATAR-NOT-FOUND': 'Aún no tienes una foto de perfil para reencuadrar.',
  'ERR-RATE-LIMITED': 'Has subido muchas fotos en poco tiempo. Intenta de nuevo más tarde.',
  'ERR-MEDIA-STORAGE-UNAVAILABLE': 'El almacenamiento de fotos no responde. Intenta de nuevo en unos minutos.',
};
export const userAvatarProblemMessage = (code: string | undefined): string =>
  (code === undefined ? undefined : USER_AVATAR_MESSAGES[code]) ?? (code !== undefined && code !== UNEXPECTED_CODE && isCatalogCode(code) ? catalogText(code) : 'No pudimos completar la acción con tu foto. Intenta de nuevo.');

export interface UserAvatarApi {
  /** `PUT /account/avatar` con la imagen COMPLETA como cuerpo crudo y, opcional, su foco (`?focusX=&focusY=`); el `Content-Type` es el de la imagen (el servidor lo compara con la firma). */
  put(blob: Blob, focus?: AvatarFocusValue | null): Promise<UserAvatarVersion>;
  /** `PATCH /account/avatar/focus` (021 N): reencuadra sin volver a subir; misma versión. */
  patchFocus(focus: AvatarFocusValue): Promise<UserAvatarVersion>;
  /** `DELETE /account/avatar` (204, idempotente). */
  remove(): Promise<void>;
  /** `GET /account/avatar/meta`: `{avatarVersion: N | null, avatarFocus}`. */
  meta(): Promise<UserAvatarMeta>;
}

export function createUserAvatarApi(fetchImpl: typeof fetch = (...args) => fetch(...args), baseUrl = '/api'): UserAvatarApi {
  async function send(method: string, path: string, headers: Record<string, string> = {}, body?: Blob): Promise<Response> {
    let response: Response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, { method, headers: { 'X-Argos-Request': '1', ...headers }, ...(body === undefined ? {} : { body }) });
    } catch {
      throw new UserAvatarApiError(UNEXPECTED_CODE, 0);
    }
    if (!response.ok) {
      let code = UNEXPECTED_CODE;
      try {
        const problem = (await response.json()) as { code?: unknown };
        if (typeof problem.code === 'string') code = problem.code;
      } catch {
        // Cuerpo no JSON (error del transporte): inesperado con el estado HTTP real.
      }
      throw new UserAvatarApiError(code, response.status);
    }
    notifyActivity(); // INV-AUTH2-002: toda petición con sesión es actividad (como `media-api.ts`)
    return response;
  }
  return {
    async put(blob, focus) {
      const query = focus === undefined || focus === null ? '' : `?focusX=${focus.x}&focusY=${focus.y}`;
      return (await (await send('PUT', `/account/avatar${query}`, { 'Content-Type': blob.type }, blob)).json()) as UserAvatarVersion;
    },
    async patchFocus(focus) {
      const body = new Blob([JSON.stringify({ x: focus.x, y: focus.y })], { type: 'application/json' });
      return (await (await send('PATCH', '/account/avatar/focus', { 'Content-Type': 'application/json' }, body)).json()) as UserAvatarVersion;
    },
    async remove() {
      await send('DELETE', '/account/avatar');
    },
    async meta() {
      return (await (await send('GET', '/account/avatar/meta')).json()) as UserAvatarMeta;
    },
  };
}
