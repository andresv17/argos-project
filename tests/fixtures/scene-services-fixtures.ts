/**
 * Servicios de la escena para las pruebas de los casos de uso de la 006 (T851..T861): configuración por defecto de `app-config` (8 mascotas, cuota 10,
 * T_GEN 90 s), generador simulado y despachador que solo registra. Todo determinista; nada de red ni de reloj propio.
 */
import type { SceneJob, SceneJobDispatcherPort } from '../../src/application/ports/scene-job-dispatcher.port.ts';
import type { ApplicationDeps, SceneServices } from '../../src/application/use-cases/use-case-support.ts';
import { MAX_IMAGE_PIXELS, MAX_IMAGE_SIDE, fitReferencesWithinBudget, readImageDimensions, stripImageMetadata, validateGeneratedImage, type StrippableMime } from '../../src/infrastructure/adapters/image-metadata-stripper.ts';
import { FakeSceneImageGenerator, type FakeSceneMode } from '../../src/infrastructure/adapters/fake-scene-image-generator.adapter.ts';

export class SpySceneDispatcher implements SceneJobDispatcherPort {
  readonly jobs: SceneJob[] = [];
  /** Cuando es verdadero, `enqueue` falla como una cola caída (EDGE-ESC6-017). */
  failing = false;
  /** Cuando es verdadero, `enqueue` rechaza con `ALREADY_EXISTS` (la tarea con ese nombre ya existía, EDGE-ESC6-032). */
  alreadyExists = false;
  /** Cuando es verdadero, `enqueue` falla con un tiempo agotado: el resultado es ambiguo y la tarea pudo crearse (EDGE-ESC6-032). */
  ambiguous = false;
  async enqueue(job: SceneJob): Promise<void> {
    if (this.ambiguous) throw Object.assign(new Error('tiempo agotado'), { code: 'DEADLINE_EXCEEDED' });
    if (this.failing) throw new Error('cola caída');
    this.jobs.push({ sceneId: job.sceneId, attemptId: job.attemptId });
    if (this.alreadyExists) throw Object.assign(new Error('ALREADY_EXISTS'), { code: 'ALREADY_EXISTS' });
  }
}

export interface SceneFixtureOptions extends Partial<Omit<SceneServices, 'generator' | 'dispatcher' | 'images'>> {
  /** Topes HEREDADOS de las suites 006/009 (017, AD-17-31: ya no son campos de `SceneServices`): el fixture los traduce a `limits` por solicitud. */
  readonly quotaMax?: number;
  readonly maxPets?: number;
  readonly mode?: FakeSceneMode;
  /** Sustituye herramientas de imagen (p. ej. un tope agregado de referencias de 0). */
  readonly images?: Partial<SceneServices['images']>;
}

export interface SceneFixture {
  readonly services: SceneServices;
  readonly generator: FakeSceneImageGenerator;
  readonly dispatcher: SpySceneDispatcher;
}

export function sceneFixture(options: SceneFixtureOptions = {}): SceneFixture {
  const generator = new FakeSceneImageGenerator({ mode: options.mode ?? 'ok', capturePrompts: true });
  const dispatcher = new SpySceneDispatcher();
  const { mode: _mode, images: imageOverrides, quotaMax: legacyQuotaMax, maxPets: legacyMaxPets, ...rest } = options;
  const services: SceneServices = {
    genTimeoutSeconds: 90,
    leaseSeconds: 150,
    queueWaitSeconds: 600,
    unmarkedAttemptTtlSeconds: 600,
    maxClosedWithoutCallPerDay: 20,
    realDriver: false,
    utcOffsetMinutes: -300,
    noticeVersion: '1',
    providerId: 'vertex-gemini-image',
    ...rest,
    // 017 A2 (T2414): los topes heredados del fixture (`quotaMax`, `maxPets`, `maxClosedWithoutCallPerDay`) ya no gobiernan; se traducen a la configuracion por solicitud `limits` para conservar la intencion de las suites 006/009.
    // Una prueba A2 que pasa `limits` propio manda sobre esta traduccion.
    ...(rest.limits === undefined
      ? { limits: { 'scene.user_quota.max': legacyQuotaMax ?? 10, 'scene.user_monthly_quota_max': 50, 'scene.limit.max_pets': legacyMaxPets ?? 8, 'scene.limit.closed_without_call_per_user_scene_day': rest.maxClosedWithoutCallPerDay ?? 20 } }
      : {}),
    images: {
      strip: (mime, bytes) => stripImageMetadata(mime as StrippableMime, bytes),
      fit: (sizes) => fitReferencesWithinBudget(sizes),
      withinLimits: (mime, bytes) => {
        const d = readImageDimensions(mime as StrippableMime, bytes);
        return d !== null && d.width * d.height <= MAX_IMAGE_PIXELS && Math.max(d.width, d.height) <= MAX_IMAGE_SIDE;
      },
      validateOutput: (mime, bytes) => validateGeneratedImage(mime, bytes, 32 * 1024 * 1024),
      ...imageOverrides,
    },
    generator,
    dispatcher,
  };
  return { services, generator, dispatcher };
}

/** `deps` de la harness con los servicios de la escena conectados. */
export const withScene = (deps: ApplicationDeps, fixture: SceneFixture): ApplicationDeps => ({ ...deps, scene: fixture.services });
