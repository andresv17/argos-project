import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { DomainError as DomainErrorV34, ERROR_CATALOG as ERROR_CATALOG_V34 } from '../../src/generated/v34/index.ts';
import { DomainError as DomainErrorV42, ERROR_CATALOG } from '../../src/generated/v42/index.ts';
import { registerProblemDetails } from '../../src/infrastructure/http/plugins/problem-details.ts';
import { catalogText, isCatalogCode } from '../../src/presentation/web/error-translator.ts';

/**
 * T2709 (Feature 020, Fase 0; `/keymaker`): `ERR-SCENE-NO-PETS` se compila en `generated/v42` (la clase `DomainError` v34 de `scene-use-cases.ts` esta congelada y no lo conoce);
 * la clase que lo lanza es `DomainError` de `generated/v42` (decision AD-20-04) y el 409 llega al cliente con su codigo; el traductor del cliente lo entiende.
 *
 * @implements ERR-SCENE-NO-PETS, REQ-UXM20-006, INV-020-001, NFR-020-004
 */
describe('[ERR-SCENE-NO-PETS] la clase v42 lleva el 409 hasta el cliente (T2709)', () => {
  it('[ERR-SCENE-NO-PETS] un DomainError v42 lanzado en una ruta responde 409 problem+json con su codigo y el detalle del catalogo', async () => {
    const app = Fastify();
    registerProblemDetails(app);
    app.post('/api/households/:id/scene/generate', () => {
      throw new DomainErrorV42('ERR-SCENE-NO-PETS');
    });
    const res = await app.inject({ method: 'POST', url: '/api/households/h1/scene/generate' });
    expect(res.statusCode).toBe(409);
    expect(res.headers['content-type']).toContain('application/problem+json');
    const body = res.json<{ code: string; status: number; title: string; detail: string; invariantRef: string; type: string }>();
    expect(body.code).toBe('ERR-SCENE-NO-PETS');
    expect(body.type).toBe('urn:argos:error:ERR-SCENE-NO-PETS');
    expect(body.status).toBe(409);
    expect(body.title).toBe('El hogar no tiene mascotas');
    expect(body.detail).toBe('Agrega al menos una mascota a este Tipi antes de generar la escena.');
    expect(body.invariantRef).toBe('INV-020-001');
    await app.close();
  });

  it('[ERR-SCENE-NO-PETS] la clase v34 congelada no puede lanzarlo (por eso se fija v42) y las v34 siguen funcionando', async () => {
    expect(Object.keys(ERROR_CATALOG_V34)).not.toContain('ERR-SCENE-NO-PETS');
    const app = Fastify();
    registerProblemDetails(app);
    app.get('/api/x', () => {
      throw new DomainErrorV34('ERR-SCENE-DISABLED');
    });
    const res = await app.inject({ method: 'GET', url: '/api/x' });
    expect(res.statusCode).toBe(409);
    expect(res.json<{ code: string }>().code).toBe('ERR-SCENE-DISABLED');
    await app.close();
  });

  it('[ERR-SCENE-NO-PETS] el catalogo v42 es la union 004..017 + 1 codigo de 020 y el traductor del cliente lo traduce sin degradar al generico', () => {
    expect(Object.keys(ERROR_CATALOG)).toHaveLength(124);
    expect(ERROR_CATALOG['ERR-SCENE-NO-PETS'].status).toBe(409);
    expect(isCatalogCode('ERR-SCENE-NO-PETS')).toBe(true);
    expect(catalogText('ERR-SCENE-NO-PETS')).toBe('Agrega al menos una mascota a este Tipi antes de generar la escena.');
  });
});
