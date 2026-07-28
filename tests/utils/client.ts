import request from 'supertest';
import type { Server } from 'node:http';

export interface TestClient {
  post(path: string): request.Test;
  get(path: string): request.Test;
  patch(path: string): request.Test;
  put(path: string): request.Test;
  delete(path: string): request.Test;
  close(): Promise<void>;
}

/** Deployed mode: hit a real URL over HTTP. */
class RemoteClient implements TestClient {
  constructor(private baseUrl: string) {}
  post(path: string) { return request(this.baseUrl).post(path); }
  get(path: string) { return request(this.baseUrl).get(path); }
  patch(path: string) { return request(this.baseUrl).patch(path); }
  put(path: string) { return request(this.baseUrl).put(path); }
  delete(path: string) { return request(this.baseUrl).delete(path); }
  async close() {}
}

/**
 * Local mode: boot the API in-process with in-memory storage and stubbed
 * market-data providers (no DB, no network calls to Binance/Bitvavo/CoinGecko).
 */
class LocalClient implements TestClient {
  private server!: Server;

  async init() {
    const { createApp } = await import('../local/app');
    const app = createApp();
    this.server = await new Promise<Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
  }

  post(path: string) { return request(this.server).post(path); }
  get(path: string) { return request(this.server).get(path); }
  patch(path: string) { return request(this.server).patch(path); }
  put(path: string) { return request(this.server).put(path); }
  delete(path: string) { return request(this.server).delete(path); }

  async close() {
    if (!this.server) return;
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
  }
}

export async function createClient(): Promise<TestClient> {
  const appUrl = process.env.APP_URL;
  if (appUrl) {
    console.log(`[test] Running against deployed app: ${appUrl}`);
    return new RemoteClient(appUrl.replace(/\/+$/, ''));
  }
  console.log('[test] Running locally with in-memory mocks');
  const client = new LocalClient();
  await client.init();
  return client;
}

/** Unique-per-run suffix so tests never collide on a shared/real database. */
export function uniqueSuffix(): string {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}
