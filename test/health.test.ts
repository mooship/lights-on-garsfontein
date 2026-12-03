import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { HEALTH_PATH } from '../shared/paths';
import { call, d1FailingOn, insertOutage, setHeartbeat, stubLimiter } from './helpers';

describe('health check', () => {
  it('answers 200 with a bare ok, uncached', async () => {
    const res = await call(HEALTH_PATH);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toContain('application/json');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('answers HEAD like GET', async () => {
    const res = await call(HEALTH_PATH, { method: 'HEAD' });
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('is liveness only: it does not touch D1 or the rate limit', async () => {
    const broken = { ...env, DB: d1FailingOn(/./), STATUS_LIMITER: stubLimiter(false) } as Env;
    const res = await call(HEALTH_PATH, { env: broken });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('is not a heartbeat or a visit: it writes nothing to D1', async () => {
    const lastSeen = await setHeartbeat(5);
    await insertOutage({});
    const tables = ['heartbeats', 'outages'];
    const rows = async () =>
      Promise.all(
        tables.map((table) =>
          env.DB.prepare(`SELECT * FROM ${table}`)
            .all()
            .then((r) => r.results),
        ),
      );
    const before = await rows();
    await call(HEALTH_PATH);
    expect(await rows()).toEqual(before);
    expect(JSON.stringify(before)).toContain(lastSeen);
  });

  it('refuses writes', async () => {
    expect((await call(HEALTH_PATH, { method: 'POST', body: {} })).status).not.toBe(200);
  });
});
