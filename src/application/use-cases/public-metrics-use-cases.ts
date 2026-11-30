/** @implements EDGE-015-037, EDGE-015-038, EDGE-015-039, EDGE-015-040, EDGE-015-041, SC-015-047, SC-015-049, SC-015-050 */
/**
 * Casos de uso de las métricas públicas y las visitas por fuente (feature 015, Bloque G, GH #111, T2094; REQ-PUB15-002, REQ-PUB15-003, REQ-PUB15-004, INV-PUB15-001, INV-PUB15-002, ADR-015-11, D-G1 = SÍ).
 * - `getPublicStats`: lee el conteo BRUTO, aplica umbral por métrica y redondeo a la baja (`toPublicStats`) y GUARDA SOLO la respuesta ya filtrada (nunca el bruto) durante `PUBLIC_STATS_CACHE_SECONDS`;
 *   la entrada se invalida cuando cambia el umbral efectivo (los parámetros se releen cada <= 60 s).
 * - `recordPromoVisit`: cuerpo cerrado `{ src }` (422 si no cumple); la fuente fuera de la lista blanca vigente cuenta en `OTRAS` sin guardar su valor; el día es el civil de `America/Bogota` con el reloj del servidor.
 * - `getAdminVisitsBySource`: rango `from`/`to` de hasta 400 días (422 si excede o `from > to`); una fila por fuente configurada.
 * - `createAdminPromoQr`: la fuente debe estar en la lista vigente; la URL se compone con el origen configurado (`QR_URL_MAX_BYTES`) y el QR es el codificador de 012.
 * Umbral y lista blanca = claves `public.stats_threshold` y `public.promo_sources` (filas ausentes o ilegibles = defecto, INV-CFG9-003). El reloj sale de `ClockPort` (INV-ARCH-001).
 *
 * @implements REQ-PUB15-002, REQ-PUB15-003, REQ-PUB15-004, INV-PUB15-001, INV-PUB15-002, NFR-015-004
 */
import { bogotaCivilDate } from '../../domain/care/care-time.ts';
import { encodeQr, qrToSvg } from '../../domain/emergency/qr-encoder.ts';
import { normalizePublicBaseUrl } from '../../domain/emergency/emergency-url.ts';
import { PROMO_SOURCES_KEY, PUBLIC_STATS_THRESHOLD_KEY, effectivePromoSources, effectivePublicStatsThreshold } from '../../domain/platform/public-metrics-parameters.ts';
import { PUBLIC_STATS_CACHE_SECONDS } from '../../domain/platform/feature-015-limits.ts';
import { QR_URL_MAX_BYTES } from '../../domain/platform/feature-012-limits.ts';
import { classifyPromoSource, promoVisitRows, type PromoSourceTotal } from '../../domain/platform/promo-source.ts';
import { toPublicStats, type PublicStatsView } from '../../domain/platform/public-stats.ts';
import { isIsoCalendarDate, toEpochDays } from '../../domain/shared/date-utils.ts';
import { DomainError, validatePromoQrRequest, validateRecordVisitRequest, type PromoQrRequest, type RecordVisitRequest } from '../../generated/v39/index.ts';
import { assertMatchesSchema, type ApplicationDeps } from './use-case-support.ts';

/** Los parámetros editables rigen en <= 60 s (REQ-CFG9-002). */
const SETTINGS_TTL_MS = 60_000;
/** Rango máximo de `getAdminVisitsBySource` (VR-3): días de diferencia entre `from` y `to`. */
export const PROMO_VISITS_MAX_RANGE_DAYS = 400;

export interface PublicMetricsSettings {
  readonly threshold: number;
  readonly sources: readonly string[];
}

/** Lectura de las dos claves con caché por instancia de <= 60 s; la lista de `/admin` pide lectura fresca. */
export class PublicMetricsSettingsReader {
  private cached: { readonly at: number; readonly value: PublicMetricsSettings } | null = null;
  constructor(private readonly deps: Pick<ApplicationDeps, 'uow' | 'clock'>) {}

  async read(fresh = false): Promise<PublicMetricsSettings> {
    const now = Date.parse(this.deps.clock.nowIsoTimestamp());
    if (!fresh && this.cached !== null && now >= this.cached.at && now - this.cached.at < SETTINGS_TTL_MS) return this.cached.value;
    const value = await this.deps.uow.runInTransaction(async (r) => {
      const threshold = await r.adminParameters.find(PUBLIC_STATS_THRESHOLD_KEY);
      const sources = await r.adminParameters.find(PROMO_SOURCES_KEY);
      return { threshold: effectivePublicStatsThreshold(threshold?.value ?? null), sources: effectivePromoSources(sources?.value ?? null) };
    });
    this.cached = { at: now, value };
    return value;
  }
}

/** @implements REQ-PUB15-002, INV-PUB15-002 */
export class GetPublicStatsUseCase {
  private entry: { readonly threshold: number; readonly expiresAt: number; readonly value: PublicStatsView } | null = null;
  constructor(private readonly deps: ApplicationDeps, private readonly settings: PublicMetricsSettingsReader) {}

