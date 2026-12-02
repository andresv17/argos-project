/**
 * Consumo de la cuota propia por CORREO (feature 017, T2421; AD-17-30, REQ-BUG17-014): tabla `scene_email_quota_usage` independiente de hogar, escena e intentos (sin FK ni cascada). La clave
 * (`emailKey`) es el HMAC de 64 hex minusculas del correo (`mail:`) o del `userId` (`user:`): el correo en claro NUNCA llega al repositorio. Todo es `Promise` (INV-ARCH-005).
 *
 * @implements REQ-BUG17-008, REQ-BUG17-014, INV-BUG17-007, EDGE-017-020, EDGE-017-021, INV-ARCH-005
 */

/** Claves de la ventana VIGENTE de cada periodo (`DAY` `YYYY-MM-DD`, `WEEK` `YYYY-Www`, `MONTH` `YYYY-MM`); la purga borra lo anterior en cada formato. */
export interface SceneQuotaCurrentWindows {
  readonly DAY: string;
  readonly WEEK: string;
  readonly MONTH: string;
}

export interface SceneEmailQuotaRepository {
  /** Generaciones consumidas por la clave en la ventana (0 si no hay fila). */
  used(emailKey: string, windowKey: string): Promise<number>;
  /**
   * Incremento ATOMICO (`INSERT ... ON CONFLICT DO NOTHING` y `UPDATE ... WHERE consumed < max`): `true` si sumo una unidad, `false` si ya estaba en el maximo. Una clave que no cumple el patron
   * (64 hex minusculas) rechaza con un error sin eco de la clave.
   */
  consume(input: { readonly emailKey: string; readonly windowKey: string; readonly max: number; readonly now: string }): Promise<boolean>;
  /** Borra TODAS las filas de la clave (cuenta sin correo, `user:<userId>`, opcion B del dictamen); devuelve el conteo. */
  deleteByKey(emailKey: string): Promise<number>;
  /** Purga las ventanas VENCIDAS de cualquier periodo (opcion A: la fila `mail:` vive hasta el fin de su ventana); devuelve solo el conteo. */
  purgeExpired(current: SceneQuotaCurrentWindows): Promise<number>;
}
