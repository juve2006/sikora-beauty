import { EventEmitter } from 'node:events';
import type { Payload } from 'payload';
import { describe, expect, it, vi } from 'vitest';

vi.stubEnv('DATABASE_URL', 'postgres://test:test@127.0.0.1:5999/none');
vi.stubEnv('PAYLOAD_SECRET', 'test-only-not-a-real-secret-0000000');

// Neon closes a connection that sits idle, and `pg` reports it on the pool, an EventEmitter, which
// throws an `error` nobody listens to: in production an uncaught exception (Sentry, 2026-12-14).
describe('the database pool', () => {
  it('logs an idle connection the database closed, and throws nothing', async () => {
    const config = await (await import('@/payload.config')).default;
    const pool = new EventEmitter();
    const warn = vi.fn();
    await config.onInit?.({
      db: { pool },
      logger: { warn },
    } as unknown as Payload);

    const closed = new Error('Connection terminated unexpectedly');
    expect(() => pool.emit('error', closed)).not.toThrow();
    expect(warn).toHaveBeenCalledWith({
      err: closed,
      msg: 'Postgres closed an idle connection',
    });
  });
});