  async execute(): Promise<PublicStatsView> {
    const now = Date.parse(this.deps.clock.nowIsoTimestamp());
    const { threshold } = await this.settings.read();
    const hit = this.entry;
    // La caché guarda SOLO la respuesta filtrada; un cambio del umbral efectivo la invalida (rige en <= 60 s).
    if (hit !== null && hit.threshold === threshold && now >= hit.expiresAt - PUBLIC_STATS_CACHE_SECONDS * 1000 && now < hit.expiresAt) return hit.value;
    const raw = await this.deps.uow.runInTransaction((r) => r.promoVisits.countPublicStats());
    const value = toPublicStats(raw, threshold);
    this.entry = { threshold, expiresAt: now + PUBLIC_STATS_CACHE_SECONDS * 1000, value };
    return value;
  }
}

/** @implements REQ-PUB15-003, INV-PUB15-001, NFR-015-004 */
export class RecordPromoVisitUseCase {
  constructor(private readonly deps: ApplicationDeps, private readonly settings: PublicMetricsSettingsReader) {}

  async execute(input: unknown): Promise<void> {
    const body = assertMatchesSchema<RecordVisitRequest>('RecordVisitRequest', validateRecordVisitRequest, input);
    const { sources } = await this.settings.read();
    const src = classifyPromoSource(body.src, sources);
    const day = bogotaCivilDate(this.deps.clock.nowIsoTimestamp());
    await this.deps.uow.runInTransaction((r) => r.promoVisits.increment(src, day));
  }
}

const invalid = (field: string, detail: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', detail, field);

export interface AdminVisitsBySourceView {
  readonly from: string;
  readonly to: string;
  readonly rows: PromoSourceTotal[];
}

/** @implements REQ-PUB15-004, SC-015-051 */
export class GetAdminVisitsBySourceUseCase {
  constructor(private readonly deps: ApplicationDeps, private readonly settings: PublicMetricsSettingsReader) {}

  async execute(query: unknown): Promise<AdminVisitsBySourceView> {
    const { from, to, ...rest } = (query ?? {}) as Record<string, unknown>;
    const extra = Object.keys(rest)[0];
    if (extra !== undefined) throw invalid(extra, `Parámetro de consulta no permitido: ${extra}.`);
    for (const [name, value] of [['from', from], ['to', to]] as const) {
      if (typeof value !== 'string' || value.length !== 10 || !isIsoCalendarDate(value)) throw invalid(name, `${name} debe ser una fecha AAAA-MM-DD válida.`);
    }
    const start = from as string;
    const end = to as string;
    if (start > end) throw invalid('from', 'from no puede ser posterior a to.');
    if (toEpochDays(end) - toEpochDays(start) > PROMO_VISITS_MAX_RANGE_DAYS) throw invalid('to', `El rango no puede superar ${PROMO_VISITS_MAX_RANGE_DAYS} días.`);
    const { sources } = await this.settings.read(true);
    const rows = await this.deps.uow.runInTransaction((r) => r.promoVisits.listRange(start, end));
    return { from: start, to: end, rows: promoVisitRows(rows, sources) };
  }
}

export interface PromoQrView {
  readonly url: string;
  readonly qrSvg: string;
}

/** @implements REQ-PUB15-004 */
export class CreateAdminPromoQrUseCase {
  constructor(private readonly settings: PublicMetricsSettingsReader) {}

  async execute(input: unknown, publicBaseUrl: string): Promise<PromoQrView> {
    const body = assertMatchesSchema<PromoQrRequest>('PromoQrRequest', validatePromoQrRequest, input);
    const { sources } = await this.settings.read(true);
    if (!sources.includes(body.src)) throw invalid('src', 'La fuente no está en la lista de fuentes configuradas.');
    const base = normalizePublicBaseUrl(publicBaseUrl);
    const url = base === null ? null : `${base}/?src=${body.src}`;
    if (url === null || Buffer.byteLength(url, 'utf8') > QR_URL_MAX_BYTES) throw new DomainError('ERR-QR12-URL-TOO-LONG');
    return { url, qrSvg: qrToSvg(encodeQr(url)) };
  }
}

export interface PublicMetricsUseCases {
  readonly getPublicStats: GetPublicStatsUseCase;
  readonly recordPromoVisit: RecordPromoVisitUseCase;
  readonly getAdminVisitsBySource: GetAdminVisitsBySourceUseCase;
  readonly createAdminPromoQr: CreateAdminPromoQrUseCase;
}

/** Un solo lector de parámetros compartido por los cuatro casos de uso de la instancia. */
export function createPublicMetricsUseCases(deps: ApplicationDeps): PublicMetricsUseCases {
  const settings = new PublicMetricsSettingsReader(deps);
  return {
    getPublicStats: new GetPublicStatsUseCase(deps, settings),
    recordPromoVisit: new RecordPromoVisitUseCase(deps, settings),
    getAdminVisitsBySource: new GetAdminVisitsBySourceUseCase(deps, settings),
    createAdminPromoQr: new CreateAdminPromoQrUseCase(settings),
  };
}
