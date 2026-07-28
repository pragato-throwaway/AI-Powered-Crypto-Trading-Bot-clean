import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createClient, type TestClient } from './utils/client';

describe('Market & price data endpoints', () => {
  let client: TestClient;

  beforeAll(async () => { client = await createClient(); });
  afterAll(async () => { await client.close(); });

  it('GET /api/price-data/yahoo returns a price series', async () => {
    const res = await client.get('/api/price-data/yahoo');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('data');
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);

    for (const point of res.body.data) {
      expect(point).toHaveProperty('timestamp');
      expect(typeof point.price).toBe('number');
    }
  });

  it('GET /api/price-data/binance returns a ticker for a market', async () => {
    const res = await client.get('/api/price-data/binance').query({ market: 'BTCUSDT' });

    // Upstream Binance may be unreachable/rate-limited from a deployment.
    expect([200, 429, 502, 503, 504]).toContain(res.status);
    if (res.status !== 200) return;

    expect(res.body).toHaveProperty('symbol');
    expect(res.body).toHaveProperty('price');
    expect(Number(res.body.price)).toBeGreaterThan(0);
  });

  it('GET /api/price-data/binance requires the market parameter', async () => {
    const res = await client.get('/api/price-data/binance');
    expect([400, 422]).toContain(res.status);
  });

  it('GET /api/price-data/bitvavo returns ticker data', async () => {
    const res = await client.get('/api/price-data/bitvavo').query({ symbol: 'BTC-EUR' });

    expect([200, 429, 502, 503, 504]).toContain(res.status);
    if (res.status !== 200) return;

    expect(typeof res.body).toBe('object');
    expect(res.body).not.toBeNull();
    expect(res.body).toHaveProperty('market');
  });

  it('GET /api/candles/:market returns candle rows', async () => {
    const res = await client.get('/api/candles/BTC-EUR');

    expect([200, 429, 502, 503, 504]).toContain(res.status);
    if (res.status !== 200) return;

    expect(Array.isArray(res.body)).toBe(true);
    if (res.body.length > 0) {
      const candle = res.body[0];
      expect(Array.isArray(candle) || typeof candle === 'object').toBe(true);
      if (Array.isArray(candle)) {
        // [timestamp, open, high, low, close, volume]
        expect(candle.length).toBeGreaterThanOrEqual(5);
      }
    }
  });

  it('GET /api/portfolio aggregates data from the exchanges', async () => {
    const res = await client.get('/api/portfolio');

    expect([200, 429, 502, 503, 504]).toContain(res.status);
    if (res.status !== 200) return;

    expect(typeof res.body).toBe('object');
    expect(res.body).not.toBeNull();
    // The real endpoint merges bitvavo + binance + coingecko payloads.
    const keys = Object.keys(res.body);
    expect(keys.length).toBeGreaterThan(0);
  });
});
