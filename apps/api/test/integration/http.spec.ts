import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createApp } from './create-app';

describe('HTTP foundation', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createApp();
  });
  afterAll(() => app.close());

  const http = () => request(app.getHttpServer());

  it('reports liveness in the standard envelope', async () => {
    const res = await http().get('/api/health/live').set('x-request-id', 'test-request-1');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { status: 'ok' }, meta: { requestId: 'test-request-1' } });
    expect(res.headers['x-request-id']).toBe('test-request-1');
  });

  it('is ready when Postgres and Redis respond', async () => {
    const res = await http().get('/api/health/ready');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ database: 'up', redis: 'up' });
  });

  it('returns the standard error body for unknown routes', async () => {
    const res = await http().get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error).toMatchObject({
      code: 'NOT_FOUND',
      requestId: res.headers['x-request-id'],
    });
  });

  it('returns the standard error body for malformed JSON', async () => {
    const res = await http()
      .post('/api/health/live')
      .set('content-type', 'application/json')
      .send('{bad');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });

  it('sets security headers and only allows the web origin', async () => {
    const res = await http().get('/api/health/live').set('origin', 'https://evil.example');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:3000');
  });

  it('publishes an OpenAPI document', async () => {
    const res = await http().get('/api/openapi.json');
    expect(res.status).toBe(200);
    expect(res.body.paths).toHaveProperty('/api/health/ready');
    expect(res.body.components.schemas).toHaveProperty('ApiErrorDto');
  });
});

describe('readiness during an outage', () => {
  it('returns 503 and names the failed dependencies', async () => {
    const app = await createApp({
      DATABASE_URL: 'postgresql://liiv:liiv@127.0.0.1:1/none',
      REDIS_URL: 'redis://127.0.0.1:1/0',
    });
    try {
      const res = await request(app.getHttpServer()).get('/api/health/ready');
      expect(res.status).toBe(503);
      expect(res.body.error).toMatchObject({
        code: 'SERVICE_UNAVAILABLE',
        message: 'Unavailable dependencies: database, redis',
      });
      expect((await request(app.getHttpServer()).get('/api/health/live')).status).toBe(200);
    } finally {
      await app.close();
    }
  });
});
