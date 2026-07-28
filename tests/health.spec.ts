import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createClient, type TestClient } from './utils/client';

describe('Health & service discovery', () => {
  let client: TestClient;

  beforeAll(async () => { client = await createClient(); });
  afterAll(async () => { await client.close(); });

  it('GET /health returns a healthy status', async () => {
    const res = await client.get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('status');
    expect(String(res.body.status).toLowerCase()).toContain('health');
  });

  it('GET / responds successfully', async () => {
    const res = await client.get('/');
    expect(res.status).toBeGreaterThanOrEqual(200);
    expect(res.status).toBeLessThan(400);
  });

  it('GET /api/price-data/models lists the available ML model types', async () => {
    const res = await client.get('/api/price-data/models');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('models');
    expect(Array.isArray(res.body.models)).toBe(true);
    expect(res.body.models.length).toBeGreaterThan(0);
    for (const model of res.body.models) {
      expect(typeof model.name).toBe('string');
      expect(typeof model.enabled).toBe('boolean');
    }
  });

  it('returns 404 for an unknown route', async () => {
    const res = await client.get(`/api/definitely-not-a-route-${Date.now()}`);
    expect(res.status).toBe(404);
  });
});
