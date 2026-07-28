import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createClient, uniqueSuffix, type TestClient } from './utils/client';

/** Normalises both response shapes: `{ models: [...] }` and a bare array. */
function extractModels(body: unknown): any[] {
  if (Array.isArray(body)) return body;
  if (body && typeof body === 'object' && Array.isArray((body as any).models)) {
    return (body as any).models;
  }
  return [];
}

describe('ML model management', () => {
  let client: TestClient;

  beforeAll(async () => { client = await createClient(); });
  afterAll(async () => { await client.close(); });

  it('GET /api/models returns the configured models', async () => {
    const res = await client.get('/api/models');
    expect(res.status).toBe(200);

    const models = extractModels(res.body);
    expect(models.length).toBeGreaterThan(0);
    for (const model of models) {
      expect(model).toHaveProperty('id');
      expect(typeof model.name).toBe('string');
    }
  });

  it('PATCH /api/models/:id toggles the enabled flag', async () => {
    const list = await client.get('/api/models');
    expect(list.status).toBe(200);

    const models = extractModels(list.body);
    expect(models.length).toBeGreaterThan(0);

    const target = models[0];
    const desired = !(target.enabled === true);

    const res = await client.patch(`/api/models/${target.id}`).send({ enabled: desired });
    expect([200, 202]).toContain(res.status);
    expect(res.body).toHaveProperty('id');
    expect(res.body.enabled).toBe(desired);

    // Confirm the change is visible through a fresh read (HTTP only).
    const after = await client.get('/api/models');
    expect(after.status).toBe(200);
    const updated = extractModels(after.body).find((m) => String(m.id) === String(target.id));
    expect(updated).toBeDefined();
    expect(updated.enabled).toBe(desired);

    // Restore the original value so ordering/state stays stable for other tests.
    await client.patch(`/api/models/${target.id}`).send({ enabled: target.enabled === true });
  });

  it('PATCH /api/models/:id returns 404 for an unknown model', async () => {
    const res = await client
      .patch(`/api/models/missing_${uniqueSuffix()}`)
      .send({ enabled: true });
    expect(res.status).toBe(404);
  });

  it('POST /api/models/reorder rejects an invalid id list', async () => {
    const res = await client.post('/api/models/reorder').send({ modelIds: [] });
    expect([400, 404, 422]).toContain(res.status);
  });

  it('POST /api/models/reorder accepts a full id list and assigns order', async () => {
    const list = await client.get('/api/models');
    expect(list.status).toBe(200);

    const models = extractModels(list.body);
    const ids = models.map((m) => String(m.id));
    expect(ids.length).toBeGreaterThan(0);

    const res = await client.post('/api/models/reorder').send({ modelIds: ids });
    expect([200, 202]).toContain(res.status);

    const reordered = extractModels(res.body);
    expect(reordered.length).toBe(ids.length);
    for (const model of reordered) {
      expect(typeof model.order === 'number' || typeof model.order === 'string').toBe(true);
    }
  });
});
