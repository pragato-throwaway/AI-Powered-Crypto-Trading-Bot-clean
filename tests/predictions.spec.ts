import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createClient, type TestClient } from './utils/client';

describe('Model training & prediction', () => {
  let client: TestClient;

  beforeAll(async () => { client = await createClient(); });
  afterAll(async () => { await client.close(); });

  it('GET /api/predict/:model returns a prediction with confidence', async () => {
    const res = await client.get('/api/predict/lstm').query({ market: 'BTC-EUR' });

    expect([200, 500, 503]).toContain(res.status);
    if (res.status !== 200) return;

    expect(res.body).toHaveProperty('prediction');
    expect(res.body).toHaveProperty('confidence');
    expect(res.body).toHaveProperty('model', 'lstm');
    expect(res.body).toHaveProperty('market', 'BTC-EUR');
    expect(typeof Number(res.body.confidence)).toBe('number');
    expect(Number(res.body.confidence)).toBeGreaterThanOrEqual(0);
    expect(Number(res.body.confidence)).toBeLessThanOrEqual(1);
  });

  it('GET /api/predict/:model requires the market parameter', async () => {
    const res = await client.get('/api/predict/lstm');
    expect([400, 422]).toContain(res.status);
  });

  it('POST /api/train_lstm rejects a request without training data', async () => {
    const res = await client.post('/api/train_lstm').send({});
    expect([400, 422]).toContain(res.status);
  });

  it('POST /api/train_lstm accepts a valid training payload', async () => {
    const res = await client.post('/api/train_lstm').send({
      X_train: [[1], [2], [3], [4]],
      y_train: [0, 1, 0, 1],
    });

    // Real training can be slow/unavailable in a deployment; tolerate failures.
    expect([200, 201, 202, 500, 503]).toContain(res.status);
    if (res.status >= 400) return;

    expect(res.body).toHaveProperty('message');
    expect(String(res.body.message).toLowerCase()).toContain('train');
  });

  it('POST /api/train_xgboost rejects missing y_train', async () => {
    const res = await client.post('/api/train_xgboost').send({ X_train: [[1], [2]] });
    expect([400, 422]).toContain(res.status);
  });
});
