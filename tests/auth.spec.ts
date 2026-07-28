import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createClient, uniqueSuffix, type TestClient } from './utils/client';

describe('Auth flow (register -> login)', () => {
  let client: TestClient;

  beforeAll(async () => { client = await createClient(); });
  afterAll(async () => { await client.close(); });

  const makeUser = () => {
    const suffix = uniqueSuffix();
    return {
      username: `trader_${suffix}`,
      email: `trader_${suffix}@example.com`,
      password: `Secret_${suffix}`,
      provider: 'local',
    };
  };

  it('POST /api/register creates a new user', async () => {
    const user = makeUser();
    const res = await client.post('/api/register').send(user);

    expect([200, 201]).toContain(res.status);
    expect(res.body).toHaveProperty('message');
    expect(String(res.body.message).toLowerCase()).toContain('register');
  });

  it('POST /api/login succeeds with the registered credentials', async () => {
    const user = makeUser();

    const register = await client.post('/api/register').send(user);
    expect([200, 201]).toContain(register.status);

    const res = await client
      .post('/api/login')
      .send({ username: user.username, password: user.password, provider: 'local' });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('message');
    expect(String(res.body.message).toLowerCase()).toContain('success');
  });

  it('POST /api/login rejects a wrong password', async () => {
    const user = makeUser();
    const register = await client.post('/api/register').send(user);
    expect([200, 201]).toContain(register.status);

    const res = await client
      .post('/api/login')
      .send({ username: user.username, password: `wrong_${user.password}`, provider: 'local' });

    expect([400, 401, 403]).toContain(res.status);
  });

  it('POST /api/login rejects an unknown user', async () => {
    const res = await client
      .post('/api/login')
      .send({ username: `ghost_${uniqueSuffix()}`, password: 'irrelevant', provider: 'local' });

    expect([400, 401, 403, 404]).toContain(res.status);
  });

  it('POST /api/register rejects an incomplete payload', async () => {
    const res = await client.post('/api/register').send({ username: `partial_${uniqueSuffix()}` });
    expect([400, 422]).toContain(res.status);
  });

  it('POST /api/register rejects a duplicate username', async () => {
    const user = makeUser();

    const first = await client.post('/api/register').send(user);
    expect([200, 201]).toContain(first.status);

    const second = await client.post('/api/register').send(user);
    expect([400, 409, 422]).toContain(second.status);
  });
});
